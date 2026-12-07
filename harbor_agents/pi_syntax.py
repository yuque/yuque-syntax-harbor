"""Run one tool-free Pi Agent Core generation inside the task container for multi-format syntax benchmarks."""

from __future__ import annotations

import hashlib
import json
import os
from pathlib import Path
import shlex
from typing import override
from urllib.parse import urlsplit

from pydantic import Field

from harbor.agents.installed.base import BaseInstalledAgent
from harbor.agents.model_connection import ModelConnectionSpec
from harbor.agents.options import InstalledAgentOptions
from harbor.environments.base import BaseEnvironment
from harbor.models.agent.context import AgentContext

FORMAT_EXTENSIONS = {
    "ymd": "ymd",
    "directive-md": "md",
    "json": "json",
    "lake": "lake",
}


def skill_manifest(directory: str | Path) -> dict:
    """Freeze the Markdown files loaded from an explicitly mounted syntax skill."""
    root = Path(directory).resolve()
    if not (root / "SKILL.md").is_file():
        raise ValueError(f"Skill requires SKILL.md: {root}")
    paths = [root / "SKILL.md", *sorted((root / "references").rglob("*.md"))] if (root / "references").is_dir() else [root / "SKILL.md"]
    files = []
    for path in paths:
        if not path.resolve().is_relative_to(root) or path.is_symlink():
            raise ValueError("Skill files must stay within the skill directory")
        content = path.read_bytes()
        if not content.strip():
            raise ValueError(f"Empty skill file: {path.name}")
        files.append({
            "path": path.relative_to(root).as_posix(),
            "sha256": hashlib.sha256(content).hexdigest(),
        })
    digest = hashlib.sha256(json.dumps(files, sort_keys=True).encode()).hexdigest()
    return {
        "name": root.name,
        "source": str(root),
        "path": f"/app/skills/{root.name}",
        "sha256": digest,
        "files": files,
    }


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


class PiSyntaxOptions(InstalledAgentOptions):
    format: str = Field(default="ymd")
    output_file: str | None = None
    temperature: float = Field(default=0.0, ge=0, le=2)
    max_tokens: int = Field(default=131072, gt=0)
    request_timeout_sec: float = Field(default=600.0, gt=0)
    syntax_skill_path: str | None = None
    response_format_path: str | None = None
    thinking_format: str | None = None


class PiSyntax(BaseInstalledAgent):
    options_model = PiSyntaxOptions
    MODEL_CONNECTION = ModelConnectionSpec(
        api_key_envs=("OPENAI_API_KEY", "DEEPSEEK_API_KEY"),
        base_url_envs=("OPENAI_BASE_URL", "DEEPSEEK_BASE_URL"),
    )

    @staticmethod
    @override
    def name() -> str:
        return "pi-syntax"

    def _provider(self) -> tuple[str, str, str, str]:
        provider, separator, _model_id = (self.model_name or "").partition("/")
        if not separator or not _model_id or provider not in PROVIDERS:
            supported = " or ".join(f"{name}/<model-id>" for name in PROVIDERS)
            raise ValueError(f"Use {supported}, for example -m deepseek/deepseek-chat")
        spec = PROVIDERS[provider]
        api_key = os.environ.get(spec["key_env"])
        if not api_key:
            raise ValueError(f"Missing {spec['key_env']}; configure it locally, not in task.toml")
        base_url = os.environ.get(spec["url_env"]) or spec["default_url"]
        if not base_url:
            raise ValueError(f"Missing {spec['url_env']}; use the endpoint from your {provider} configuration")
        url = urlsplit(base_url)
        if url.scheme not in {"http", "https"} or not url.hostname or url.username or url.password or url.query or url.fragment:
            raise ValueError(f"{spec['url_env']} must be an HTTP(S) base URL without credentials or query parameters")
        return provider, spec["key_env"], api_key, base_url

    def input_config(self, instruction: str) -> dict:
        provider, _key_env, _api_key, base_url = self._provider()
        if self.mcp_servers or self.skills_dir or self._prompt_template_path:
            raise ValueError("PiSyntax accepts only explicit syntax_skill_path, without MCP or prompt templates")
        fmt = self.options.format
        if fmt not in FORMAT_EXTENSIONS:
            raise ValueError(f"Unsupported format {fmt!r}; expected one of {sorted(FORMAT_EXTENSIONS)}")
        output_file = self.options.output_file or f"answer.{FORMAT_EXTENSIONS[fmt]}"
        config = {
            "format": fmt,
            "outputFile": output_file,
            "model": self.model_name,
            "provider": provider,
            "baseUrl": base_url,
            "api": "openai-completions",
            "instruction": instruction,
            "temperature": self.options.temperature,
            "maxTokens": self.options.max_tokens,
            "timeoutMs": int(self.options.request_timeout_sec * 1000),
            "condition": "without_syntax",
        }
        if self.options.thinking_format:
            config["thinkingFormat"] = self.options.thinking_format
        if self.options.response_format_path:
            response_format = json.loads(Path(self.options.response_format_path).read_text())
            if not isinstance(response_format, dict) or response_format.get("type") not in {"json_object", "json_schema"}:
                raise ValueError("response_format_path must define json_object or json_schema")
            config["responseFormat"] = response_format
        if self.options.syntax_skill_path:
            config["skill"] = skill_manifest(self.options.syntax_skill_path)
            config["condition"] = "with_syntax"
        return config

    @override
    async def install(self, environment: BaseEnvironment) -> None:
        self.input_config("")
        result = await self.exec_as_agent(environment, command=self.get_version_command())
        if result.stdout.strip() != "1.5.2":
            raise RuntimeError("Rebuild the Pi Syntax image: expected pi-agent-core 1.5.2")

    @override
    def get_version_command(self) -> str:
        return "node /opt/pi-syntax/run.mjs --version"

    @override
    async def run(self, instruction: str, environment: BaseEnvironment, context: AgentContext) -> None:
        _provider, key_env, api_key, _base_url = self._provider()
        config = self.input_config(instruction)
        if "skill" in config:
            await environment.upload_dir(
                source_dir=Path(config["skill"]["source"]),
                target_dir=config["skill"]["path"],
            )
        await self._upload_config_text(
            environment,
            content=json.dumps(config, ensure_ascii=False),
            remote_path="/app/input.json",
            filename="input.json",
        )
        await self.exec_as_agent(
            environment,
            command=(
                "node /opt/pi-syntax/run.mjs /app/input.json /app/output "
                + shlex.quote(str(self.environment_logs_dir))
            ),
            env={key_env: api_key},
        )

    @override
    def populate_context_post_run(self, context: AgentContext) -> None:
        metrics_path = self.logs_dir / "metrics.json"
        if not metrics_path.exists():
            return
        metrics = json.loads(metrics_path.read_text())
        usage = metrics["usage"]
        context.n_input_tokens = usage["input"] + usage["cacheRead"] + usage["cacheWrite"]
        context.n_cache_tokens = usage["cacheRead"]
        context.n_output_tokens = usage["output"]
        context.cost_usd = None
        context.metadata = {key: value for key, value in metrics.items() if key != "usage"}
