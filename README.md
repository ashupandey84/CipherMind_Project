# CipherMind

CipherMind is an academic security intelligence dashboard built with React/Vite and Flask. It provides local URL and message classification, AES-256-GCM text and file encryption, HMAC-SHA256 text integrity checks, and a dashboard backed by recorded application activity.

## Features

- URL scanning with a calibrated structural URL model, lexical feature explanations, risk estimate, three decision states, and an explicit prediction caveat.
- Message scanning with a TF-IDF and Logistic Regression pipeline and suspicious phrase indicators. Message contents are not persisted or sent to an external service.
- AES-256-GCM text and file encryption with fresh random salt and nonce, PBKDF2 key derivation, and authentication failure handling.
- HMAC-SHA256 generation and constant-time verification using a separate user-provided key.
- Dashboard counters, scanner-first overview, URL and message scanners, secure vault, integrity verification, scan history, and analytics. Activity comes from MongoDB when configured, otherwise the local JSON demo store.
- Request limits, input validation, CORS allowlist, security response headers, and sanitized API errors.

## Technology and architecture

- Frontend: React 18, Vite, JavaScript, Lucide React, custom responsive CSS.
- Backend: Python 3.10+, Flask, Flask-CORS, PyMongo.
- URL ML: scikit-learn LinearSVC with sigmoid calibration, URL structure and lexical features, Joblib.
- Message ML: scikit-learn TF-IDF and Logistic Regression.
- Cryptography: Python `cryptography`, AES-GCM, PBKDF2-HMAC-SHA256, HMAC-SHA256.
- Database: optional MongoDB. Local demonstration mode stores activity summaries in `backend/activity.json`.

```text
backend/
  app.py                 Flask API, activity persistence and validation
  ai_service.py          URL features and model inference
  crypto_service.py      AES-GCM text envelope and key derivation
  train_models.py        Dataset cleaning, grouped split, training and evaluation
  ml/datasets/           UCI PhiUSIIL URL and label columns
  models/                Joblib models and model evaluation metadata
  tests/                 API and crypto integration tests
frontend/
  src/App.jsx            Dashboard and security tools
  src/style.css          Dark responsive UI styles
```

## Local installation

### Backend

```bash
cd backend
python -m venv .venv
# Windows PowerShell: .venv\Scripts\Activate.ps1
# macOS/Linux: source .venv/bin/activate
pip install -r requirements.txt
```

Copy `.env.example` to `.env`. MongoDB is optional; keep `MONGO_URI` empty for local JSON mode. Train the included academic models and start Flask:

```bash
python train_models.py
python app.py
```

The API listens on `http://127.0.0.1:5000`.

### Frontend

```bash
cd frontend
npm install
```

Copy `frontend/.env.example` to `frontend/.env`, then start the Vite development server:

```bash
npm run dev
```

Vite runs at `http://localhost:5173`. Set `VITE_API_URL` if Flask is hosted elsewhere.

## MongoDB

Set `MONGO_URI` and `MONGO_DB` in `backend/.env` to enable MongoDB. The app pings MongoDB during startup and creates a timestamp index on the activity collection. If MongoDB is unavailable, health reports MongoDB disconnected and records are written to the local demo JSON file; it does not report those writes as MongoDB writes.

Only activity summaries are stored. The app intentionally omits message text, passphrases, integrity keys, and uploaded file contents from history.

## Model training and limitations

The URL model is trained on the UCI [PhiUSIIL Phishing URL (Website) dataset](https://archive.ics.uci.edu/dataset/967/phiusiil+phishing+url+dataset) (CC BY 4.0). Its source labels are mapped explicitly: `1 = legitimate`, `0 = phishing`. The trainer uses URL text and derived URL/hostname features only, drops malformed and conflicting duplicates, and keeps registered domains disjoint across stratified train, calibration, threshold-validation, and test splits. It reports accuracy, precision, recall, F1, ROC-AUC, average precision, Brier score, confusion matrix, and threshold-state distribution in `models/url_model_metadata.json`.

The current held-out domain test results are dataset-specific and do not represent current threat-feed coverage. PhiUSIIL was published in 2024; new domains and attack styles can differ. Incomplete hostnames receive `Needs Further Verification` and are not scored. For scored URLs, the result shows calibrated phishing risk and confidence from the trained model. A Safe result is an ML estimate, never proof of safety. The bundled message model still uses its small academic seed set.

## API

All request and response bodies are JSON unless noted.

| Method | Endpoint | Purpose |
| --- | --- | --- |
| GET | `/api/health` | API, model, and database status |
| GET | `/api/dashboard/stats` | Actual counts and recent activity |
| GET | `/api/activity` | Recent activity summaries |
| POST | `/api/scan/url` | `{ "url": "https://example.com" }` |
| POST | `/api/scan/message` | `{ "message": "..." }` |
| POST | `/api/crypto/encrypt` | Encrypt text with `{ "message", "passphrase" }` |
| POST | `/api/crypto/decrypt` | Decrypt with `{ "envelope", "passphrase" }` |
| POST | `/api/crypto/encrypt-file` | Encrypt base64 file bytes with `{ "name", "data", "passphrase" }` (6 MB file limit) |
| POST | `/api/crypto/decrypt-file` | Decrypt `{ "file", "passphrase" }` to base64 bytes |
| POST | `/api/integrity/generate` | `{ "content", "key" }` → HMAC-SHA256 |
| POST | `/api/integrity/verify` | `{ "content", "key", "hmac" }` → validity |
| POST | `/api/integrity/generate-file` | `{ "data": "<base64>", "key" }` → file HMAC-SHA256 |
| POST | `/api/integrity/verify-file` | `{ "data": "<base64>", "key", "hmac" }` → file integrity validity |

## Cryptographic format

Text and file encryption use fresh random 16-byte salts and 12-byte nonces per operation. PBKDF2-HMAC-SHA256 derives AES-256 keys from a user passphrase; AES-GCM authenticates ciphertext. Text envelopes additionally derive an independent HMAC key for the separate integrity demonstration. HMAC is authentication/integrity, not encryption. If the key is wrong or authenticated data changes, decryption fails. This project does not provide a production key-management system.

## Testing and production build

From `backend/`:

```bash
python -m unittest discover -s tests -v
```

From `frontend/`:

```bash
npm run build
```

This project has not undergone a security audit and is intended for local academic demonstration. Use HTTPS, authentication, rate limiting, robust secrets management, a reviewed key lifecycle, and a security review before deployment.
