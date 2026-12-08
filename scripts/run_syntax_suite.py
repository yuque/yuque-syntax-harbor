#!/usr/bin/env python3
"""Run and audit the benchmark, one model per run: 17 reading tasks × 4 formats × 2 conditions,
plus the 34 writing tasks when the editor kernel that grades them is installed."""

from __future__ import annotations

import argparse
from concurrent.futures import ThreadPoolExecutor, as_completed
from datetime import datetime
import hashlib
import json
import os
from pathlib import Path
import shutil
import subprocess
import sys
import time
import tomllib
from zoneinfo import ZoneInfo

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / "scripts"))
from publish_results import merge_batch, model_slug, publish_batch
from run_syntax import (
    FORMATS,
    FORMAT_EXTENSIONS,
    THINKING_FORMATS,
    discover_tasks,
    docker_environment,
    load_env_file,
)

CONDITIONS = ("without_syntax", "with_syntax")


def write_json(path: Path, value: object) -> None:
    tmp = path.with_suffix(".tmp")
    tmp.write_text(json.dumps(value, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    tmp.replace(path)


def task_hashes(tasks: dict[tuple[str, str], Path]) -> dict[str, dict[str, str]]:
    out: dict[str, dict[str, str]] = {}
    for (fmt, name), directory in tasks.items():
        out[f"{fmt}/{name}"] = {
            p.relative_to(directory).as_posix(): hashlib.sha256(p.read_bytes()).hexdigest()
            for p in sorted(directory.rglob("*"))
            if p.is_file() and p.suffix in {".md", ".ymd", ".json", ".lake", ".toml", ".cjs", ".sh", ".yaml", ".txt"}
        }
    return out


def message_text(value: object) -> str:
    if isinstance(value, str):
        return value
    if isinstance(value, list):
        return "".join(part.get("text", "") for part in value if isinstance(part, dict) and part.get("type") == "text")
    return ""


KINDS = ("semantics", "syntax", "selection")


def writing_parser() -> str | None:
    """How written YMD answers can be parsed here: 'kernel', 'yuque-open-api', or None."""
    probe = "const p = require('./format-core/src/codecs.cjs').parserFor('ymd'); process.stdout.write(p || '')"
    out = subprocess.run(["node", "-e", probe], cwd=ROOT, capture_output=True, text=True)
    return out.stdout.strip() or None


def reasoning_is_off(req: dict, payload: dict) -> bool:
    """True when the request that was actually sent asks for no reasoning, in any supported dialect."""
    if req.get("thinkingFormat") == "omit":
        return not any(k in payload for k in ("reasoning_effort", "thinking", "enable_thinking", "reasoning"))
    return (
        payload.get("reasoning_effort") == "none"
        or payload.get("thinking") == {"type": "disabled"}
        or payload.get("enable_thinking") is False
        or (payload.get("reasoning") or {}).get("effort") == "none"
    )


def audit_trial(root: Path, item: dict, task_dir: Path, expected_model: str | None) -> dict:
    trials = list((root / "jobs" / item["job"]).glob("*/result.json"))
    if len(trials) != 1:
        return {**item, "passed": False, "errors": ["Expected exactly one trial directory"]}
    trial = trials[0].parent
    ext = FORMAT_EXTENSIONS[item["format"]]
    out_file = f"answer.{ext}"
    errors = []
    try:
        t_res = json.loads((trial / "result.json").read_text(encoding="utf-8"))
        if t_res.get("exception_info"):
            errors.append(f"Infrastructure error: {t_res['exception_info'].get('exception_type')}")
            return {**item, "passed": False, "errors": errors, "trial": str(trial.relative_to(root))}

        details = json.loads((trial / "verifier/details.json").read_text(encoding="utf-8"))
        spec = json.loads((task_dir / "tests/spec.json").read_text(encoding="utf-8"))

        input_tokens = None
        cached_input_tokens = None
        uncached_input_tokens = None
        output_tokens = None
        ttft_ms = None
        ttfr_ms = None
        render_lag_ms = None
        first_renderable_chars = None
        decode_ms = None
        tpot_ms = None
        elapsed_ms = 0

        if item["condition"] != "oracle":
            req = json.loads((trial / "agent/request.json").read_text(encoding="utf-8"))
            payload = json.loads((trial / "agent/request-payload.json").read_text(encoding="utf-8"))
            metrics = json.loads((trial / "agent/metrics.json").read_text(encoding="utf-8"))
            resp = json.loads((trial / "agent/response.json").read_text(encoding="utf-8"))
            answer_bytes = (trial / "artifacts/output" / out_file).read_bytes()
            instruction = (task_dir / "instruction.md").read_text(encoding="utf-8")

            users = [m for m in payload.get("messages", []) if m.get("role") == "user"]
            checks = {
                "configured model": expected_model is None or req.get("model") == expected_model,
                "format matched": req.get("format") == item["format"],
                "unchanged task": req.get("instruction") == instruction and len(users) == 1 and message_text(users[0].get("content")) == instruction,
                "condition matched": req.get("condition") == item["condition"],
                "single tool-free call": metrics.get("llmCalls") == 1 and metrics.get("toolCalls") == 0 and not payload.get("tools"),
                "exact answer archived": answer_bytes == "".join(p.get("text", "") for p in resp.get("content", []) if p.get("type") == "text").encode("utf-8"),
                "skill mounting": bool(req.get("skill")) == (item["condition"] == "with_syntax"),
                "reasoning off": reasoning_is_off(req, payload) and payload.get("temperature") == req.get("temperature"),
            }
            errors.extend(k for k, ok in checks.items() if not ok)
            usage = metrics.get("usage", {})
            # Asking for no reasoning is not enough: some models reason regardless.
            if usage.get("reasoning"):
                errors.append("reasoning tokens in response")
            cached_input_tokens = usage.get("cacheRead") or 0
            uncached_input_tokens = (usage.get("input") or 0) + (usage.get("cacheWrite") or 0)
            input_tokens = uncached_input_tokens + cached_input_tokens
            output_tokens = usage.get("output") or 0
            elapsed_ms = metrics.get("elapsedMs") or 0
            ttft_ms = metrics.get("ttftMs")
            ttfr_ms = metrics.get("ttfrMs")
            render_lag_ms = metrics.get("renderLagMs")
            first_renderable_chars = metrics.get("firstRenderableChars")
            decode_ms = metrics.get("decodeMs")
            tpot_ms = metrics.get("tpotMs")

        if len(details.get("checks", [])) != len(spec.get("dimensions", [])):
            errors.append("Dimension count mismatch")

        return {
            **item,
            "task_kind": spec.get("task_kind"),
            "oracle_ceiling": spec.get("oracle_ceiling", 1.0),
            "passed": not errors,
            "errors": errors,
            "trial": str(trial.relative_to(root)),
            "score": details.get("reward"),
            "parse_passed": details.get("parse_passed"),
            "input_tokens": input_tokens,
            "cached_input_tokens": cached_input_tokens,
            "uncached_input_tokens": uncached_input_tokens,
            "output_tokens": output_tokens,
            "ttft_ms": ttft_ms,
            "ttfr_ms": ttfr_ms,
            "render_lag_ms": render_lag_ms,
            "first_renderable_chars": first_renderable_chars,
            "decode_ms": decode_ms,
            "tpot_ms": tpot_ms,
            "elapsed_ms": elapsed_ms,
        }
    except Exception as exc:
        return {**item, "passed": False, "errors": errors + [str(exc)]}


# DeepSeek V3 (deepseek-chat) official production pricing in CNY per 1M tokens:
# cache hit input: ¥0.5/1M, cache miss dynamic input: ¥2.0/1M, serial output: ¥8.0/1M.
PRICE_CACHE_HIT_PER_1M = 0.5
PRICE_UNCACHED_IN_PER_1M = 2.0
PRICE_OUTPUT_PER_1M = 8.0

DEEPSEEK_CHAT_PRICING = {
    "provider": "deepseek-chat",
    "currency": "CNY",
    "cache_hit_input_per_1m": PRICE_CACHE_HIT_PER_1M,
    "uncached_input_per_1m": PRICE_UNCACHED_IN_PER_1M,
    "output_per_1m": PRICE_OUTPUT_PER_1M,
}
PRICING_FIELDS = ("cache_hit_input_per_1m", "uncached_input_per_1m", "output_per_1m")


def resolve_pricing(cfg: dict, model: str | None) -> dict | None:
    """Per-model list prices from `[pricing."<provider>/<model-id>"]`; None leaves cost columns empty."""
    entry = (cfg.get("pricing") or {}).get(model or "")
    if entry is None:
        return dict(DEEPSEEK_CHAT_PRICING) if model == "deepseek/deepseek-chat" else None
    missing = [k for k in ("currency", *PRICING_FIELDS) if k not in entry]
    if missing:
        raise SystemExit(f"[pricing.\"{model}\"] is missing: {', '.join(missing)}")
    return {
        "provider": entry.get("provider", model),
        "currency": str(entry["currency"]).upper(),
        **{k: float(entry[k]) for k in PRICING_FIELDS},
    }


def _avg(vals: list[float | int], ndigits: int = 1) -> float | None:
    return round(sum(vals) / len(vals), ndigits) if vals else None


def _summarize_slice(runs: list[dict], base_in_lookup: dict[tuple[str, str], int], pricing: dict | None) -> dict:
    in_toks = [r["input_tokens"] for r in runs if r.get("input_tokens") is not None]
    cached_toks = [r["cached_input_tokens"] for r in runs if r.get("cached_input_tokens") is not None]
    uncached_toks = [r["uncached_input_tokens"] for r in runs if r.get("uncached_input_tokens") is not None]
    out_toks = [r["output_tokens"] for r in runs if r.get("output_tokens") is not None]
    dyn_in_toks = [
        base_in_lookup.get((r["format"], r["task"]), r.get("uncached_input_tokens"))
        for r in runs
        if base_in_lookup.get((r["format"], r["task"]), r.get("uncached_input_tokens")) is not None
    ]
    ttfts = [r["ttft_ms"] for r in runs if r.get("ttft_ms") is not None]
    ttfrs = [r["ttfr_ms"] for r in runs if r.get("ttfr_ms") is not None]
    lags = [r["render_lag_ms"] for r in runs if r.get("render_lag_ms") is not None]
    decs = [r["decode_ms"] for r in runs if r.get("decode_ms") is not None]
    tpots = [r["tpot_ms"] for r in runs if r.get("tpot_ms") is not None and r["tpot_ms"] > 0]
    elapseds = [r["elapsed_ms"] for r in runs if r.get("elapsed_ms") is not None]

    mean_in = _avg(in_toks, 1)
    mean_cached = _avg(cached_toks, 1)
    mean_uncached = _avg(uncached_toks, 1)
    mean_dyn_in = _avg(dyn_in_toks, 1)
    mean_out = _avg(out_toks, 1)
    mean_ttft = _avg(ttfts, 1)
    mean_ttfr = _avg(ttfrs, 1)
    mean_lag = _avg(lags, 1)
    mean_dec = _avg(decs, 1)
    mean_elapsed = _avg(elapseds, 1)

    dyn_cost_1k = None
    out_cost_share = None
    if pricing and mean_dyn_in is not None and mean_out is not None:
        in_c = mean_dyn_in * pricing["uncached_input_per_1m"] / 1000.0
        out_c = mean_out * pricing["output_per_1m"] / 1000.0
        total_dyn = in_c + out_c
        dyn_cost_1k = round(total_dyn, 4)
        out_cost_share = round(out_c / total_dyn, 4) if total_dyn > 0 else None

    billed_cost_1k = None
    if pricing and mean_cached is not None and mean_uncached is not None and mean_out is not None:
        billed_cost_1k = round(
            (
                mean_cached * pricing["cache_hit_input_per_1m"]
                + mean_uncached * pricing["uncached_input_per_1m"]
                + mean_out * pricing["output_per_1m"]
            ) / 1000.0,
            4,
        )

    # Costs are per 1k tasks in the pricing currency; the *_cny keys are kept for CNY-priced models.
    cost_fields = {"dynamic_cost_per_1k": dyn_cost_1k, "billed_cost_per_1k": billed_cost_1k}
    if not pricing or pricing["currency"] == "CNY":
        cost_fields.update({"dynamic_cost_per_1k_cny": dyn_cost_1k, "billed_cost_per_1k_cny": billed_cost_1k})

    return {
        "mean_input_tokens": mean_in,
        "mean_cached_input_tokens": mean_cached,
        "mean_uncached_input_tokens": mean_uncached,
        "cache_hit_rate": round(sum(cached_toks) / sum(in_toks), 4) if in_toks and sum(in_toks) > 0 else None,
        "mean_dynamic_input_tokens": mean_dyn_in,
        "mean_output_tokens": mean_out,
        "mean_ttft_ms": mean_ttft,
        "mean_ttfr_ms": mean_ttfr,
        "mean_render_lag_ms": mean_lag,
        "mean_decode_ms": mean_dec,
        "mean_tpot_ms": _avg(tpots, 2),
        "mean_elapsed_ms": mean_elapsed,
        "decode_time_share": round(mean_dec / mean_elapsed, 4) if mean_dec is not None and mean_elapsed else None,
        **cost_fields,
        "output_cost_share": out_cost_share,
    }


def build_cross_format_comparison(
    audit: list[dict],
    formats: list[str],
    conditions: list[str],
    pricing: dict | None = DEEPSEEK_CHAT_PRICING,
    model: str | None = None,
) -> dict:
    base_in_lookup: dict[tuple[str, str], int] = {
        (r["format"], r["task"]): r["input_tokens"]
        for r in audit
        if r.get("condition") == "without_syntax" and r.get("input_tokens") is not None
    }
    matrix: dict[str, dict[str, dict]] = {}
    for fmt in formats:
        matrix[fmt] = {}
        for cond in conditions:
            runs = [r for r in audit if r["format"] == fmt and r["condition"] == cond and r.get("passed") and r.get("score") is not None]
            by_kind = {}
            for kind in KINDS:
                k_runs = [r for r in runs if r.get("task_kind") == kind]
                if not k_runs:
                    by_kind[kind] = None
                    continue
                by_kind[kind] = {
                    "count": len(k_runs),
                    "mean_score": round(sum(r["score"] for r in k_runs) / len(k_runs), 4),
                    "oracle_ceiling": round(sum(r.get("oracle_ceiling", 1.0) for r in k_runs) / len(k_runs), 4),
                    "full_pass": sum(1 for r in k_runs if r["score"] == 1),
                    "parse_pass_rate": round(sum(1 for r in k_runs if r.get("parse_passed")) / len(k_runs), 4),
                    **_summarize_slice(k_runs, base_in_lookup, pricing),
                }
            matrix[fmt][cond] = {
                "scored": len(runs),
                "mean_score": round(sum(r["score"] for r in runs) / len(runs), 4) if runs else None,
                "oracle_ceiling": round(sum(r.get("oracle_ceiling", 1.0) for r in runs) / len(runs), 4) if runs else None,
                "full_pass": sum(1 for r in runs if r["score"] == 1),
                "parse_pass_rate": round(sum(1 for r in runs if r.get("parse_passed")) / len(runs), 4) if runs else None,
                **_summarize_slice(runs, base_in_lookup, pricing),
                "by_kind": by_kind,
            }

    # Compute relative bloat & steady-state dynamic cost multipliers against YMD baseline
    if "ymd" in matrix:
        for cond in conditions:
            ymd_m = matrix["ymd"].get(cond) or {}
            ymd_in = ymd_m.get("mean_dynamic_input_tokens")
            ymd_out = ymd_m.get("mean_output_tokens")
            ymd_dyn_cost = ymd_m.get("dynamic_cost_per_1k")
            for fmt in formats:
                m = matrix[fmt].get(cond)
                if not m:
                    continue
                m["input_bloat_vs_ymd"] = round(m["mean_dynamic_input_tokens"] / ymd_in, 2) if m.get("mean_dynamic_input_tokens") and ymd_in else None
                m["output_bloat_vs_ymd"] = round(m["mean_output_tokens"] / ymd_out, 2) if m.get("mean_output_tokens") and ymd_out else None
                m["dynamic_cost_ratio_vs_ymd"] = round(m["dynamic_cost_per_1k"] / ymd_dyn_cost, 2) if m.get("dynamic_cost_per_1k") and ymd_dyn_cost else None

    by_task: dict[str, dict] = {}
    for r in audit:
        by_task.setdefault(r["task"], {"task": r["task"], "task_kind": r.get("task_kind"), "results": {}})
        by_task[r["task"]]["results"].setdefault(r["format"], {})[r["condition"]] = {
            "score": r.get("score"),
            "oracle_ceiling": r.get("oracle_ceiling"),
            "parse_passed": r.get("parse_passed"),
            "input_tokens": r.get("input_tokens"),
            "cached_input_tokens": r.get("cached_input_tokens"),
            "uncached_input_tokens": r.get("uncached_input_tokens"),
            "output_tokens": r.get("output_tokens"),
            "ttft_ms": r.get("ttft_ms"),
            "ttfr_ms": r.get("ttfr_ms"),
            "render_lag_ms": r.get("render_lag_ms"),
            "decode_ms": r.get("decode_ms"),
            "tpot_ms": r.get("tpot_ms"),
            "elapsed_ms": r.get("elapsed_ms"),
            "trial": r.get("trial"),
            "passed_audit": r.get("passed"),
            "errors": r.get("errors", []),
        }

    return {
        "model": model,
        "formats": formats,
        "conditions": conditions,
        "pricing_model": pricing,
        "matrix": matrix,
        "tasks": [by_task[k] for k in sorted(by_task)],
    }


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--config", type=Path, default=ROOT / "configs/syntax-comparison.toml")
    parser.add_argument("--env-file", type=Path, help="Optional .env.ymd file")
    parser.add_argument("--backend", choices=("auto", "local", "harbor"), default="auto")
    parser.add_argument("--formats", nargs="+", choices=FORMATS)
    parser.add_argument("--conditions", nargs="+", choices=CONDITIONS)
    parser.add_argument("--task", action="append", help="Filter to specific base task name(s), repeatable")
    parser.add_argument("--kind", action="append", choices=KINDS, help="Task kind(s) to run, repeatable. Default: reading (semantics), plus the writing kinds when the editor kernel is installed")
    parser.add_argument("--oracle", action="store_true", help="Run reference answers across selected formats")
    parser.add_argument("--check", action="store_true", help="Dry-run configuration check")
    parser.add_argument("--workers", type=int)
    parser.add_argument("--model", help="<provider>/<model-id>; run the suite once per model to compare models")
    parser.add_argument("--prefix", help="Batch name prefix (default: syntax-cmp-<model-slug>-<timestamp>)")
    parser.add_argument("--publish", action="store_true", help="Copy the finished batch into results/<model-slug>/ for the README")
    parser.add_argument("--label", help="Display name for the model in published results (default: the model ID)")
    parser.add_argument("--thinking-format", choices=THINKING_FORMATS, help="How to turn reasoning off for this model; overrides [models] in the config")
    args = parser.parse_args()

    load_env_file(args.env_file)
    cfg = tomllib.loads(args.config.read_text(encoding="utf-8"))
    formats = list(args.formats or cfg.get("formats", list(FORMATS)))
    conditions = ["oracle"] if args.oracle else list(args.conditions or cfg.get("conditions", list(CONDITIONS)))
    workers = args.workers or cfg.get("workers", 4)
    if not 1 <= workers <= 24:
        parser.error("--workers must be between 1 and 24")

    model = args.model or cfg.get("model") or os.environ.get("OPENAI_MODEL")
    judge_cfg = cfg.get("judge", {})
    pricing = None if args.oracle else resolve_pricing(cfg, model)
    model_cfg = (cfg.get("models") or {}).get(model or "", {})
    thinking_format = args.thinking_format or model_cfg.get("thinking_format")
    if thinking_format and thinking_format not in THINKING_FORMATS:
        parser.error(f"thinking_format must be one of: {', '.join(THINKING_FORMATS)}")
    label = args.label or model_cfg.get("label")
    model_args = ["--thinking-format", thinking_format] if thinking_format else []
    started_at = datetime.now(ZoneInfo("Asia/Shanghai"))
    if not args.prefix:
        tag = "oracle" if args.oracle else model_slug(str(model))
        args.prefix = f"syntax-cmp-{tag}-{started_at:%Y%m%d-%H%M%S}"
    if args.publish and (args.oracle or args.task or args.formats or args.conditions):
        parser.error("--publish needs every task of the kinds run: drop --oracle/--task/--formats/--conditions")
    skill_map = {fmt: (ROOT / rel).resolve() for fmt, rel in cfg.get("syntax_skills", {}).items()}

    # Written YMD answers are parsed by the editor kernel or, without it, through the Yuque Open API.
    # With neither the default run is the reading tasks; naming --kind or --task overrides that.
    kinds = set(args.kind) if args.kind else None
    parser_name = writing_parser()
    if kinds is None and not args.task and parser_name is None:
        kinds = {"semantics"}
        print(
            "Neither the editor kernel (lakex-doc) nor Yuque Open API credentials (YUQUE_TOKEN, YUQUE_GRADING_REPO) "
            "are available: running the 17 reading tasks only.",
            flush=True,
        )
    elif parser_name:
        print(f"Written YMD answers are parsed with: {parser_name}", flush=True)

    selected_tasks: dict[tuple[str, str], Path] = {}
    for fmt in formats:
        for (f, t_name), path in discover_tasks(fmt).items():
            if args.task and t_name not in args.task:
                continue
            if kinds is not None:
                spec = json.loads((path / "tests/spec.json").read_text(encoding="utf-8"))
                if spec.get("task_kind") not in kinds:
                    continue
            selected_tasks[(f, t_name)] = path

    if not selected_tasks:
        parser.error("No matching tasks found under tasks/")

    backend = args.backend
    if backend == "auto":
        harbor_bin = Path(sys.executable).with_name("harbor")
        backend = "harbor" if harbor_bin.is_file() else "local"

    # Pre-check first task per format/condition
    sample_fmt, sample_task = next(iter(selected_tasks))
    for cond in conditions:
        check_cmd = [
            sys.executable, str(ROOT / "scripts/run_syntax.py"),
            "--backend", backend, "--format", sample_fmt, "--task", sample_task, "--check",
        ]
        if cond == "oracle":
            check_cmd.append("--oracle")
        else:
            check_cmd.extend([str(model), *model_args])
            if judge_cfg.get("model"):
                check_cmd.extend(["--judge-provider", judge_cfg.get("provider", "deepseek"), "--judge-model", judge_cfg["model"]])
            if cond == "with_syntax":
                check_cmd.extend(["--syntax-skill", str(skill_map[sample_fmt])])
        subprocess.run(check_cmd, check=True, cwd=ROOT)

    if args.check:
        print(f"Check OK: {len(selected_tasks)} format-tasks × {len(conditions)} condition(s) ready via {backend}.", flush=True)
        return

    batch_dir = ROOT / "jobs" / f"{args.prefix}-batch"
    if batch_dir.exists():
        parser.error(f"Batch directory already exists: {batch_dir}")
    batch_dir.mkdir(parents=True)

    frozen_skills = {}
    if "with_syntax" in conditions:
        frozen_root = batch_dir / "frozen-skills"
        frozen_root.mkdir()
        for fmt in formats:
            dst = frozen_root / skill_map[fmt].name
            shutil.copytree(skill_map[fmt], dst)
            frozen_skills[fmt] = dst

    if backend == "harbor":
        with docker_environment(dict(os.environ)) as d_env:
            subprocess.run(["docker", "build", "-t", "yuque-syntax-harbor/pi-syntax:1.5.2", "agents/pi-syntax"], check=True, cwd=ROOT, env=d_env)
            subprocess.run(["docker", "build", "-t", "yuque-syntax-harbor/verifier-base:1.0.0", "format-core"], check=True, cwd=ROOT, env=d_env)

    plan = []
    for (fmt, t_name), t_dir in sorted(selected_tasks.items()):
        for cond in conditions:
            job_name = f"{args.prefix}-{fmt}-{t_name}-{cond}"
            plan.append({
                "format": fmt,
                "task": t_name,
                "condition": cond,
                "job": job_name,
                "task_dir": t_dir,
            })

    summary = {
        "prefix": args.prefix,
        "backend": backend,
        "model": None if args.oracle else model,
        "judge": None if args.oracle else {k: judge_cfg[k] for k in ("provider", "model") if k in judge_cfg},
        "pricing": pricing,
        "thinking_format": thinking_format,
        "git_commit": subprocess.run(["git", "rev-parse", "HEAD"], cwd=ROOT, capture_output=True, text=True).stdout.strip() or None,
        "started_at": started_at.isoformat(timespec="seconds"),
        "finished_at": None,
        "formats": formats,
        "conditions": conditions,
        "total_runs": len(plan),
        "completed_runs": 0,
        "task_hashes": task_hashes(selected_tasks),
        "runs": [],
    }
    write_json(batch_dir / "summary.json", summary)

    def execute_one(item: dict) -> dict:
        cmd = [
            sys.executable, str(ROOT / "scripts/run_syntax.py"),
            "--backend", backend,
            "--format", item["format"],
            "--task", item["task"],
            "--job-name", item["job"],
            "--skip-build",
        ]
        if item["condition"] == "oracle":
            cmd.append("--oracle")
        else:
            cmd.extend([str(model), *model_args])
            if judge_cfg.get("model"):
                cmd.extend(["--judge-provider", judge_cfg.get("provider", "deepseek"), "--judge-model", judge_cfg["model"]])
            if item["condition"] == "with_syntax":
                cmd.extend(["--syntax-skill", str(frozen_skills[item["format"]])])
        proc = subprocess.run(cmd, cwd=ROOT, capture_output=True, text=True)
        if proc.returncode != 0:
            # Retry once on transient network / 429 / 5xx infrastructure failure (never retries model zero scores)
            time.sleep(2.5)
            shutil.rmtree(ROOT / "jobs" / item["job"], ignore_errors=True)
            proc = subprocess.run(cmd, cwd=ROOT, capture_output=True, text=True)
        return {
            "format": item["format"],
            "task": item["task"],
            "condition": item["condition"],
            "job": item["job"],
            "returncode": proc.returncode,
            "stderr": proc.stderr[-500:] if proc.returncode != 0 else "",
        }

    completed_records = []
    with ThreadPoolExecutor(max_workers=workers) as pool:
        futures = {pool.submit(execute_one, item): item for item in plan}
        for fut in as_completed(futures):
            rec = fut.result()
            completed_records.append(rec)
            summary["completed_runs"] = len(completed_records)
            summary["runs"] = completed_records
            write_json(batch_dir / "summary.json", summary)
            print(f"[{len(completed_records)}/{len(plan)}] {rec['format']} · {rec['task']} ({rec['condition']}) -> rc={rec['returncode']}", flush=True)

    audit = [
        audit_trial(ROOT, {k: rec[k] for k in ("format", "task", "condition", "job")}, selected_tasks[(rec["format"], rec["task"])], None if args.oracle else model)
        for rec in sorted(completed_records, key=lambda x: (x["format"], x["task"], x["condition"]))
    ]
    write_json(batch_dir / "audit.json", audit)
    comparison = build_cross_format_comparison(audit, formats, conditions, pricing, None if args.oracle else model)
    write_json(batch_dir / "comparison.json", comparison)
    summary["finished_at"] = datetime.now(ZoneInfo("Asia/Shanghai")).isoformat(timespec="seconds")
    write_json(batch_dir / "summary.json", summary)
    print(f"\nBatch finished: {batch_dir.relative_to(ROOT)}/comparison.json", flush=True)

    failed = [r for r in audit if not r.get("passed")]
    if failed:
        print(f"WARNING: {len(failed)} of {len(audit)} trials failed the audit and are excluded from the means; see audit.json", file=sys.stderr, flush=True)
    if audit and len(failed) == len(audit):
        first = next((r.get("stderr") for r in completed_records if r.get("stderr")), "")
        raise SystemExit(f"Every trial failed; nothing was scored. Check the API key and endpoint. {first.strip()[-200:]}")
    if args.publish:
        # A run of some kinds (--kind) is added to the model's published results; a run of all kinds replaces them.
        target = merge_batch(batch_dir) if args.kind else publish_batch(batch_dir, label=label)
        print(f"Published: {target.relative_to(ROOT)}", flush=True)


if __name__ == "__main__":
    main()
