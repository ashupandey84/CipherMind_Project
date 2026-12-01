import base64
import hashlib
import hmac
import json
import os
from cryptography.hazmat.primitives.ciphers.aead import AESGCM

ITERATIONS = 600_000
VERSION = 1

def _b64(data: bytes) -> str:
    return base64.urlsafe_b64encode(data).decode("ascii")

def _unb64(value: str) -> bytes:
    if not isinstance(value, str):
        raise ValueError("Invalid encrypted message envelope.")
    try:
        return base64.b64decode(value.encode("ascii"), altchars=b"-_", validate=True)
    except (ValueError, UnicodeEncodeError) as exc:
        raise ValueError("Invalid encrypted message envelope.") from exc

def _canonical(data: dict) -> bytes:
    return json.dumps(data, sort_keys=True, separators=(",", ":")).encode("utf-8")

def _derive(passphrase: str, salt: bytes) -> tuple[bytes, bytes]:
    if not isinstance(passphrase, str) or len(passphrase) < 10:
        raise ValueError("Passphrase must contain at least 10 characters.")
    material = hashlib.pbkdf2_hmac(
        "sha256", passphrase.encode("utf-8"), salt, ITERATIONS, dklen=64
    )
    return material[:32], material[32:]

def encrypt_message(message: str, passphrase: str) -> dict:
    if not isinstance(message, str) or not message.strip():
        raise ValueError("Message cannot be empty.")
    salt, nonce = os.urandom(16), os.urandom(12)
    aes_key, mac_key = _derive(passphrase, salt)
    ciphertext = AESGCM(aes_key).encrypt(nonce, message.encode("utf-8"), b"CipherMind:v1")
    body = {
        "version": VERSION,
        "algorithm": "AES-256-GCM",
        "kdf": "PBKDF2-HMAC-SHA256",
        "iterations": ITERATIONS,
        "salt": _b64(salt),
        "nonce": _b64(nonce),
        "ciphertext": _b64(ciphertext),
    }
    tag = hmac.new(mac_key, _canonical(body), hashlib.sha256).digest()
    return {**body, "hmac_sha256": _b64(tag)}

def decrypt_message(envelope: dict, passphrase: str) -> str:
    required = {"version", "algorithm", "kdf", "iterations", "salt", "nonce", "ciphertext", "hmac_sha256"}
    if not isinstance(envelope, dict) or set(envelope.keys()) != required:
        raise ValueError("Invalid encrypted message envelope.")
    if (envelope["version"] != VERSION or envelope["algorithm"] != "AES-256-GCM"
            or envelope["kdf"] != "PBKDF2-HMAC-SHA256" or envelope["iterations"] != ITERATIONS):
        raise ValueError("Unsupported envelope version or algorithm.")
    body = {k: envelope[k] for k in envelope if k != "hmac_sha256"}
    salt, nonce = _unb64(body["salt"]), _unb64(body["nonce"])
    ciphertext, supplied = _unb64(body["ciphertext"]), _unb64(envelope["hmac_sha256"])
    if len(salt) != 16 or len(nonce) != 12 or len(ciphertext) < 16 or len(supplied) != 32:
        raise ValueError("Invalid encrypted message envelope.")
    aes_key, mac_key = _derive(passphrase, salt)
    expected = hmac.new(mac_key, _canonical(body), hashlib.sha256).digest()
    if not hmac.compare_digest(expected, supplied):
        raise ValueError("Integrity verification failed: wrong passphrase or modified data.")
    try:
        plaintext = AESGCM(aes_key).decrypt(nonce, ciphertext, b"CipherMind:v1")
        return plaintext.decode("utf-8")
    except Exception as exc:
        raise ValueError("Decryption failed: invalid ciphertext or authentication tag.") from exc
