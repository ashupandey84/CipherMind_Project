"""URL and message classifiers plus shared URL normalization/features."""
from functools import lru_cache
import ipaddress
import json
import os
import re
from datetime import datetime, timezone
from pathlib import Path
from urllib.parse import urlsplit

import joblib
import tldextract
from sklearn.feature_extraction import DictVectorizer
from sklearn.pipeline import Pipeline
from sklearn.preprocessing import FunctionTransformer

MODEL_DIR = Path(os.getenv("MODEL_DIR", Path(__file__).with_name("models")))
URL_MODEL = MODEL_DIR / "url_model.joblib"
MSG_MODEL = MODEL_DIR / "message_model.joblib"
URL_METADATA = MODEL_DIR / "url_model_metadata.json"
DATASET_URL = "https://archive.ics.uci.edu/dataset/967/phiusiil+phishing+url+dataset"
_PUBLIC_SUFFIX = tldextract.TLDExtract(suffix_list_urls=())
_SUSPICIOUS_WORDS = ("login", "verify", "update", "secure", "account", "bank", "confirm", "password", "wallet", "signin", "otp", "billing", "unlock", "support")
_SHORTENERS = {"bit.ly", "tinyurl.com", "t.co", "goo.gl", "ow.ly", "is.gd", "buff.ly", "cutt.ly", "rebrand.ly"}
_LABEL_RE = re.compile(r"^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$", re.IGNORECASE)


def _parse_candidate(value):
    if not isinstance(value, str) or not value.strip() or len(value) > 2048:
        raise ValueError("Enter a URL containing 1 to 2048 characters.")
    original = value.strip()
    if any(ord(char) < 32 or char.isspace() for char in original):
        raise ValueError("The URL contains whitespace or control characters.")
    if re.search(r"%(?![0-9A-Fa-f]{2})", original):
        raise ValueError("The URL contains an invalid percent-encoding escape.")
    candidate = original if re.match(r"^[a-zA-Z][a-zA-Z0-9+.-]*://", original) else "https://" + original
    try:
        parsed = urlsplit(candidate)
        host = parsed.hostname
        port = parsed.port
    except ValueError as exc:
        raise ValueError("The URL has an invalid host or port.") from exc
    if parsed.scheme.lower() not in ("http", "https"):
        raise ValueError("Only HTTP and HTTPS URLs can be analyzed.")
    if not host:
        raise ValueError("Enter a URL with a hostname.")
    try:
        ascii_host = host.encode("idna").decode("ascii").lower().rstrip(".")
    except UnicodeError as exc:
        raise ValueError("The hostname is not valid internationalized domain text.") from exc
    if not ascii_host or len(ascii_host) > 253:
        raise ValueError("The hostname is invalid or too long.")
    try:
        address = ipaddress.ip_address(ascii_host.strip("[]"))
        is_ip = True
    except ValueError:
        address = None
        is_ip = False
        labels = ascii_host.split(".")
        if any(not _LABEL_RE.fullmatch(part) for part in labels):
            raise ValueError("The hostname contains an invalid DNS label.")
    host_has_public_suffix = is_ip or ascii_host == "localhost" or bool(_PUBLIC_SUFFIX(ascii_host).suffix)
    # A single-label hostname (for example, a brand typed without its TLD) is
    # not a valid public URL hostname. Keep localhost available for local tools,
    # but reject other bare labels before they reach feature extraction/modeling.
    if not host_has_public_suffix:
        if "." not in ascii_host:
            raise ValueError("Enter a URL with a fully qualified hostname.")
        return original, candidate, parsed, ascii_host, port, is_ip, False
    display_host = f"[{ascii_host}]" if address and address.version == 6 else ascii_host
    userinfo = ""
    if parsed.username is not None:
        userinfo = parsed.netloc.rsplit("@", 1)[0] + "@"
    netloc = f"{userinfo}{display_host}" + (f":{port}" if port is not None else "")
    normalized = parsed._replace(scheme=parsed.scheme.lower(), netloc=netloc).geturl()
    return original, normalized, parsed, ascii_host, port, is_ip, True


def normalize_url(value):
    """Return (submitted, canonical HTTP(S) URL, parsed URL, hostname, port, IP, assessable)."""
    return _parse_candidate(value)


def _numeric_and_categorical_features(url):
    submitted, normalized, parsed, host, port, is_ip, _ = _parse_candidate(url)
    path = parsed.path or "/"
    query = parsed.query or ""
    host_labels = host.split(".")
    suffix = _PUBLIC_SUFFIX(host)
    tld = suffix.suffix.lower() if suffix.suffix else "unknown"
    digits = sum(char.isdigit() for char in normalized)
    specials = sum(not char.isalnum() for char in normalized)
    lowered = normalized.lower()
    keyword_count = sum(lowered.count(word) for word in _SUSPICIOUS_WORDS)
    last_label = host_labels[-1]
    path_suffix = Path(path.rsplit("/", 1)[-1]).suffix.lower() or "none"
    return {
        "url_length": len(normalized),
        "host_length": len(host),
        "path_length": len(path),
        "query_length": len(query),
        "host_dot_count": host.count("."),
        "subdomain_labels": max(0, len(host_labels) - len(suffix.domain.split(".")) - (len(suffix.suffix.split(".")) if suffix.suffix else 0)),
        "max_host_label_length": max((len(label) for label in host_labels), default=0),
        "hyphen_count": normalized.count("-"),
        "at_count": normalized.count("@"),
        "question_count": normalized.count("?"),
        "equals_count": normalized.count("="),
        "ampersand_count": normalized.count("&"),
        "percent_count": normalized.count("%"),
        "slash_count": normalized.count("/"),
        "digit_count": digits,
        "digit_ratio": digits / max(1, len(normalized)),
        "special_character_ratio": specials / max(1, len(normalized)),
        "query_parameter_count": query.count("&") + (1 if query else 0),
        "path_segment_count": sum(bool(segment) for segment in path.split("/")),
        "keyword_count": keyword_count,
        "scheme_is_https": int(parsed.scheme.lower() == "https"),
        "uses_ip_address": int(is_ip),
        "has_port": int(port is not None),
        "has_userinfo": int(parsed.username is not None),
        "has_punycode": int("xn--" in host),
        "has_fragment": int(bool(parsed.fragment)),
        "is_shortener": int(host.removeprefix("www.") in _SHORTENERS),
        "tld": tld,
        "last_host_label": last_label,
        "path_suffix": path_suffix,
    }


def url_lexical_feature_records(urls):
    """Shared sklearn transformer input. Uses URL/host text only, never page content."""
    return [_numeric_and_categorical_features(url) for url in urls]


def build_url_feature_union():
    """Use structural URL signals, avoiding host-name memorization on unseen domains."""
    return Pipeline([
        ("records", FunctionTransformer(url_lexical_feature_records, validate=False)),
        ("vectorizer", DictVectorizer(sparse=True)),
    ])


def _model(path):
    if not path.exists():
        raise RuntimeError("The trained model is unavailable. Run `python train_models.py` from the backend directory.")
    return joblib.load(path)


@lru_cache(maxsize=2)
def _load_model(path_string):
    return _model(Path(path_string))


def model_status():
    metadata = {}
    try:
        metadata = json.loads(URL_METADATA.read_text(encoding="utf-8"))
    except (OSError, ValueError):
        pass
    url_available = URL_MODEL.exists() and bool(metadata.get("trained_on"))
    message_available = MSG_MODEL.exists()
    return {
        "url": url_available,
        "message": message_available,
        "trained": url_available and message_available,
        "dataset": metadata.get("dataset_name", "URL model training metadata unavailable"),
        "dataset_rows": metadata.get("rows_used"),
        "model_version": metadata.get("model_version"),
        "thresholds": metadata.get("decision_thresholds"),
    }


def feature_details(url):
    submitted, normalized, parsed, host, port, is_ip, assessable = _parse_candidate(url)
    values = _numeric_and_categorical_features(normalized)
    indicators = []
    if not assessable:
        indicators.append("Hostname has no recognized public suffix; the model cannot assess this as a public URL.")
    if values["has_userinfo"]:
        indicators.append("URL includes user information before the host, which can obscure the destination.")
    if values["uses_ip_address"]:
        indicators.append("The hostname is a raw IP address rather than a registered domain.")
    if values["has_punycode"]:
        indicators.append("The hostname uses punycode; inspect it for lookalike characters.")
    if values["is_shortener"]:
        indicators.append("The hostname is a URL shortener, so its final destination is not visible here.")
    if values["subdomain_labels"] >= 3:
        indicators.append("The URL contains several subdomain labels.")
    if values["keyword_count"]:
        indicators.append("The URL contains account, sign-in, or verification themed words.")
    if values["digit_ratio"] >= 0.25:
        indicators.append("A relatively large share of URL characters are digits.")
    if parsed.scheme.lower() == "http":
        indicators.append("Uses HTTP rather than encrypted HTTPS. HTTPS alone does not establish legitimacy.")
    return values, indicators


def _metadata():
    try:
        return json.loads(URL_METADATA.read_text(encoding="utf-8"))
    except (OSError, ValueError) as exc:
        raise RuntimeError("URL model thresholds are unavailable. Retrain the URL model from the backend directory.") from exc


def scan_url(url: str) -> dict:
    submitted, normalized, parsed, host, port, is_ip, assessable = _parse_candidate(url)
    details, indicators = feature_details(url)
    timestamp = datetime.now(timezone.utc).isoformat()
    if not assessable:
        return {
            "submitted_url": submitted,
            "label": "Needs Further Verification",
            "prediction": None,
            "model_prediction": None,
            "risk": None,
            "confidence": None,
            "risk_level": "Unknown",
            "indicators": indicators,
            "features": details,
            "timestamp": timestamp,
            "explanation": "This input is not a fully qualified public hostname, so the trained URL model was not asked to classify it.",
            "warning": "No safety claim was made.",
        }

    model = _load_model(str(URL_MODEL))
    probabilities = model.predict_proba([normalized])[0]
    classes = list(model.classes_)
    phishing_probability = float(probabilities[classes.index(1)])
    model_prediction = "Phishing" if phishing_probability >= 0.5 else "Legitimate"
    confidence = max(phishing_probability, 1.0 - phishing_probability)
    thresholds = _metadata()["decision_thresholds"]
    if phishing_probability >= thresholds["suspicious_min_phishing_probability"]:
        label = "Suspicious"
    elif phishing_probability <= thresholds["safe_max_phishing_probability"] and confidence >= thresholds["minimum_safe_confidence"]:
        label = "Safe"
    else:
        label = "Needs Further Verification"
    risk_level = "High" if label == "Suspicious" else "Low" if label == "Safe" else "Moderate"
    explanation = (
        "The calibrated model places this URL in its high phishing-risk range."
        if label == "Suspicious" else
        "The calibrated model places this URL in its low-risk range. This is not a guarantee of safety."
        if label == "Safe" else
        "The model score falls between the validated low-risk and high-risk decision thresholds."
    )
    return {
        "submitted_url": submitted,
        "normalized_url": normalized,
        "label": label,
        "prediction": "Likely phishing" if model_prediction == "Phishing" else "Likely legitimate",
        "model_prediction": model_prediction,
        "risk": round(phishing_probability * 100, 1),
        "confidence": round(confidence * 100, 1),
        "risk_level": risk_level,
        "indicators": indicators,
        "features": details,
        "timestamp": timestamp,
        "explanation": explanation,
        "warning": "A Safe model result is an estimate, not verification that the site is trustworthy.",
    }


def scan_message(message: str) -> dict:
    if not isinstance(message, str) or not message.strip():
        raise ValueError("Message cannot be empty.")
    model = _load_model(str(MSG_MODEL))
    probabilities = model.predict_proba([message])[0]
    classes = list(model.classes_)
    risk = float(probabilities[classes.index("phishing")]) * 100
    phrases = [phrase for phrase in ("urgent", "verify", "password", "click here", "account blocked", "suspended", "share otp", "claim now", "processing fee", "limited time") if phrase in message.lower()]
    # Keep medium-confidence, featureless messages out of the definitive
    # Suspicious bucket. The bundled message model has only a small academic
    # seed corpus, so borderline output should be reviewed rather than treated
    # as a strong phishing verdict.
    label = (
        "Phishing" if risk >= 75 else
        "Suspicious" if risk >= 40 and phrases else
        "Needs Further Verification" if risk >= 40 else
        "Suspicious" if phrases else
        "Safe"
    )
    return {"label": label, "risk": round(risk, 1), "risk_level": "High" if risk >= 75 else "Moderate" if risk >= 40 else "Low", "indicators": phrases, "timestamp": datetime.now(timezone.utc).isoformat(), "warning": "This local message model uses a small academic seed set. Treat results as indicators, not proof."}
