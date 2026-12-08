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


def _copy_trials(audit: list[dict], jobs_root: Path, target: Path) -> None:
    for row in audit:
        if not row.get("trial"):
            continue
        trial = jobs_root / row["trial"]
        dest = target / "trials" / row["format"] / row["task"] / row["condition"]
        if dest.exists():
            shutil.rmtree(dest)
        dest.mkdir(parents=True)
        for answer in (trial / "artifacts/output").glob("answer.*"):
            shutil.copy2(answer, dest / answer.name)
        for rel in TRIAL_FILES:
            if (trial / rel).is_file():
                shutil.copy2(trial / rel, dest / Path(rel).name)


def merge_batch(batch_dir: Path) -> Path:
    """Add a batch of other task kinds (e.g. the writing tasks) to a model's published results.

    The published trials of the kinds the batch ran are replaced; the others (e.g. the reading
    tasks) are kept as they are, so adding writing scores does not re-run or change reading scores.
    The comparison is rebuilt from the combined audit.
    """
    from run_syntax_suite import build_cross_format_comparison  # noqa: PLC0415 (circular at import time)

    summary = json.loads((batch_dir / "summary.json").read_text(encoding="utf-8"))
    audit = json.loads((batch_dir / "audit.json").read_text(encoding="utf-8"))
    model = summary.get("model")
    if not model or summary.get("completed_runs") != summary.get("total_runs"):
        raise SystemExit("Only a complete model batch can be merged")
    slug = model_slug(model)
    target = RESULTS_DIR / slug
    if not (target / "audit.json").is_file():
        raise SystemExit(f"Nothing published for {model} yet; publish a full run first")
    old_summary = json.loads((target / "summary.json").read_text(encoding="utf-8"))
    if old_summary.get("pricing") != summary.get("pricing") or old_summary.get("formats") != summary.get("formats") or old_summary.get("conditions") != summary.get("conditions"):
        raise SystemExit("The batch's pricing, formats or conditions differ from the published run")

    new_keys = {(r["format"], r["task"], r["condition"]) for r in audit}
    kept = [r for r in json.loads((target / "audit.json").read_text(encoding="utf-8")) if (r["format"], r["task"], r["condition"]) not in new_keys]
    combined = sorted(kept + audit, key=lambda r: (r["format"], r["task"], r["condition"]))
    _copy_trials(audit, batch_dir.parent.parent, target)
    _write_json(target / "audit.json", combined)
    _write_json(target / "comparison.json", build_cross_format_comparison(combined, summary["formats"], summary["conditions"], summary.get("pricing"), model))

    merged = {k: v for k, v in old_summary.items() if k != "merged_batches"}
    # A batch whose trials are all replaced by this one is no longer part of the published results.
    covered = set(summary.get("task_hashes") or {})
    merged["merged_batches"] = [b for b in old_summary.get("merged_batches", []) if not set(b.get("task_hashes") or {}) <= covered] + [
        {k: summary.get(k) for k in ("prefix", "judge", "git_commit", "started_at", "finished_at", "total_runs", "task_hashes")}
    ]
    merged["total_runs"] = len(combined)
    merged["completed_runs"] = len(combined)
    _write_json(target / "summary.json", merged)

    models = load_index()
    for m in models:
        if m["slug"] == slug:
            m["total_runs"] = len(combined)
            m["audit_passed"] = sum(1 for r in combined if r.get("passed"))
            m["merged_batches"] = [b["prefix"] for b in merged["merged_batches"]]
    _write_json(INDEX_FILE, {"models": models})
    return target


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

    _copy_trials(audit, batch_dir.parent.parent, target)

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
    parser.add_argument("--merge", action="store_true", help="Add the batch's task kinds to the model's published results instead of replacing them")
    args = parser.parse_args()
    batch_dir = ROOT / "jobs" / args.batch
    if not (batch_dir / "comparison.json").is_file():
        parser.error(f"No finished batch at {batch_dir}")
    target = merge_batch(batch_dir) if args.merge else publish_batch(batch_dir, label=args.label, primary=args.primary, model=args.model)
    print(f"Published {args.batch} -> {target.relative_to(ROOT)}")


if __name__ == "__main__":
    main()
