import base64
import json
import os
import tempfile
import unittest
from pathlib import Path
from unittest.mock import patch

os.environ["ACTIVITY_FILE"] = os.path.join(tempfile.gettempdir(), "cipher_mind_test_activity.json")
# Keep integration tests isolated from a developer's configured MongoDB.
os.environ["MONGO_URI"] = ""
from app import app
import app as app_module
import ai_service

class CipherMindApiTests(unittest.TestCase):
    def setUp(self):
        handle = tempfile.NamedTemporaryFile(prefix="cipher_mind_test_", suffix=".json", delete=False)
        handle.write(b"[]")
        handle.close()
        self.activity_file = Path(handle.name)
        app_module.DATA_FILE = self.activity_file
        self.addCleanup(self.activity_file.unlink, missing_ok=True)
        self.client = app.test_client()

    def test_health_and_stats(self):
        self.assertEqual(self.client.get("/api/health").status_code, 200)
        self.assertEqual(self.client.get("/api/dashboard/stats").status_code, 200)

    def test_url_validation_and_scan(self):
        self.assertEqual(self.client.post("/api/scan/url", json={"url": ""}).status_code, 400)
        self.assertEqual(self.client.post("/api/scan/url", json={"url": "javascript:alert(1)"}).status_code, 400)
        response = self.client.post("/api/scan/url", json={"url": "https://www.example.com"})
        self.assertEqual(response.status_code, 200)
        self.assertIn("features", response.json)
        self.assertIn(response.json["label"], ("Safe", "Suspicious", "Needs Further Verification"))
        self.assertIsInstance(response.json["confidence"], float)
        self.assertIn("timestamp", response.json)

    def test_url_detection_states_and_uncertain_hostname(self):
        allowed_states = {"Safe", "Suspicious", "Needs Further Verification"}
        legitimate = self.client.post("/api/scan/url", json={"url": "https://chatgpt.com"})
        self.assertEqual(legitimate.status_code, 200)
        self.assertIn(legitimate.json["label"], {"Safe", "Needs Further Verification"})
        self.assertIn(legitimate.json["label"], allowed_states)

        # Bare words are malformed public URLs and must not reach the model.
        unknown = self.client.post("/api/scan/url", json={"url": "1xxbet"})
        self.assertEqual(unknown.status_code, 400)
        self.assertIn("fully qualified hostname", unknown.json["error"])

        suspicious = self.client.post("/api/scan/url", json={
            "url": "http://secure-login-update-account-check.example.com/verify?account=123456789"
        })
        self.assertEqual(suspicious.status_code, 200)
        self.assertIn(suspicious.json["label"], allowed_states)
        self.assertTrue(suspicious.json["indicators"])

        # Scheme omission is accepted for analysis and HTTPS is not a safety shortcut.
        without_scheme = self.client.post("/api/scan/url", json={"url": "example.com/login"})
        self.assertEqual(without_scheme.status_code, 200)
        self.assertIn(without_scheme.json["label"], allowed_states)

    def test_single_label_url_is_rejected_before_analysis(self):
        with patch.object(app_module, "scan_url") as scan:
            response = self.client.post("/api/scan/url", json={"url": "not-a-url"})
        self.assertEqual(response.status_code, 400)
        self.assertIn("fully qualified hostname", response.json["error"])
        scan.assert_not_called()

    def test_unexpected_url_processing_exception_is_sanitized(self):
        with patch.object(app_module, "scan_url", side_effect=RuntimeError("private model path /secret/model.joblib")):
            response = self.client.post("/api/scan/url", json={"url": "https://example.com"})
        self.assertEqual(response.status_code, 503)
        self.assertEqual(response.json, {"error": "URL analysis service is unavailable."})
        self.assertNotIn("/secret/model.joblib", response.get_data(as_text=True))

    def test_unexpected_internal_error_is_sanitized(self):
        with patch.object(app_module, "scan_url", side_effect=Exception("private model path /secret/model.joblib")):
            response = self.client.post("/api/scan/url", json={"url": "https://example.com"})
        self.assertEqual(response.status_code, 500)
        self.assertEqual(response.json, {"error": "The request could not be completed."})
        self.assertNotIn("/secret/model.joblib", response.get_data(as_text=True))

    def test_url_malformed_inputs_are_rejected(self):
        for url in ("http://[bad-host]", "https://example.com:bad", "ftp://example.com", "https://exa mple.com", "https://example.com/%ZZ", "https://example.com/%A"):
            with self.subTest(url=url):
                response = self.client.post("/api/scan/url", json={"url": url})
                self.assertEqual(response.status_code, 400)

    def test_url_scan_handles_non_object_and_malformed_requests(self):
        for payload in ([], "not a JSON object", 42, {"url": ""}, {"url": None}, {"url": "x" * 2049}):
            with self.subTest(payload=str(payload)[:40]):
                response = self.client.post("/api/scan/url", json=payload)
                self.assertEqual(response.status_code, 400)
                self.assertIn("error", response.json)
        malformed_json = self.client.post("/api/scan/url", data="{bad json", content_type="application/json")
        self.assertEqual(malformed_json.status_code, 400)
        self.assertIn("error", malformed_json.json)

    def test_url_scan_varied_urls_are_independent_and_match_frontend_contract(self):
        urls = (
            "https://www.google.com",
            "https://wikipedia.org",
            "https://cloudflare.com",
            "http://192.0.2.1/login",
            "https://secure-login-update.example.com/a/very/long/path?verify=1",
            "https://xn--pple-43d.com/%E0%A4%A8?x=%20",
        )
        results = []
        for url in urls:
            with self.subTest(url=url):
                response = self.client.post("/api/scan/url", json={"url": url})
                self.assertEqual(response.status_code, 200)
                result = response.json
                self.assertEqual(result["submitted_url"], url)
                self.assertIn(result["label"], {"Safe", "Suspicious", "Needs Further Verification"})
                self.assertIn("risk", result)
                self.assertIn("confidence", result)
                self.assertIsInstance(result["features"], dict)
                self.assertIsInstance(result["indicators"], list)
                self.assertIn("timestamp", result)
                self.assertIn("warning", result)
                # These fields are read by the existing ScanResult component.
                self.assertIn("prediction", result)
                results.append(result)
        self.assertEqual(results[0]["features"]["uses_ip_address"], 0)
        self.assertEqual(results[3]["features"]["uses_ip_address"], 1)
        self.assertEqual(results[5]["features"]["has_punycode"], 1)
        self.assertGreater(results[5]["features"]["percent_count"], 0)
        self.assertTrue(all(result["label"] == "Safe" for result in results[:3]))
        self.assertEqual(results[3]["label"], "Suspicious")
        repeated = self.client.post("/api/scan/url", json={"url": urls[0]}).json
        self.assertEqual(repeated["risk"], results[0]["risk"])
        self.assertEqual(repeated["label"], results[0]["label"])
        self.assertNotEqual(results[0]["features"], results[3]["features"])

    def test_url_features_normalization_and_model_probability_are_consistent(self):
        response = self.client.post("/api/scan/url", json={"url": "HTTPS://WWW.Google.com/login?next=%2Fhome"})
        self.assertEqual(response.status_code, 200)
        result = response.json
        self.assertEqual(result["normalized_url"], "https://www.google.com/login?next=%2Fhome")
        self.assertEqual(result["features"]["scheme_is_https"], 1)
        self.assertEqual(result["features"]["keyword_count"], 1)

        model = ai_service._load_model(str(ai_service.URL_MODEL))
        probabilities = model.predict_proba([result["normalized_url"]])[0]
        classes = list(model.classes_)
        expected_risk = float(probabilities[classes.index(1)])
        expected_confidence = max(expected_risk, 1.0 - expected_risk)
        self.assertAlmostEqual(result["risk"], round(expected_risk * 100, 1))
        self.assertAlmostEqual(result["confidence"], round(expected_confidence * 100, 1))
        self.assertEqual(result["model_prediction"], "Phishing" if expected_risk >= 0.5 else "Legitimate")
        self.assertTrue(ai_service.model_status()["url"])
        self.assertTrue(ai_service.URL_MODEL.is_file())
        vectorizer = model.estimator.estimator.named_steps["features"].named_steps["vectorizer"]
        partial_features = vectorizer.transform([{"url_length": 10}])
        self.assertEqual(partial_features.shape[0], 1)
        self.assertEqual(partial_features.nnz, 1)

    def test_reserved_nonexistent_domain_is_not_claimed_malicious_or_safe(self):
        # .invalid is reserved for documentation/testing; no DNS or URL fetch is performed.
        response = self.client.post("/api/scan/url", json={"url": "https://random-name-987.invalid/path"})
        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.json["label"], "Needs Further Verification")
        self.assertIsNone(response.json["risk"])
        self.assertIsNone(response.json["confidence"])
        self.assertIsNone(response.json["prediction"])
        self.assertTrue(any("no recognized public suffix" in item for item in response.json["indicators"]))

    def test_url_model_unavailable_returns_service_unavailable(self):
        with patch.object(ai_service, "_load_model", side_effect=RuntimeError("model unavailable")):
            response = self.client.post("/api/scan/url", json={"url": "https://example.com"})
        self.assertEqual(response.status_code, 503)
        self.assertIn("error", response.json)

    def test_message_validation_and_scan(self):
        self.assertEqual(self.client.post("/api/scan/message", json={"message": "  "}).status_code, 400)
        response = self.client.post("/api/scan/message", json={"message": "Your meeting is at 3 PM in room 204."})
        self.assertEqual(response.status_code, 200)
        self.assertIn("risk_level", response.json)
        self.assertEqual(response.json["label"], "Needs Further Verification")
        phishing = self.client.post("/api/scan/message", json={"message": "URGENT! Your bank account is suspended. Verify your password now: click here to restore access."})
        self.assertEqual(phishing.status_code, 200)
        self.assertIn(phishing.json["label"], ("Suspicious", "Phishing"))
        self.assertTrue(phishing.json["indicators"])
        special = self.client.post("/api/scan/message", json={"message": "こんにちは — check: <script>alert('x')</script> 😀"})
        self.assertEqual(special.status_code, 200)
        long_message = self.client.post("/api/scan/message", json={"message": "meeting " * 1300})
        self.assertEqual(long_message.status_code, 400)

    def test_activity_stats_and_cors(self):
        scanned = self.client.post("/api/scan/url", json={"url": "https://example.org/reset?token=secret-value"})
        self.assertEqual(scanned.status_code, 200)
        activity = self.client.get("/api/activity")
        self.assertEqual(activity.status_code, 200)
        self.assertEqual(len(activity.json["items"]), 1)
        self.assertEqual(activity.json["items"][0]["classification"], scanned.json["label"])
        self.assertEqual(activity.json["items"][0]["summary"], "URL analyzed: example.org")
        self.assertNotIn("secret-value", json.dumps(activity.json))
        stats = self.client.get("/api/dashboard/stats").json
        self.assertEqual(stats["total_urls"], 1)
        self.assertEqual(stats["recent_activity"][0]["kind"], "url_scan")
        preflight = self.client.options("/api/scan/url", headers={"Origin": "http://localhost:5173", "Access-Control-Request-Method": "POST"})
        self.assertEqual(preflight.status_code, 200)
        self.assertEqual(preflight.headers.get("Access-Control-Allow-Origin"), "http://localhost:5173")

    def test_text_encryption_round_trip_and_tamper(self):
        encrypted = self.client.post("/api/crypto/encrypt", json={"message": "private text", "passphrase": "long secure phrase"})
        self.assertEqual(encrypted.status_code, 200)
        envelope = encrypted.json["envelope"]
        decrypted = self.client.post("/api/crypto/decrypt", json={"envelope": envelope, "passphrase": "long secure phrase"})
        self.assertEqual(decrypted.json["plaintext"], "private text")
        self.assertEqual(self.client.post("/api/crypto/decrypt", json={"envelope": envelope, "passphrase": "wrong secure phrase"}).status_code, 400)
        envelope["ciphertext"] = envelope["ciphertext"][:-3] + "abc"
        self.assertEqual(self.client.post("/api/crypto/decrypt", json={"envelope": envelope, "passphrase": "long secure phrase"}).status_code, 400)

    def test_malformed_encrypted_text_envelope_is_a_client_error(self):
        malformed = {"version": 1, "algorithm": "AES-256-GCM", "kdf": "PBKDF2-HMAC-SHA256", "iterations": 600000,
                     "salt": 3, "nonce": "x", "ciphertext": "x", "hmac_sha256": "x"}
        response = self.client.post("/api/crypto/decrypt", json={"envelope": malformed, "passphrase": "long secure phrase"})
        self.assertEqual(response.status_code, 400)
        self.assertIn("error", response.json)

    def test_file_encryption_round_trip(self):
        raw = b"file bytes\x00\x01"
        encrypted = self.client.post("/api/crypto/encrypt-file", json={"name": "test.bin", "data": base64.b64encode(raw).decode(), "passphrase": "long secure phrase"})
        self.assertEqual(encrypted.status_code, 200)
        restored = self.client.post("/api/crypto/decrypt-file", json={"file": encrypted.json["file"], "passphrase": "long secure phrase"})
        self.assertEqual(base64.b64decode(restored.json["data"]), raw)
        self.assertEqual(self.client.post("/api/crypto/decrypt-file", json={"file": encrypted.json["file"], "passphrase": "wrong secure phrase"}).status_code, 400)

    def test_file_size_limit_and_invalid_base64(self):
        too_large = base64.b64encode(b"x" * (6 * 1024 * 1024 + 1)).decode()
        response = self.client.post("/api/crypto/encrypt-file", json={"name": "large.bin", "data": too_large, "passphrase": "long secure phrase"})
        self.assertEqual(response.status_code, 400)
        invalid = self.client.post("/api/crypto/encrypt-file", json={"name": "bad.bin", "data": "%%%", "passphrase": "long secure phrase"})
        self.assertEqual(invalid.status_code, 400)

    def test_hmac_generation_verification_and_modified_content(self):
        generated = self.client.post("/api/integrity/generate", json={"content": "original", "key": "separate secure key"})
        tag = generated.json["hmac"]
        self.assertTrue(self.client.post("/api/integrity/verify", json={"content": "original", "key": "separate secure key", "hmac": tag}).json["valid"])
        self.assertFalse(self.client.post("/api/integrity/verify", json={"content": "modified", "key": "separate secure key", "hmac": tag}).json["valid"])

    def test_file_hmac_verification(self):
        data = base64.b64encode(b"file content").decode()
        generated = self.client.post("/api/integrity/generate-file", json={"data": data, "key": "separate secure key"})
        tag = generated.json["hmac"]
        self.assertTrue(self.client.post("/api/integrity/verify-file", json={"data": data, "key": "separate secure key", "hmac": tag}).json["valid"])
        changed = base64.b64encode(b"changed file").decode()
        self.assertFalse(self.client.post("/api/integrity/verify-file", json={"data": changed, "key": "separate secure key", "hmac": tag}).json["valid"])

if __name__ == "__main__":
    unittest.main()
