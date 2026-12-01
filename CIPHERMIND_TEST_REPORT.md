# CipherMind Project Test Report

**Audit date:** 2026-12-01  
**Scope:** Existing React/Vite frontend, Flask API, URL and message models, cryptography, MongoDB/local activity storage, browser routes, and security configuration.

## Summary

The project builds and runs. The 12 backend integration tests pass, URL model metrics were independently recomputed on the saved grouped holdout split, MongoDB CRUD and reconnect persistence passed using a disposable QA database, and the browser rendered every public/dashboard route at desktop and mobile sizes. Browser end-to-end checks exercised URL and message scans, text encryption/decryption, HMAC verification, history, and analytics.

Three defects were fixed during this audit: borderline messages without observed indicators were being called Suspicious, malformed encrypted-text envelopes could escape API validation, and file encryption accepted payloads slightly above the advertised 6 MiB limit. URL history now stores the hostname only instead of the submitted path and query string.

## Project modules

| Module | Implementation | Audit status |
| --- | --- | --- |
| Frontend | React 18, Vite, Axios, Lucide React, custom CSS | PASS |
| Backend | Flask JSON API, Flask-CORS | PASS |
| URL model | Scikit-learn calibrated LinearSVC pipeline; URL and derived lexical/structural features | PASS; dataset limitations apply |
| Message model | Scikit-learn TF-IDF/classifier artifact with phrase indicators | PASS for execution; independent evaluation BLOCKED |
| Storage | MongoDB activity collection when configured; local JSON demo fallback | PASS for Mongo CRUD and persistence; local fallback covered by API tests |
| Cryptography | AES-256-GCM, PBKDF2-HMAC-SHA256; HMAC-SHA256 | PASS for tested text/file flows |
| Authentication | No login, registration, session, or API authorization implementation found | NOT IMPLEMENTED |

The frontend calls `/api/health`, `/api/dashboard/stats`, `/api/activity`, `/api/scan/url`, `/api/scan/message`, four `/api/crypto/*` routes, and four `/api/integrity/*` routes. The backend exposes those matching GET/POST routes. Environment files are excluded by the project `.gitignore` files; `.env` values were not included in this report.

## Test results

| Area / test | Status | Result |
| --- | --- | --- |
| Frontend production build (`npm run build`) | PASS | Vite production build completed successfully. |
| Backend automated suite | PASS | 12 tests passed with `python -m unittest discover -s tests -v`. Tests use per-test temporary activity files and do not mutate the configured MongoDB data. |
| Public landing route and navigation | PASS | `/` rendered; CTA/navigation destinations and footer routes were inspected. |
| Dashboard and tool routes | PASS | `/dashboard`, `/dashboard/url-scanner`, `/dashboard/message-scanner`, `/dashboard/vault`, `/dashboard/integrity`, `/dashboard/history`, and `/dashboard/analytics` rendered. |
| Responsive routes | PASS | All eight routes checked at 390px viewport width; no horizontal overflow. |
| Browser console | PASS | No console errors or uncaught page exceptions during the route and flow checks. |
| URL scanner, browser to Flask API | PASS | `https://chatgpt.com` returned the live model result `Safe`, 5.3% estimated phishing risk and 94.7% confidence, with the warning that this is not verification of trustworthiness. This is a model result, not a safety guarantee. |
| URL malformed/unknown handling | PASS | Malformed HTTP(S) URL forms return 400; an incomplete hostname such as `1xxbet` returns `Needs Further Verification` with no confidence score. Inputs without a scheme are accepted for analysis. |
| Message scanner, browser to Flask API | PASS after fix | A neutral meeting note returned `Needs Further Verification` (44% model phishing estimate, no indicators); a phishing-style message returned `Suspicious` with observed phrase indicators. |
| Text vault, browser | PASS | Encrypted a test string and decrypted it back to the same text after authentication. Incorrect passphrase and tampered envelope cases return 400. |
| File vault API | PASS | AES-256-GCM file-byte round trip preserved bytes; wrong passphrase rejected. Invalid base64 rejected; payloads over 6 MiB now return 400. Browser file-picker/download flow was not separately exercised. |
| Text HMAC, browser | PASS | Generated a tag and verified unchanged content. |
| File HMAC API | PASS | Unchanged bytes verified; modified bytes and an incorrect tag failed verification. Missing inputs return 400. |
| History and analytics, browser | PASS | History displayed persisted records; analytics rendered totals and URL outcome chart from the API. Search/filter controls and date filters were not independently exercised. Date filters do not exist in the current product. |
| API endpoint coverage | PASS | Automated tests cover health, stats, activity, URL/message scans, text/file encryption/decryption, and text/file HMAC generation/verification, including malformed/missing inputs for representative routes. |
| CORS | PASS | Preflight from configured `http://localhost:5173` returned the allowed origin. A disallowed-origin browser read was not separately exercised. |
| MongoDB connection | PASS | Live health reported MongoDB connected. Isolated QA database passed create, read across a new client connection, update, and delete; only that disposable QA database was dropped. |
| Local JSON fallback | PASS | API tests redirected activity to per-test temporary JSON files and checked that scan records feed activity and stats. |
| Persistence after application restart | BLOCKED | Mongo persistence across a new database client connection was checked; a full application restart persistence check was not performed. |
| Dataset/model training | PASS for artifact audit; training not rerun | Source data, preprocessing, label mapping, grouped split logic, and bundled model were inspected. The existing saved model was evaluated again on its domain-held-out test split; no retraining was needed for the code changes in this audit. |
| Independent message-model evaluation | BLOCKED | No suitable independent, labeled message test corpus is present. The checked-in `evaluation.json` explicitly calls its seed-set metrics illustrative and not meaningful; those scores are not reported as model performance. |
| Login/register, activity deletion, date filters | NOT IMPLEMENTED | These features are not present in the project routes/UI. History supports text and activity-type filtering only. |

### URL model evaluation

The dataset file contains 235,795 source rows. The trainer keeps URL and label columns, maps UCI source label `1` to legitimate and `0` to phishing, normalizes/parses candidate URLs, removes malformed rows and conflicting duplicate URLs, and uses registered-domain-grouped train/calibration/threshold-validation/test splits. The held-out test split contains 33,664 URLs across 26,327 registered domains. No registered domain crosses split boundaries.

Metrics below were recomputed from the bundled model on that split and matched `backend/models/url_model_metadata.json`:

| Metric | Result |
| --- | ---: |
| Accuracy at 0.5 | 0.9958 |
| Precision at 0.5 | 0.9985 |
| Recall at 0.5 | 0.9909 |
| F1 at 0.5 | 0.9947 |
| ROC-AUC | 0.9984 |
| Average precision | 0.9986 |
| Brier score | 0.0038 |
| Confusion matrix (legitimate, phishing) | `[[20068, 20], [123, 13453]]` |
| Safe-region phishing rate on test split | 0.0054 |
| Suspicious-region precision on test split | 0.9983 |

These strong metrics are limited to this dataset and split. They do not establish current threat-feed coverage or prove any individual URL is safe. The message model uses a small academic seed corpus and is substantially less reliable; its output must be treated as triage only.

## Bugs found and fixes

1. **Borderline message false alarms:** the message model returned a 44% phishing estimate for a neutral meeting note, and the old rule labeled any score at or above 40% Suspicious. Medium scores without phrase indicators now return `Needs Further Verification`; higher-risk or phrase-supported cases still return Suspicious/Phishing. The frontend result panel now uses message-specific labels and maps `Phishing` to the danger state instead of the uncertain state.
2. **Malformed text encryption envelope:** non-string Base64 fields could raise an uncaught exception. Decoding now validates Base64, envelope KDF/iteration values and decoded field lengths before decryption. Invalid envelopes return a controlled 400 response.
3. **File size enforcement mismatch:** encoded payload length alone allowed decoded files just above 6 MiB. The backend now checks decoded byte length against the advertised 6 MiB limit.
4. **Sensitive URL history data:** the API previously persisted the full URL, including path and query parameters that can contain reset/session tokens. URL scan history now stores only the parsed hostname. A regression test checks that query tokens do not appear in activity output.
5. **Misleading message result layout:** the shared result panel previously said “URL assessment” and “Submitted URL” for message scans, and did not display the message label as model output. It now renders message-specific assessment and indicator labels without echoing the submitted message.

## Security findings and limitations

- Authentication and authorization are not implemented. The API is appropriate for a local academic demo, not an internet-facing deployment. The Flask development server itself warns against production use.
- MongoDB credentials are configured through the ignored backend `.env`; keep those secrets private. Do not deploy the local demo configuration without access controls, rate limits, TLS, production server configuration, and a key-management review.
- URL model predictions are estimates from URL structure, not live reputation or page-content analysis. A Safe result is not verification. Message-model reliability is limited by the small academic seed corpus.
- File contents are encrypted in memory by the API and returned in an envelope; the app does not save plaintext uploads to its own file store. The browser file-picker/download workflow received API-level, not browser-level, coverage in this audit.
- History deletion and analytics date-range filtering are not implemented. No such functionality was replaced or simulated.
- API error responses are sanitized for unexpected server errors, and the app sets `X-Content-Type-Options`, `X-Frame-Options`, `Referrer-Policy`, and `Cache-Control` headers. Browser-rendered content uses React text rendering; no raw HTML insertion path was found in the inspected UI.

### Audit activity written to configured MongoDB

The interactive browser checks used the app's configured MongoDB-backed API. They created ordinary activity records for one URL scan, two message scans, one text encryption, and HMAC generation/verification. The app omits message bodies, passphrases, keys, and file contents from activity records. I did not delete these records or change existing user data. A separate uniquely named QA database used for CRUD testing was removed after its test records were verified and deleted.

The browser run used a temporary Vite instance on port 5174 and the updated Flask code on port 5002. A pre-existing Flask process on port 5000 was already running older code when the fixes were made. An attempt to stop that process was rejected by the execution policy, so it remains active with the pre-audit backend code. Restart that existing Flask process before using the normal `localhost:5173` setup to demonstrate the backend fixes; the updated source itself was verified through the 5002/5174 run and automated tests.

## Files changed in this audit

- `backend/ai_service.py` — conservative message-result triage for unsupported borderline output.
- `backend/app.py` — decoded file-size enforcement and hostname-only URL activity summaries.
- `backend/crypto_service.py` — strict encrypted-text envelope validation.
- `backend/tests/test_app.py` — isolated API tests and regressions for validation, activity privacy, message triage, file limits, CORS, and cryptography.
- `frontend/src/App.jsx` — accurate message assessment result labels and severity display.
- `CIPHERMIND_TEST_REPORT.md` — this audit record.

## Commands to run the project

Backend (from `backend/`, after installing `requirements.txt` and configuring `.env`):

```powershell
# Ensure any existing Flask process on port 5000 is stopped first.
python app.py
```

Frontend (from `frontend/`, after `npm install` and configuring `VITE_API_URL` in `.env`):

```powershell
npm run dev
```

Backend automated tests (from `backend/`):

```powershell
python -m unittest discover -s tests -v
```

Frontend production build (from `frontend/`):

```powershell
npm run build
```

## Readiness assessment

**Ready for a supervised local academic demonstration with stated model caveats. Not ready for public production deployment.** Core UI/API flows, encryption, integrity checks, activity persistence, and URL model evaluation passed. The message classifier needs a representative independent labeled evaluation set before its performance can be claimed. Authentication/authorization, production hosting controls, history deletion, analytics date filters, and browser-level file download testing remain outstanding.
