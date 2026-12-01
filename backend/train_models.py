"""Train and evaluate the URL-only classifier on the attributed UCI PhiUSIIL dataset."""
import json
import os
from pathlib import Path

import joblib
import numpy as np
import pandas as pd
from sklearn.calibration import CalibratedClassifierCV
from sklearn.frozen import FrozenEstimator
from sklearn.metrics import (
    accuracy_score,
    average_precision_score,
    brier_score_loss,
    confusion_matrix,
    f1_score,
    precision_score,
    recall_score,
    roc_auc_score,
)
from sklearn.pipeline import Pipeline
from sklearn.svm import LinearSVC
from sklearn.model_selection import train_test_split
import tldextract

from ai_service import DATASET_URL, URL_METADATA, URL_MODEL, _parse_candidate, build_url_feature_union

BASE_DIR = Path(__file__).resolve().parent
DATASET = BASE_DIR / "ml" / "datasets" / "phiusiil.csv"
MODEL_VERSION = "phiusiil-url-structural-calibrated-v2"
EXTRACT_SUFFIX = tldextract.TLDExtract(suffix_list_urls=())


def registered_domain(value):
    """Use the bundled Public Suffix List to keep sibling hosts in the same split."""
    try:
        host = _parse_candidate(str(value))[3]
        extracted = EXTRACT_SUFFIX(host)
        return extracted.top_domain_under_public_suffix or host
    except (ValueError, IndexError):
        return None


def load_training_data(path=DATASET):
    if not Path(path).exists():
        raise FileNotFoundError(
            "UCI PhiUSIIL CSV is missing. Download data.csv from "
            f"{DATASET_URL} and save it to {Path(path)}."
        )
    data = pd.read_csv(path, usecols=["URL", "label"])
    data = data.dropna(subset=["URL", "label"]).copy()
    data["URL"] = data["URL"].astype(str).str.strip()
    data["label"] = pd.to_numeric(data["label"], errors="coerce")
    data = data.dropna(subset=["label"])
    # UCI PhiUSIIL encodes 1=legitimate and 0=phishing. Convert explicitly
    # to the detector's target convention: 1=phishing, 0=legitimate.
    source_labels = set(data["label"].astype(int).unique())
    if not source_labels.issubset({0, 1}) or source_labels != {0, 1}:
        raise ValueError(f"Unexpected UCI label values: {sorted(source_labels)}")
    data["is_phishing"] = (data["label"].astype(int) == 0).astype(int)
    canonical = []
    groups = []
    keep = []
    for index, row in data.iterrows():
        try:
            _, normalized, _, host, _, _, assessable = _parse_candidate(row["URL"])
            if not assessable:
                continue
            domain = registered_domain(normalized)
            if not domain:
                continue
        except ValueError:
            continue
        canonical.append(normalized)
        groups.append(domain)
        keep.append(index)
    data = data.loc[keep].copy()
    data["normalized_url"] = canonical
    data["registered_domain"] = groups
    # Conflicting duplicate URL labels have no defensible single target; omit them.
    label_counts = data.groupby("normalized_url")["is_phishing"].nunique()
    conflicting = set(label_counts[label_counts > 1].index)
    data = data[~data["normalized_url"].isin(conflicting)]
    data = data.drop_duplicates("normalized_url", keep="first").reset_index(drop=True)
    if data["is_phishing"].nunique() != 2:
        raise ValueError("The cleaned dataset must contain both legitimate and phishing examples.")
    return data


def grouped_splits(data, random_state=42):
    group_labels = data.groupby("registered_domain")["is_phishing"].mean().ge(0.5).astype(int)
    domain_names = group_labels.index.to_numpy()
    domain_targets = group_labels.to_numpy()
    development, test_domains = train_test_split(
        domain_names, test_size=0.15, random_state=random_state, stratify=domain_targets
    )
    dev_targets = group_labels.loc[development].to_numpy()
    train_domains, holdout_domains = train_test_split(
        development, test_size=(0.20 / 0.85), random_state=random_state + 1, stratify=dev_targets
    )
    holdout_targets = group_labels.loc[holdout_domains].to_numpy()
    calibration_domains, threshold_domains = train_test_split(
        holdout_domains, test_size=0.5, random_state=random_state + 2, stratify=holdout_targets
    )
    masks = {
        "train": data["registered_domain"].isin(train_domains),
        "calibration": data["registered_domain"].isin(calibration_domains),
        "threshold_validation": data["registered_domain"].isin(threshold_domains),
        "test": data["registered_domain"].isin(test_domains),
    }
    domain_sets = {name: set(data.loc[mask, "registered_domain"]) for name, mask in masks.items()}
    for left, lset in domain_sets.items():
        for right, rset in domain_sets.items():
            if left < right and lset.intersection(rset):
                raise RuntimeError(f"Registered domains leaked between {left} and {right} splits.")
    return masks, {name: len(domain) for name, domain in domain_sets.items()}


def choose_thresholds(y_true, phishing_probability):
    y_true = np.asarray(y_true, dtype=int)
    scores = np.asarray(phishing_probability, dtype=float)
    positive_scores = scores[y_true == 1]
    if not len(positive_scores):
        raise ValueError("Threshold validation split contains no phishing URLs.")
    # Keep the low-risk region conservative: at most 2% of held-out phishing
    # examples may fall below the safe cutoff on this separate domain split.
    safe_max = float(np.quantile(positive_scores, 0.02, method="lower"))
    safe_max = min(safe_max, 0.35)

    # Select the largest recall-producing threshold whose observed precision is
    # at least 95% and which has enough predictions to avoid a tiny-sample rule.
    suspicious_min = None
    for threshold in sorted(set(scores), reverse=True):
        predicted = scores >= threshold
        if predicted.sum() < 25:
            continue
        precision = precision_score(y_true, predicted, zero_division=0)
        if precision >= 0.95:
            suspicious_min = float(threshold)
    if suspicious_min is None:
        suspicious_min = max(0.85, float(np.quantile(scores, 0.98)))
    suspicious_min = max(suspicious_min, safe_max + 0.10)
    return {
        "safe_max_phishing_probability": round(safe_max, 6),
        "suspicious_min_phishing_probability": round(min(suspicious_min, 0.999999), 6),
        "minimum_safe_confidence": 0.80,
        "threshold_validation_target": "<=2% phishing false negatives in low-risk region and >=95% precision for Suspicious region, subject to domain-held-out sample counts",
    }


def state_for_score(score, thresholds):
    confidence = max(score, 1 - score)
    if score >= thresholds["suspicious_min_phishing_probability"]:
        return "Suspicious"
    if score <= thresholds["safe_max_phishing_probability"] and confidence >= thresholds["minimum_safe_confidence"]:
        return "Safe"
    return "Needs Further Verification"


def main():
    os.makedirs(URL_MODEL.parent, exist_ok=True)
    data = load_training_data()
    splits, domain_counts = grouped_splits(data)
    labels = data["is_phishing"].to_numpy(dtype=int)
    urls = data["normalized_url"].tolist()

    train = splits["train"].to_numpy()
    calibration = splits["calibration"].to_numpy()
    threshold_validation = splits["threshold_validation"].to_numpy()
    test = splits["test"].to_numpy()

    base_model = Pipeline([
        ("features", build_url_feature_union()),
        ("classifier", LinearSVC(C=0.5, class_weight="balanced", dual="auto", max_iter=5000, random_state=42)),
    ])
    print(f"Training URL-only LinearSVC on {int(train.sum()):,} rows across {domain_counts['train']:,} registered domains…", flush=True)
    base_model.fit(np.asarray(urls, dtype=object)[train].tolist(), labels[train])

    calibrated_model = CalibratedClassifierCV(FrozenEstimator(base_model), method="sigmoid")
    print(f"Calibrating probabilities on {int(calibration.sum()):,} separate rows…", flush=True)
    calibrated_model.fit(np.asarray(urls, dtype=object)[calibration].tolist(), labels[calibration])

    threshold_probabilities = calibrated_model.predict_proba(np.asarray(urls, dtype=object)[threshold_validation].tolist())[:, list(calibrated_model.classes_).index(1)]
    thresholds = choose_thresholds(labels[threshold_validation], threshold_probabilities)
    validation_labels = labels[threshold_validation]
    safe_region = threshold_probabilities <= thresholds["safe_max_phishing_probability"]
    suspicious_region = threshold_probabilities >= thresholds["suspicious_min_phishing_probability"]
    threshold_validation_metrics = {
        "safe_region_count": int(safe_region.sum()),
        "safe_region_phishing_rate": round(float(validation_labels[safe_region].mean()), 4) if safe_region.any() else None,
        "phishing_miss_rate_in_safe_region": round(float(safe_region[validation_labels == 1].mean()), 4),
        "suspicious_region_count": int(suspicious_region.sum()),
        "suspicious_region_precision": round(float(validation_labels[suspicious_region].mean()), 4) if suspicious_region.any() else None,
    }
    test_urls = np.asarray(urls, dtype=object)[test].tolist()
    test_labels = labels[test]
    test_probabilities = calibrated_model.predict_proba(test_urls)[:, list(calibrated_model.classes_).index(1)]
    test_predictions = (test_probabilities >= 0.5).astype(int)
    test_states = [state_for_score(float(score), thresholds) for score in test_probabilities]
    state_matrix = {
        state: {
            "count": int(sum(value == state for value in test_states)),
            "fraction": round(float(sum(value == state for value in test_states) / len(test_states)), 4),
        }
        for state in ("Safe", "Suspicious", "Needs Further Verification")
    }
    state_columns = ("Safe", "Needs Further Verification", "Suspicious")
    state_codes = {state: index for index, state in enumerate(state_columns)}
    state_confusion = [[0 for _ in state_columns] for _ in range(2)]
    for truth, state in zip(test_labels, test_states):
        state_confusion[int(truth)][state_codes[state]] += 1
    safe_test_region = np.asarray(test_states) == "Safe"
    suspicious_test_region = np.asarray(test_states) == "Suspicious"
    test_metrics = {
        "accuracy_at_0_5": round(float(accuracy_score(test_labels, test_predictions)), 4),
        "precision_at_0_5": round(float(precision_score(test_labels, test_predictions, zero_division=0)), 4),
        "recall_at_0_5": round(float(recall_score(test_labels, test_predictions, zero_division=0)), 4),
        "f1_at_0_5": round(float(f1_score(test_labels, test_predictions, zero_division=0)), 4),
        "roc_auc": round(float(roc_auc_score(test_labels, test_probabilities)), 4),
        "average_precision": round(float(average_precision_score(test_labels, test_probabilities)), 4),
        "brier_score": round(float(brier_score_loss(test_labels, test_probabilities)), 4),
        "confusion_matrix_labels_legitimate_phishing": confusion_matrix(test_labels, test_predictions, labels=[0, 1]).tolist(),
        "decision_state_confusion_matrix_rows_legitimate_phishing_columns_safe_needs_verification_suspicious": state_confusion,
        "safe_region_phishing_rate": round(float(test_labels[safe_test_region].mean()), 4) if safe_test_region.any() else None,
        "suspicious_region_precision": round(float(test_labels[suspicious_test_region].mean()), 4) if suspicious_test_region.any() else None,
        "decision_state_distribution": state_matrix,
    }

    metadata = {
        "model_version": MODEL_VERSION,
        "dataset_name": "PhiUSIIL Phishing URL (Website)",
        "dataset_source": DATASET_URL,
        "dataset_doi": "https://doi.org/10.1016/j.cose.2023.103545",
        "dataset_license": "CC BY 4.0",
        "dataset_label_mapping": {"source_1": "legitimate", "source_0": "phishing", "internal_0": "legitimate", "internal_1": "phishing"},
        "trained_on": "URL text and derived URL/hostname lexical features only; webpage-derived dataset columns are excluded",
        "rows_in_source_file": int(len(pd.read_csv(DATASET, usecols=["URL", "label"]))),
        "rows_used": int(len(data)),
        "registered_domains_by_split": domain_counts,
        "split_rows": {name: int(mask.sum()) for name, mask in splits.items()},
        "split_method": "Registered-domain grouped, stratified train/calibration/threshold-validation/test split; no registered domain crosses a split",
        "decision_thresholds": thresholds,
        "threshold_validation_metrics": threshold_validation_metrics,
        "test_metrics": test_metrics,
        "warning": "Test results are dataset-specific and are not a real-world guarantee. The training corpus was published in 2024 and cannot represent all current URLs.",
    }
    joblib.dump(calibrated_model, URL_MODEL, compress=3)
    URL_METADATA.write_text(json.dumps(metadata, indent=2), encoding="utf-8")
    print(json.dumps({"metrics": test_metrics, "thresholds": thresholds, "metadata": str(URL_METADATA)}, indent=2))


if __name__ == "__main__":
    main()
