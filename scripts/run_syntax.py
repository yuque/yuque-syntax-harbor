#!/usr/bin/env python3
"""Run a single benchmark task in one format via local process isolation or Harbor containers."""

from __future__ import annotations

import argparse
from contextlib import contextmanager
from datetime import datetime
import hashlib
import json
import os
from pathlib import Path
import shutil
import subprocess
import sys
import tempfile
import tomllib
from urllib.parse import urlsplit

ROOT = Path(__file__).resolve().parents[1]
FORMATS = ("ymd", "directive-md", "json", "lake")
FORMAT_EXTENSIONS = {"ymd": "ymd", "directive-md": "md", "json": "json", "lake": "lake"}
THINKING_FORMATS = ("deepseek", "zai", "qwen", "openrouter", "omit")
PROVIDERS = {
    "openai": {
        "key_env": "OPENAI_API_KEY",
        "url_env": "OPENAI_BASE_URL",
        "default_url": "https://api.openai.com/v1",
    },
    "deepseek": {
        "key_env": "DEEPSEEK_API_KEY",
        "url_env": "DEEPSEEK_BASE_URL",
        "default_url": "https://api.deepseek.com",
    },
}


def load_env_file(env_file: Path | None) -> None:
    if not env_file:
        return
    if not env_file.is_file():
        raise SystemExit(f"Env file not found: {env_file}")
    for raw_line in env_file.read_text(encoding="utf-8").splitlines():
        line = raw_line.strip()
        if not line or line.startswith("#") or "=" not in line:
            continue
        key, value = line.split("=", 1)
        key = key.strip()
        value = value.strip().strip('"').strip("'")
        if key and key not in os.environ:
            os.environ[key] = value


def find_node_binary() -> str:
    found = shutil.which("node")
    if found:
        return found
    nvm_root = Path.home() / ".nvm/versions/node"
    if nvm_root.is_dir():
        candidates = sorted(nvm_root.glob("*/bin/node"))
        if candidates:
            return str(candidates[-1])
    raise SystemExit("Node.js (>=22.19) not found in PATH or ~/.nvm")


def discover_tasks(fmt: str | None = None) -> dict[tuple[str, str], Path]:
    tasks_root = ROOT / "tasks"
    selected_formats = (fmt,) if fmt else FORMATS
    found: dict[tuple[str, str], Path] = {}
    for f in selected_formats:
        f_dir = tasks_root / f
        if not f_dir.is_dir():
            continue
        for path in sorted(f_dir.iterdir()):
            if (path / "task.toml").is_file():
                found[(f, path.name)] = path
    return found


def build_skill_manifest(directory: Path, container_mount: bool = False) -> dict:
    root = directory.resolve()
    if not (root / "SKILL.md").is_file():
        raise ValueError(f"Skill requires SKILL.md: {root}")
    paths = [root / "SKILL.md"]
    if (root / "references").is_dir():
        paths.extend(sorted((root / "references").rglob("*.md")))
    files = []
    for p in paths:
        if not p.resolve().is_relative_to(root) or p.is_symlink():
            raise ValueError("Skill files must stay within the skill directory")
        content = p.read_bytes()
        if not content.strip():
            raise ValueError(f"Empty skill file: {p.name}")
        files.append({
            "path": p.relative_to(root).as_posix(),
            "sha256": hashlib.sha256(content).hexdigest(),
        })
    digest = hashlib.sha256(json.dumps(files, sort_keys=True).encode()).hexdigest()
    return {
        "name": root.name,
        "source": str(root),
        "path": f"/app/skills/{root.name}" if container_mount else str(root),
        "sha256": digest,
        "files": files,
    }


def resolve_model_provider(model_name: str | None) -> tuple[str, str, str, str]:
    provider, sep, model_id = (model_name or "").partition("/")
    if not sep or not model_id or provider not in PROVIDERS:
        supported = " or ".join(f"{name}/<model-id>" for name in PROVIDERS)
        raise ValueError(f"Use {supported}, for example deepseek/deepseek-chat")
    spec = PROVIDERS[provider]
    api_key = os.environ.get(spec["key_env"], "")
    if not api_key:
        raise ValueError(f"Missing {spec['key_env']}; configure it in .env.ymd")
    base_url = os.environ.get(spec["url_env"]) or spec["default_url"]
    if not base_url:
        raise ValueError(f"Missing {spec['url_env']} for provider {provider}")
    parsed = urlsplit(base_url)
    if parsed.scheme not in {"http", "https"} or not parsed.hostname or parsed.username or parsed.password or parsed.query or parsed.fragment:
        raise ValueError(f"{spec['url_env']} must be an HTTP(S) base URL without credentials or query parameters")
    return provider, spec["key_env"], api_key, base_url


def judge_env_vars(provider: str, model: str | None, resolve_values: bool = False) -> dict[str, str]:
    if not model:
        return {}
    if provider == "openai":
        if not os.environ.get("OPENAI_API_KEY"):
            raise ValueError("Missing OPENAI_API_KEY for OpenAI judge")
        base_url = os.environ.get("OPENAI_BASE_URL", "https://api.openai.com/v1")
        return {
            "DEEPSEEK_API_KEY": os.environ["OPENAI_API_KEY"] if resolve_values else "${OPENAI_API_KEY}",
            "JUDGE_BASE_URL": base_url,
            "JUDGE_MODEL": model,
        }
    if not os.environ.get("DEEPSEEK_API_KEY"):
        raise ValueError("Missing DEEPSEEK_API_KEY for DeepSeek judge")
    base_url = os.environ.get("JUDGE_BASE_URL", "https://api.deepseek.com")
    return {
        "DEEPSEEK_API_KEY": os.environ["DEEPSEEK_API_KEY"] if resolve_values else "${DEEPSEEK_API_KEY}",
        "JUDGE_BASE_URL": base_url,
        "JUDGE_MODEL": model,
    }


@contextmanager
def docker_environment(env: dict[str, str]):
    config_dir = Path(env.get("DOCKER_CONFIG", Path.home() / ".docker"))
    config_path = config_dir / "config.json"
    config = json.loads(config_path.read_text()) if config_path.exists() else {}
    store = config.get("credsStore")
    if not store or shutil.which(f"docker-credential-{store}"):
        yield env
        return
    with tempfile.TemporaryDirectory(prefix="syntax-docker-") as directory:
        target = Path(directory)
        config.pop("credsStore", None)
        (target / "config.json").write_text(json.dumps(config))
        (target / "config.json").chmod(0o600)
        for name in ("contexts", "cli-plugins"):
            if (config_dir / name).exists():
                (target / name).symlink_to((config_dir / name).resolve())
        yield dict(env, DOCKER_CONFIG=directory)


def run_local_trial(
    *,
    fmt: str,
    task_name: str,
    task_path: Path,
    job_dir: Path,
    oracle: bool,
    model: str | None,
    syntax_skill: Path | None,
    response_format_path: Path | None,
    judge_env: dict[str, str],
    thinking_format: str | None = None,
) -> dict:
    node_bin = find_node_binary()
    ext = FORMAT_EXTENSIONS[fmt]
    out_filename = f"answer.{ext}"
    trial_dir = job_dir / f"{fmt}-{task_name}__local"
    output_dir = trial_dir / "artifacts/output"
    agent_dir = trial_dir / "agent"
    verifier_dir = trial_dir / "verifier"
    for d in (output_dir, agent_dir, verifier_dir):
        d.mkdir(parents=True, exist_ok=True)

    exception_info = None
    if oracle:
        shutil.copy2(task_path / "solution" / out_filename, output_dir / out_filename)
    else:
        provider, key_env, api_key, base_url = resolve_model_provider(model)
        instruction = (task_path / "instruction.md").read_text(encoding="utf-8")
        input_cfg: dict = {
            "format": fmt,
            "outputFile": out_filename,
            "model": model,
            "provider": provider,
            "baseUrl": base_url,
            "api": "openai-completions",
            "instruction": instruction,
            "temperature": 0.0,
            "maxTokens": 131072,
            "timeoutMs": 600000,
            "condition": "without_syntax",
        }
        if thinking_format:
            input_cfg["thinkingFormat"] = thinking_format
        if response_format_path:
            input_cfg["responseFormat"] = json.loads(response_format_path.read_text(encoding="utf-8"))
        if syntax_skill:
            input_cfg["skill"] = build_skill_manifest(syntax_skill, container_mount=False)
            input_cfg["condition"] = "with_syntax"

        with tempfile.NamedTemporaryFile("w", suffix=".json", delete=False, encoding="utf-8") as tmp:
            json.dump(input_cfg, tmp, ensure_ascii=False)
            tmp_input_path = Path(tmp.name)
        try:
            agent_env = {k: v for k, v in os.environ.items() if k not in {"OPENAI_API_KEY", "DEEPSEEK_API_KEY"}}
            agent_env[key_env] = api_key
            proc = subprocess.run(
                [node_bin, str(ROOT / "agents/pi-syntax/run.mjs"), str(tmp_input_path), str(output_dir), str(agent_dir)],
                cwd=ROOT,
                env=agent_env,
                capture_output=True,
                text=True,
            )
            if proc.returncode != 0:
                exception_info = {"exception_type": "AgentExecutionError", "message": proc.stderr.strip() or proc.stdout.strip()}
        finally:
            tmp_input_path.unlink(missing_ok=True)

    reward = None
    if not exception_info:
        v_env = {k: v for k, v in os.environ.items() if k not in {"OPENAI_API_KEY", "DEEPSEEK_API_KEY"}}
        v_env.update(judge_env)
        v_proc = subprocess.run(
            [
                node_bin,
                str(ROOT / "format-core/src/verifier.cjs"),
                str(output_dir / out_filename),
                str(task_path / "tests/spec.json"),
                str(verifier_dir),
            ],
            cwd=ROOT,
            env=v_env,
            capture_output=True,
            text=True,
        )
        if v_proc.returncode == 76:
            exception_info = {"exception_type": "VerifierInfraError", "message": v_proc.stderr.strip()}
        elif v_proc.returncode != 0:
            exception_info = {"exception_type": "VerifierError", "message": v_proc.stderr.strip() or v_proc.stdout.strip()}
        else:
            reward = json.loads((verifier_dir / "reward.json").read_text(encoding="utf-8"))["reward"]

    trial_result = {
        "task": task_name,
        "format": fmt,
        "oracle": oracle,
        "reward": reward,
        "exception_info": exception_info,
    }
    (trial_dir / "result.json").write_text(json.dumps(trial_result, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    job_summary = {
        "backend": "local",
        "stats": {
            "n_trials": 1,
            "n_errored_trials": 1 if exception_info else 0,
            "mean_reward": reward,
        },
    }
    (job_dir / "result.json").write_text(json.dumps(job_summary, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    return job_summary


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("model", nargs="?", default=None)
    parser.add_argument("--env-file", type=Path, help="Optional .env.ymd file to load")
    parser.add_argument("--backend", choices=("auto", "local", "harbor"), default="auto")
    parser.add_argument("--format", choices=FORMATS, default="ymd", help="Target document format")
    parser.add_argument("--task", required=True, help="Base task name (e.g. callout-semantics, callout-syntax)")
    parser.add_argument("--oracle", action="store_true", help="Validate reference solution without calling an LLM")
    parser.add_argument("--check", action="store_true", help="Validate configuration only")
    parser.add_argument("--job-name", help="Result directory name under jobs/")
    parser.add_argument("--syntax-skill", type=Path, help="Syntax skill directory for with_syntax condition")
    parser.add_argument(
        "--thinking-format",
        choices=THINKING_FORMATS,
        help="How to tell the endpoint to turn reasoning off (default: OpenAI-style reasoning_effort=none)",
    )
    parser.add_argument("--judge-provider", choices=("openai", "deepseek"), default="deepseek")
    parser.add_argument("--judge-model", help="Explicit judge model ID for semantics tasks")
    parser.add_argument("--skip-build", action="store_true", help="Skip rebuilding shared Docker images in harbor mode")
    args = parser.parse_args()

    load_env_file(args.env_file)
    model = args.model or os.environ.get("OPENAI_MODEL")

    tasks = discover_tasks(args.format)
    key = (args.format, args.task)
    if key not in tasks:
        parser.error(f"Unknown task {args.task!r} for format {args.format!r}")
    task_path = tasks[key]
    task_cfg = tomllib.loads((task_path / "task.toml").read_text(encoding="utf-8"))
    rf_file = task_cfg.get("metadata", {}).get("response_format_file")
    response_format_path = (task_path / rf_file).resolve() if rf_file else None

    spec = json.loads((task_path / "tests/spec.json").read_text(encoding="utf-8"))
    needs_judge = any(d.get("type") == "llm" for d in spec.get("dimensions", []))
    effective_judge_model = args.judge_model or ("deepseek-chat" if needs_judge and not args.oracle else None)
    if args.oracle and needs_judge and not args.judge_model and not os.environ.get("DEEPSEEK_API_KEY"):
        effective_judge_model = None

    backend = args.backend
    if backend == "auto":
        harbor_bin = Path(sys.executable).with_name("harbor")
        backend = "harbor" if harbor_bin.is_file() else "local"

    if args.syntax_skill:
        args.syntax_skill = args.syntax_skill.resolve()
        if args.oracle:
            parser.error("--syntax-skill cannot be combined with --oracle")
        build_skill_manifest(args.syntax_skill)

    if not args.oracle:
        try:
            provider, key_env, _api_key, base_url = resolve_model_provider(model)
        except ValueError as err:
            parser.error(str(err))
        print(f"Format: {args.format} | Task: {args.task} | Backend: {backend}", flush=True)
        print(f"Model: {model} | URL: {base_url} | {key_env}: configured (hidden)", flush=True)
        print(f"Condition: {'with_syntax' if args.syntax_skill else 'without_syntax'}", flush=True)
    else:
        print(f"Format: {args.format} | Task: {args.task} | Mode: oracle | Backend: {backend}", flush=True)

    try:
        j_env_resolved = judge_env_vars(args.judge_provider, effective_judge_model, resolve_values=True)
        j_env_refs = judge_env_vars(args.judge_provider, effective_judge_model, resolve_values=False)
    except ValueError as err:
        parser.error(str(err))

    if args.check:
        return

    job_name = args.job_name or f"syntax-{args.format}-{args.task}-{datetime.now():%Y%m%d-%H%M%S-%f}"
    job_dir = ROOT / "jobs" / job_name
    if job_dir.exists():
        parser.error(f"Job directory already exists: {job_dir}")

    if backend == "local":
        summary = run_local_trial(
            fmt=args.format,
            task_name=args.task,
            task_path=task_path,
            job_dir=job_dir,
            oracle=args.oracle,
            model=model,
            syntax_skill=args.syntax_skill,
            response_format_path=response_format_path,
            judge_env=j_env_resolved,
            thinking_format=args.thinking_format,
        )
        if summary["stats"]["n_errored_trials"]:
            print(f"Trial errored; inspect {job_dir}", file=sys.stderr)
            sys.exit(1)
        print(f"Completed: reward={summary['stats']['mean_reward']} ({job_dir.relative_to(ROOT)})", flush=True)
        return

    # Harbor container backend
    os.environ.setdefault("LITELLM_LOCAL_MODEL_COST_MAP", "True")
    harbor_bin = Path(sys.executable).with_name("harbor")
    if not harbor_bin.is_file():
        parser.error(f"Harbor binary not found at {harbor_bin}; run via uv or pass --backend local")
    env = dict(os.environ, PYTHONPATH=str(ROOT) + os.pathsep + os.environ.get("PYTHONPATH", ""))
    ext = FORMAT_EXTENSIONS[args.format]
    cmd = [
        str(harbor_bin), "run", "-y",
        "-p", str(task_path), "-n", "1", "-k", "1", "--max-retries", "0",
        "-a", "oracle" if args.oracle else "harbor_agents.pi_syntax:PiSyntax",
        "--jobs-dir", str(ROOT / "jobs"),
        "--job-name", job_name,
    ]
    for k, v in j_env_refs.items():
        cmd.extend(["--ve", f"{k}={v}"])
    if not args.oracle:
        cmd.extend(["-m", str(model), "--ak", f"format={args.format}", "--ak", f"output_file=answer.{ext}"])
        if response_format_path:
            cmd.extend(["--ak", f"response_format_path={response_format_path}"])
        if args.syntax_skill:
            cmd.extend(["--ak", f"syntax_skill_path={args.syntax_skill}"])
        if args.thinking_format:
            cmd.extend(["--ak", f"thinking_format={args.thinking_format}"])

    with docker_environment(env) as d_env:
        if not args.skip_build:
            subprocess.run(["docker", "build", "-t", "yuque-syntax-harbor/pi-syntax:1.5.2", "agents/pi-syntax"], check=True, cwd=ROOT, env=d_env)
            subprocess.run(["docker", "build", "-t", "yuque-syntax-harbor/verifier-base:1.0.0", "format-core"], check=True, cwd=ROOT, env=d_env)
        subprocess.run(cmd, check=True, cwd=ROOT, env=d_env)


if __name__ == "__main__":
    main()
