#!/usr/bin/env python3
"""Read-only local workbench server for yuque-syntax-harbor multi-format comparisons."""

from __future__ import annotations

import argparse
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
import json
from pathlib import Path
from urllib.parse import parse_qs, urlparse

ROOT = Path(__file__).resolve().parents[1]


def list_batches() -> list[dict]:
    jobs_dir = ROOT / "jobs"
    if not jobs_dir.is_dir():
        return []
    entries = []
    for path in jobs_dir.glob("*-batch"):
        cmp_file = path / "comparison.json"
        sum_file = path / "summary.json"
        if cmp_file.is_file():
            meta = json.loads(sum_file.read_text(encoding="utf-8")) if sum_file.is_file() else {}
            sort_key = (1 if meta.get("model") else 0, cmp_file.stat().st_mtime, path.name)
            entries.append((sort_key, {
                "id": path.name,
                "model": meta.get("model"),
                "backend": meta.get("backend"),
                "formats": meta.get("formats", []),
                "conditions": meta.get("conditions", []),
                "completed_runs": meta.get("completed_runs", 0),
                "total_runs": meta.get("total_runs", 0),
            }))
    entries.sort(key=lambda item: item[0], reverse=True)
    return [item[1] for item in entries]


def read_task_samples(base_task: str) -> dict:
    samples = {}
    for fmt_dir in sorted((ROOT / "tasks").iterdir()):
        if not fmt_dir.is_dir():
            continue
        t_dir = fmt_dir / base_task
        if not t_dir.is_dir():
            continue
        spec = json.loads((t_dir / "tests/spec.json").read_text(encoding="utf-8"))
        sol_files = list((t_dir / "solution").glob("answer.*"))
        samples[fmt_dir.name] = {
            "instruction": (t_dir / "instruction.md").read_text(encoding="utf-8"),
            "solution": sol_files[0].read_text(encoding="utf-8") if sol_files else "",
            "oracle_ceiling": spec.get("oracle_ceiling", 1.0),
            "task_kind": spec.get("task_kind"),
        }
    return samples


def read_batch_task_trials(batch_id: str, task_name: str, condition: str) -> dict:
    jobs_root = (ROOT / "jobs").resolve()
    cmp_path = (jobs_root / batch_id / "comparison.json").resolve()
    if not cmp_path.is_relative_to(jobs_root) or not cmp_path.is_file():
        return {}
    cmp_data = json.loads(cmp_path.read_text(encoding="utf-8"))
    row = next((t for t in cmp_data.get("tasks", []) if t.get("task") == task_name), None)
    if not row:
        return {}
    out = {}
    for fmt, conds in row.get("results", {}).items():
        info = conds.get(condition) or conds.get("oracle")
        if not info or not info.get("trial"):
            continue
        trial_dir = (ROOT / info["trial"]).resolve()
        if not trial_dir.is_relative_to(jobs_root) or not trial_dir.is_dir():
            continue
        ans_files = list((trial_dir / "artifacts/output").glob("answer.*"))
        details_path = trial_dir / "verifier/details.json"
        details = json.loads(details_path.read_text(encoding="utf-8")) if details_path.is_file() else {}
        out[fmt] = {
            "score": info.get("score"),
            "oracle_ceiling": info.get("oracle_ceiling"),
            "parse_passed": info.get("parse_passed"),
            "input_tokens": info.get("input_tokens"),
            "cached_input_tokens": info.get("cached_input_tokens"),
            "output_tokens": info.get("output_tokens"),
            "ttft_ms": info.get("ttft_ms"),
            "ttfr_ms": info.get("ttfr_ms"),
            "render_lag_ms": info.get("render_lag_ms"),
            "decode_ms": info.get("decode_ms"),
            "tpot_ms": info.get("tpot_ms"),
            "elapsed_ms": info.get("elapsed_ms"),
            "answer": ans_files[0].read_text(encoding="utf-8") if ans_files else "",
            "checks": details.get("checks", []),
            "parse_error": details.get("parse_error"),
        }
    return out


class WorkbenchHandler(BaseHTTPRequestHandler):
    def _send_json(self, payload: object, status: int = 200) -> None:
        body = json.dumps(payload, ensure_ascii=False).encode("utf-8")
        self.send_response(status)
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Content-Length", str(len(body)))
        self.end_headers()
        self.wfile.write(body)

    def do_GET(self) -> None:
        parsed = urlparse(self.path)
        if parsed.path in ("/", "/index.html"):
            html = (ROOT / "scripts/syntax_viewer.html").read_bytes()
            self.send_response(200)
            self.send_header("Content-Type", "text/html; charset=utf-8")
            self.send_header("Content-Length", str(len(html)))
            self.end_headers()
            self.wfile.write(html)
            return
        if parsed.path == "/api/manifest":
            manifest = json.loads((ROOT / "tasks/manifest.json").read_text(encoding="utf-8"))
            self._send_json({"manifest": manifest, "batches": list_batches()})
            return
        if parsed.path == "/api/batch":
            qs = parse_qs(parsed.query)
            batch_id = (qs.get("id") or [""])[0]
            target = (ROOT / "jobs" / batch_id / "comparison.json").resolve()
            if not target.is_relative_to((ROOT / "jobs").resolve()) or not target.is_file():
                self._send_json({"error": "Batch not found"}, status=404)
                return
            self._send_json(json.loads(target.read_text(encoding="utf-8")))
            return
        if parsed.path == "/api/task":
            qs = parse_qs(parsed.query)
            task_name = (qs.get("name") or [""])[0]
            batch_id = (qs.get("batch") or [""])[0]
            cond = (qs.get("cond") or ["with_syntax"])[0]
            if "/" in task_name or ".." in task_name:
                self._send_json({"error": "Invalid task name"}, status=400)
                return
            samples = read_task_samples(task_name)
            trials = read_batch_task_trials(batch_id, task_name, cond) if batch_id and batch_id != "__oracle__" else {}
            for fmt, s in samples.items():
                if fmt in trials:
                    s["trial"] = trials[fmt]
            self._send_json(samples)
            return
        self._send_json({"error": "Not found"}, status=404)

    def log_message(self, format: str, *args) -> None:
        return


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--host", default="127.0.0.1")
    parser.add_argument("--port", type=int, default=8091)
    args = parser.parse_args()
    server = ThreadingHTTPServer((args.host, args.port), WorkbenchHandler)
    print(f"yuque-syntax-harbor workbench listening on http://{args.host}:{args.port}", flush=True)
    server.serve_forever()


if __name__ == "__main__":
    main()
