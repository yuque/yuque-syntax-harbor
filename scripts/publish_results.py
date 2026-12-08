#!/usr/bin/env python3
"""Publish a finished batch from jobs/ (git-ignored) into results/<model-slug>/ (committed).

Only the conclusions are committed: the aggregated scores (comparison.json), one line per trial
with its score, tokens and timings (scores.jsonl), and the run's settings (summary.json). Answers,
judge verdicts and stream logs stay in jobs/; they are run artifacts and would grow the repository
with every run.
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

# Per-trial fields kept in scores.jsonl: everything the aggregation reads, no paths into jobs/.
SCORE_FIELDS = (
    "format", "task", "condition", "task_kind", "oracle_ceiling", "passed", "errors", "score", "parse_passed",
    "input_tokens", "cached_input_tokens", "uncached_input_tokens", "output_tokens",
    "ttft_ms", "ttfr_ms", "render_lag_ms", "first_renderable_chars", "decode_ms", "tpot_ms", "elapsed_ms",
)
# Run settings kept in summary.json (the batch's per-run log and task file hashes are left out).
SUMMARY_FIELDS = (
    "prefix", "backend", "model", "judge", "pricing", "thinking_format", "git_commit",
    "started_at", "finished_at", "formats", "conditions", "total_runs", "completed_runs",
)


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


def _score_rows(audit: list[dict]) -> list[dict]:
    rows = [{k: r.get(k) for k in SCORE_FIELDS} for r in audit]
    return sorted(rows, key=lambda r: (r["format"], r["task"], r["condition"]))


def read_scores(target: Path) -> list[dict]:
    lines = (target / "scores.jsonl").read_text(encoding="utf-8").splitlines()
    return [json.loads(line) for line in lines if line.strip()]


def _write_results(target: Path, rows: list[dict], summary: dict, model: str) -> None:
    from run_syntax_suite import build_cross_format_comparison  # noqa: PLC0415 (circular at import time)

    target.mkdir(parents=True, exist_ok=True)
    (target / "scores.jsonl").write_text("".join(json.dumps(r, ensure_ascii=False) + "\n" for r in rows), encoding="utf-8")
    comparison = build_cross_format_comparison(rows, summary["formats"], summary["conditions"], summary.get("pricing"), model)
    comparison.pop("tasks", None)  # per-trial results are in scores.jsonl
    _write_json(target / "comparison.json", comparison)
    _write_json(target / "summary.json", summary)


def _kinds(rows: list[dict]) -> list[str]:
    return sorted({r.get("task_kind") or "" for r in rows})


def merge_batch(batch_dir: Path) -> Path:
    """Add a batch of other task kinds (e.g. the writing tasks) to a model's published results.

    The published trials of the kinds the batch ran are replaced; the others (e.g. the reading
    tasks) are kept as they are, so adding writing scores does not re-run or change reading scores.
    The comparison is rebuilt from the combined per-trial scores.
    """
    summary = json.loads((batch_dir / "summary.json").read_text(encoding="utf-8"))
    audit = json.loads((batch_dir / "audit.json").read_text(encoding="utf-8"))
    model = summary.get("model")
    if not model or summary.get("completed_runs") != summary.get("total_runs"):
        raise SystemExit("Only a complete model batch can be merged")
    slug = model_slug(model)
    target = RESULTS_DIR / slug
    if not (target / "scores.jsonl").is_file():
        raise SystemExit(f"Nothing published for {model} yet; publish a full run first")
    old_summary = json.loads((target / "summary.json").read_text(encoding="utf-8"))
    if any(old_summary.get(k) != summary.get(k) for k in ("pricing", "formats", "conditions")):
        raise SystemExit("The batch's pricing, formats or conditions differ from the published run")

    new_rows = _score_rows(audit)
    new_keys = {(r["format"], r["task"], r["condition"]) for r in new_rows}
    kept = [r for r in read_scores(target) if (r["format"], r["task"], r["condition"]) not in new_keys]
    combined = sorted(kept + new_rows, key=lambda r: (r["format"], r["task"], r["condition"]))

    merged = {k: v for k, v in old_summary.items() if k != "merged_batches"}
    # A batch of the same task kinds as this one is replaced by it.
    kinds = _kinds(new_rows)
    merged["merged_batches"] = [b for b in old_summary.get("merged_batches", []) if b.get("kinds") != kinds] + [
        {**{k: summary.get(k) for k in ("prefix", "judge", "git_commit", "started_at", "finished_at", "total_runs")}, "kinds": kinds}
    ]
    merged["total_runs"] = merged["completed_runs"] = len(combined)
    _write_results(target, combined, merged, model)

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
    _write_results(target, _score_rows(audit), {k: summary.get(k) for k in SUMMARY_FIELDS} | {"model": model}, model)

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
