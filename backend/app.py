import base64
import hashlib
import hmac
import json
import os
from datetime import datetime, timezone
from pathlib import Path
from urllib.parse import urlsplit

from dotenv import load_dotenv
from flask import Flask, jsonify, request
from flask_cors import CORS
from pymongo import MongoClient
from pymongo.errors import PyMongoError
from cryptography.hazmat.primitives.ciphers.aead import AESGCM

from ai_service import scan_url, scan_message, model_status, normalize_url
from crypto_service import encrypt_message, decrypt_message

load_dotenv()
app = Flask(__name__)
app.config["MAX_CONTENT_LENGTH"] = 10 * 1024 * 1024
CORS(app, resources={r"/api/*": {"origins": os.getenv("FRONTEND_ORIGIN", "http://localhost:5173")}})
app.config["JSON_SORT_KEYS"] = False

client = None
collection = None
mongo_connected = False
try:
    if os.getenv("MONGO_URI"):
        client = MongoClient(os.getenv("MONGO_URI"), serverSelectionTimeoutMS=1000)
        client.admin.command("ping")
        collection = client[os.getenv("MONGO_DB", "ciphermind")]["activity"]
        collection.create_index("created_at")
        mongo_connected = True
except Exception:
    client = collection = None

DATA_FILE = Path(os.getenv("ACTIVITY_FILE", Path(__file__).with_name("activity.json")))

def now():
    return datetime.now(timezone.utc).isoformat()

def read_local():
    try:
        data = json.loads(DATA_FILE.read_text(encoding="utf-8"))
        return data if isinstance(data, list) else []
    except (OSError, ValueError):
        return []

def save_activity(kind, summary, classification=None):
    # Only summaries are accepted here; message bodies, passphrases and keys are never stored.
    record = {"kind": kind, "summary": summary, "classification": classification, "created_at": now()}
    if collection is not None:
        try:
            collection.insert_one(record.copy())
            return "mongodb"
        except PyMongoError:
            pass
    items = read_local()
    items.append(record)
    DATA_FILE.write_text(json.dumps(items[-1000:], indent=2), encoding="utf-8")
    return "local"

def all_activity():
    if collection is not None:
        try:
            return list(collection.find({}, {"_id": 0}).sort("created_at", -1).limit(1000))
        except PyMongoError:
            pass
    return list(reversed(read_local()[-1000:]))

@app.after_request
def security_headers(response):
    response.headers["X-Content-Type-Options"] = "nosniff"
    response.headers["X-Frame-Options"] = "DENY"
    response.headers["Referrer-Policy"] = "no-referrer"
    response.headers["Cache-Control"] = "no-store"
    return response

@app.errorhandler(413)
def too_large(_):
    return jsonify(error="Request exceeds the 10 MB limit."), 413

@app.errorhandler(500)
def server_error(_):
    return jsonify(error="The request could not be completed."), 500

@app.get("/api/health")
def health():
    return jsonify({"status": "ok", "service": "CipherMind API", "mongodb": mongo_connected,
                    "storage": "mongodb" if mongo_connected else "local demo", "models": model_status()})

@app.get("/api/dashboard/stats")
def dashboard_stats():
    records = all_activity()
    if collection is not None:
        try:
            total_urls = collection.count_documents({"kind": "url_scan"})
            malicious_urls = collection.count_documents({"kind": "url_scan", "classification": {"$in": ["Phishing", "Suspicious"]}})
            safe_urls = collection.count_documents({"kind": "url_scan", "classification": "Safe"})
            needs_verification_urls = collection.count_documents({"kind": "url_scan", "classification": "Needs Further Verification"})
            messages_analyzed = collection.count_documents({"kind": "message_scan"})
            files_encrypted = collection.count_documents({"kind": "file_encryption"})
        except PyMongoError:
            total_urls = sum(r.get("kind") == "url_scan" for r in records)
            malicious_urls = sum(r.get("kind") == "url_scan" and r.get("classification") in ("Phishing", "Suspicious") for r in records)
            safe_urls = sum(r.get("kind") == "url_scan" and r.get("classification") == "Safe" for r in records)
            needs_verification_urls = sum(r.get("kind") == "url_scan" and r.get("classification") == "Needs Further Verification" for r in records)
            messages_analyzed = sum(r.get("kind") == "message_scan" for r in records)
            files_encrypted = sum(r.get("kind") == "file_encryption" for r in records)
    else:
        total_urls = sum(r.get("kind") == "url_scan" for r in records)
        malicious_urls = sum(r.get("kind") == "url_scan" and r.get("classification") in ("Phishing", "Suspicious") for r in records)
        safe_urls = sum(r.get("kind") == "url_scan" and r.get("classification") == "Safe" for r in records)
        needs_verification_urls = sum(r.get("kind") == "url_scan" and r.get("classification") == "Needs Further Verification" for r in records)
        messages_analyzed = sum(r.get("kind") == "message_scan" for r in records)
        files_encrypted = sum(r.get("kind") == "file_encryption" for r in records)
    return jsonify({"total_urls": total_urls, "malicious_urls": malicious_urls, "safe_urls": safe_urls,
                    "needs_verification_urls": needs_verification_urls,
                    "messages_analyzed": messages_analyzed, "files_encrypted": files_encrypted,
                    "recent_activity": records[:8], "storage": "mongodb" if mongo_connected else "local demo"})

@app.get("/api/activity")
def activity():
    return jsonify({"items": all_activity()[:100], "limit": 100})

@app.post("/api/scan/url")
def url_scan():
    data = request.get_json(silent=True) or {}
    if not isinstance(data, dict):
        return jsonify(error="Request body must be a JSON object containing a URL."), 400
    url = data.get("url")
    if not isinstance(url, str) or not url.strip() or len(url) > 2048:
        return jsonify(error="Provide a URL up to 2048 characters."), 400
    try:
        normalize_url(url)
        result = scan_url(url)
    except ValueError as exc:
        return jsonify(error=str(exc)), 400
    except RuntimeError:
        return jsonify(error="URL analysis service is unavailable."), 503
    # Keep history useful without persisting paths, query parameters, or
    # embedded credentials that may contain reset/session tokens.
    try:
        scanned = result.get("normalized_url") or url
        if "://" not in scanned:
            scanned = "https://" + scanned
        host = urlsplit(scanned).hostname
    except ValueError:
        host = None
    summary = f"URL analyzed: {host}" if host else "URL analyzed"
    save_activity("url_scan", summary, result["label"])
    return jsonify(result)

@app.post("/api/scan/message")
def message_scan():
    data = request.get_json(silent=True) or {}
    message = data.get("message")
    if not isinstance(message, str) or not message.strip() or len(message) > 10000:
        return jsonify(error="Provide a message up to 10000 characters."), 400
    try:
        result = scan_message(message)
    except ValueError as exc:
        return jsonify(error=str(exc)), 400
    except RuntimeError as exc:
        return jsonify(error=str(exc)), 503
    save_activity("message_scan", "Message analyzed (content omitted)", result["label"])
    return jsonify(result)

@app.post("/api/crypto/encrypt")
def encrypt():
    data = request.get_json(silent=True) or {}
    try:
        envelope = encrypt_message(data.get("message", ""), data.get("passphrase", ""))
        save_activity("encryption", "Text encrypted with AES-256-GCM")
        return jsonify({"envelope": envelope})
    except ValueError as exc:
        return jsonify(error=str(exc)), 400

@app.post("/api/crypto/decrypt")
def decrypt():
    data = request.get_json(silent=True) or {}
    try:
        return jsonify({"plaintext": decrypt_message(data.get("envelope"), data.get("passphrase", "")), "integrity": "verified"})
    except ValueError as exc:
        return jsonify(error=str(exc), integrity="failed"), 400

def derive_file_key(passphrase, salt):
    if not isinstance(passphrase, str) or len(passphrase) < 10:
        raise ValueError("Passphrase must contain at least 10 characters.")
    return hashlib.pbkdf2_hmac("sha256", passphrase.encode(), salt, 600000, dklen=32)

@app.post("/api/crypto/encrypt-file")
def encrypt_file():
    data = request.get_json(silent=True) or {}
    name, encoded, password = data.get("name"), data.get("data"), data.get("passphrase", "")
    if not isinstance(name, str) or not isinstance(encoded, str) or len(encoded) > 9_000_000:
        return jsonify(error="Provide a file up to 6 MB."), 400
    try:
        raw = base64.b64decode(encoded, validate=True)
        if len(raw) > 6 * 1024 * 1024:
            return jsonify(error="Provide a file up to 6 MB."), 400
        salt, nonce = os.urandom(16), os.urandom(12)
        ciphertext = AESGCM(derive_file_key(password, salt)).encrypt(nonce, raw, b"CipherMind:file:v1")
        result = {"version": 1, "algorithm": "AES-256-GCM", "name": Path(name).name + ".cmind", "salt": base64.b64encode(salt).decode(), "nonce": base64.b64encode(nonce).decode(), "ciphertext": base64.b64encode(ciphertext).decode()}
        save_activity("file_encryption", "File encrypted (name and content omitted)")
        return jsonify({"file": result})
    except (ValueError, Exception) as exc:
        return jsonify(error=str(exc) if isinstance(exc, ValueError) else "File encryption failed."), 400

@app.post("/api/crypto/decrypt-file")
def decrypt_file():
    data = request.get_json(silent=True) or {}
    envelope, password = data.get("file"), data.get("passphrase", "")
    try:
        if not isinstance(envelope, dict) or envelope.get("version") != 1 or envelope.get("algorithm") != "AES-256-GCM":
            raise ValueError("Invalid encrypted file envelope.")
        raw = AESGCM(derive_file_key(password, base64.b64decode(envelope["salt"], validate=True))).decrypt(base64.b64decode(envelope["nonce"], validate=True), base64.b64decode(envelope["ciphertext"], validate=True), b"CipherMind:file:v1")
        return jsonify({"name": Path(str(envelope.get("name", "decrypted.bin"))).name.removesuffix(".cmind"), "data": base64.b64encode(raw).decode()})
    except Exception:
        return jsonify(error="Decryption failed. Check the passphrase and file integrity."), 400

def hmac_key(value):
    if not isinstance(value, str) or len(value) < 10:
        raise ValueError("Integrity key must contain at least 10 characters.")
    return hashlib.sha256(b"CipherMind HMAC key v1:" + value.encode("utf-8")).digest()

@app.post("/api/integrity/generate")
def integrity_generate():
    data = request.get_json(silent=True) or {}
    content, key = data.get("content"), data.get("key")
    if not isinstance(content, str):
        return jsonify(error="Provide text to verify."), 400
    try:
        tag = hmac.new(hmac_key(key), content.encode("utf-8"), hashlib.sha256).hexdigest()
        save_activity("integrity_generate", "Text HMAC generated")
        return jsonify({"hmac": tag, "algorithm": "HMAC-SHA256", "timestamp": now()})
    except ValueError as exc:
        return jsonify(error=str(exc)), 400

@app.post("/api/integrity/verify")
def integrity_verify():
    data = request.get_json(silent=True) or {}
    content, key, supplied = data.get("content"), data.get("key"), data.get("hmac")
    try:
        expected = hmac.new(hmac_key(key), content.encode("utf-8"), hashlib.sha256).hexdigest()
        valid = isinstance(supplied, str) and hmac.compare_digest(expected, supplied.strip().lower())
        save_activity("integrity_verify", "Text HMAC verified" if valid else "Text HMAC mismatch")
        return jsonify({"valid": valid, "status": "verified" if valid else "mismatch", "timestamp": now()})
    except (ValueError, AttributeError):
        return jsonify(error="Provide text, integrity key, and HMAC value."), 400

@app.post("/api/integrity/generate-file")
def integrity_generate_file():
    data = request.get_json(silent=True) or {}
    try:
        raw = base64.b64decode(data.get("data", ""), validate=True)
        tag = hmac.new(hmac_key(data.get("key")), raw, hashlib.sha256).hexdigest()
        save_activity("integrity_generate", "File HMAC generated")
        return jsonify({"hmac": tag, "algorithm": "HMAC-SHA256", "timestamp": now()})
    except (ValueError, TypeError):
        return jsonify(error="Provide valid base64 file data and an integrity key of at least 10 characters."), 400

@app.post("/api/integrity/verify-file")
def integrity_verify_file():
    data = request.get_json(silent=True) or {}
    try:
        raw = base64.b64decode(data.get("data", ""), validate=True)
        expected = hmac.new(hmac_key(data.get("key")), raw, hashlib.sha256).hexdigest()
        valid = isinstance(data.get("hmac"), str) and hmac.compare_digest(expected, data["hmac"].strip().lower())
        save_activity("integrity_verify", "File HMAC verified" if valid else "File HMAC mismatch")
        return jsonify({"valid": valid, "status": "verified" if valid else "mismatch", "timestamp": now()})
    except (ValueError, TypeError):
        return jsonify(error="Provide valid base64 file data, integrity key, and HMAC."), 400

if __name__ == "__main__":
    app.run(host="127.0.0.1", port=int(os.getenv("PORT", 5000)), debug=False)
