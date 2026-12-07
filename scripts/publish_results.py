#!/usr/bin/env python3
"""Publish a finished batch from jobs/ (git-ignored) into results/<model-slug>/ (committed).

Copies the batch summary, per-trial audit and cross-format comparison, plus each trial's
exact answer, verifier verdict and stream metrics, so every README number can be re-derived
and every score inspected without re-running the model.
"""

from __future__ import annotations

import argparse
import json
from pathlib import Path
import re
import shutil

ROOT = Path(__file__).resolve().parents[1]
RESULTS_DIR = ROOT / "results"
INDEX_FILE = RESULTS_DIR / "index.json"
TRIAL_FILES = ("verifier/details.json", "agent/metrics.json")


def model_slug(model: str) -> str:
    """deepseek/deepseek-chat -> deepseek-deepseek-chat"""
    slug = re.sub(r"[^a-z0-9.]+", "-", model.lower()).strip("-.")
    if not slug:
        raise ValueError(f"Cannot derive a slug from model {model!r}")
    return slug


def load_index() -> list[dict]:
    if not INDEX_FILE.is_file():
        return []
    return json.loads(INDEX_FILE.read_text(encoding="utf-8"))["models"]


def _write_json(path: Path, value: object) -> None:
    path.write_text(json.dumps(value, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")


def publish_batch(batch_dir: Path, label: str | None = None, primary: bool = False, model: str | None = None) -> Path:
    summary = json.loads((batch_dir / "summary.json").read_text(encoding="utf-8"))
    audit = json.loads((batch_dir / "audit.json").read_text(encoding="utf-8"))
    model = summary.get("model") or model
    if not model:
        raise SystemExit("Only model batches can be published (oracle batches have no model)")
    if summary.get("completed_runs") != summary.get("total_runs"):
        raise SystemExit(f"Batch is incomplete: {summary.get('completed_runs')}/{summary.get('total_runs')} runs")

    if not any(row.get("passed") for row in audit):
        raise SystemExit("No trial in this batch passed the run audit (check the API key and endpoint); nothing to publish")

    slug = model_slug(model)
    target = RESULTS_DIR / slug
    if target.exists():
        shutil.rmtree(target)
    target.mkdir(parents=True)
    for name in ("summary.json", "audit.json", "comparison.json"):
        shutil.copy2(batch_dir / name, target / name)

    jobs_root = batch_dir.parent.parent
    for row in audit:
        if not row.get("trial"):
            continue
        trial = jobs_root / row["trial"]
        dest = target / "trials" / row["format"] / row["task"] / row["condition"]
        dest.mkdir(parents=True, exist_ok=True)
        for answer in (trial / "artifacts/output").glob("answer.*"):
            shutil.copy2(answer, dest / answer.name)
        for rel in TRIAL_FILES:
            if (trial / rel).is_file():
                shutil.copy2(trial / rel, dest / Path(rel).name)

    entry = {
        "slug": slug,
        "model": model,
        "label": label or model,
        "batch": batch_dir.name,
        "backend": summary.get("backend"),
        "total_runs": summary.get("total_runs"),
        "audit_passed": sum(1 for row in audit if row.get("passed")),
    }
    models = [m for m in load_index() if m["slug"] != slug]
    previous = next((i for i, m in enumerate(load_index()) if m["slug"] == slug), None)
    if primary:
        models.insert(0, entry)
    elif previous is not None:
        models.insert(previous, entry)
    else:
        models.append(entry)
    _write_json(INDEX_FILE, {"models": models})
    return target


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--batch", required=True, help="Batch directory name under jobs/")
    parser.add_argument("--label", help="Display name for the model (default: the model ID)")
    parser.add_argument("--model", help="Model ID, only needed if the batch summary does not record one")
    parser.add_argument("--primary", action="store_true", help="List this model first; its charts keep the default file names")
    args = parser.parse_args()
    batch_dir = ROOT / "jobs" / args.batch
    if not (batch_dir / "comparison.json").is_file():
        parser.error(f"No finished batch at {batch_dir}")
    target = publish_batch(batch_dir, label=args.label, primary=args.primary, model=args.model)
    print(f"Published {args.batch} -> {target.relative_to(ROOT)}")


if __name__ == "__main__":
    main()
