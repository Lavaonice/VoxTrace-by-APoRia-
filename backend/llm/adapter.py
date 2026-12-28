from __future__ import annotations

import json
import logging
import re
import time
from dataclasses import dataclass
from typing import Any

import httpx

from backend.config import Settings

logger = logging.getLogger("voxtrace.llm")
_JSON_BLOCK_RE = re.compile(r"```(?:json)?\s*(\{.*\})\s*```", re.DOTALL)


class LLMError(RuntimeError):
    pass


@dataclass
class LLMResponse:
    content: str
    model_id: str
    provider: str
    used_fallback: bool = False
    usage: dict[str, Any] | None = None
    latency_ms: float = 0.0
    error: str | None = None


def extract_json_object(text: str) -> dict[str, Any]:
    """Parse strict JSON object (or fenced JSON block) returned by a model."""
    stripped = (text or "").strip()
    if not stripped:
        raise LLMError("Model returned empty content.")
    try:
        parsed = json.loads(stripped)
        if isinstance(parsed, dict):
            return parsed
    except json.JSONDecodeError:
        pass
    match = _JSON_BLOCK_RE.search(stripped)
    if match:
        parsed = json.loads(match.group(1))
        if isinstance(parsed, dict):
            return parsed
    start = stripped.find("{")
    end = stripped.rfind("}")
    if start != -1 and end > start:
        parsed = json.loads(stripped[start : end + 1])
        if isinstance(parsed, dict):
            return parsed
    raise LLMError("Model did not return a valid JSON object.")


class MultiProviderLLMClient:
    """
    Provider-independent LLM client supporting:
    - Direct OpenAI API (`provider="openai"`)
    - OpenRouter API (`provider="openrouter"`)
    - Explicit deterministic fallback (`provider="fallback"`)

    Tracks actual model_id, provider, latency_ms, and token usage per call.
    Handles timeouts, bounded retries on 429/5xx, and safe fallback without
    ever leaking API keys.
    """

    def __init__(self, settings: Settings) -> None:
        self.settings = settings

    def is_provider_configured(self, provider: str) -> bool:
        p = (provider or "").lower()
        if p == "openai":
            return bool(self.settings.openai_api_key)
        if p == "openrouter":
            return bool(self.settings.openrouter_api_key)
        return False

    @property
    def configured(self) -> bool:
        return bool(self.settings.openai_api_key or self.settings.openrouter_api_key)

    def complete_json(
        self,
        *,
        provider: str,
        model_id: str,
        system_prompt: str,
        user_payload: dict[str, Any],
        max_tokens: int = 800,
        temperature: float = 0.2,
        disable_reasoning: bool = False,
    ) -> LLMResponse:
        p = (provider or "openrouter").strip().lower()
        if p == "fallback" or model_id == "deterministic/fallback":
            return LLMResponse(
                content="",
                model_id=model_id,
                provider="deterministic_fallback",
                used_fallback=True,
                error="Fallback mode explicitly selected.",
            )

        if p == "openai":
            api_key = self.settings.openai_api_key
            url = f"{self.settings.openai_base_url}/chat/completions"
            headers = {
                "Authorization": f"Bearer {api_key}",
                "Content-Type": "application/json",
            }
            if not api_key:
                return LLMResponse(
                    content="",
                    model_id=model_id,
                    provider="openai",
                    used_fallback=True,
                    error="OPENAI_API_KEY is not configured.",
                )
        elif p == "openrouter":
            api_key = self.settings.openrouter_api_key
            url = f"{self.settings.openrouter_base_url}/chat/completions"
            headers = {
                "Authorization": f"Bearer {api_key}",
                "Content-Type": "application/json",
                "X-Title": "VoxTrace by APoRia",
            }
            if not api_key:
                return LLMResponse(
                    content="",
                    model_id=model_id,
                    provider="openrouter",
                    used_fallback=True,
                    error="OPENROUTER_API_KEY is not configured.",
                )
        else:
            return LLMResponse(
                content="",
                model_id=model_id,
                provider=p,
                used_fallback=True,
                error=f"Unsupported provider: {p!r}",
            )

        messages = [
            {"role": "system", "content": system_prompt},
            {"role": "user", "content": json.dumps(user_payload, ensure_ascii=False)},
        ]

        body: dict[str, Any] = {
            "model": model_id,
            "messages": messages,
            "response_format": {"type": "json_object"},
        }
        # OpenAI GPT-5.x models expect max_completion_tokens and reject custom temperature on some snapshots.
        if p == "openai" and model_id.startswith("gpt-5"):
            body["max_completion_tokens"] = max_tokens
        else:
            body["max_tokens"] = max_tokens
            body["temperature"] = temperature
        if p == "openrouter" and disable_reasoning:
            body["reasoning"] = {"enabled": False}

        retries = max(0, self.settings.llm_max_retries)
        last_error: str | None = None
        started = time.perf_counter()

        for attempt in range(retries + 1):
            try:
                with httpx.Client(timeout=self.settings.llm_timeout_seconds) as client:
                    resp = client.post(url, headers=headers, json=body)

                if resp.status_code in (429, 500, 502, 503, 504) and attempt < retries:
                    last_error = f"{p} HTTP {resp.status_code}"
                    time.sleep(0.8 * (attempt + 1))
                    continue

                if resp.status_code == 400 and attempt < retries:
                    # Some OpenRouter endpoints reject response_format or reasoning options.
                    if "reasoning" in body:
                        body.pop("reasoning", None)
                        last_error = f"{p} HTTP 400 (retrying without reasoning option)"
                        continue
                    if "response_format" in body:
                        body.pop("response_format", None)
                        last_error = f"{p} HTTP 400 (retrying without response_format)"
                        continue

                latency_ms = round((time.perf_counter() - started) * 1000, 1)
                if resp.status_code >= 400:
                    err_detail = ""
                    try:
                        err_json = resp.json()
                        err_detail = str(err_json.get("error", {}).get("message", ""))[:180]
                    except Exception:
                        pass
                    return LLMResponse(
                        content="",
                        model_id=model_id,
                        provider=p,
                        used_fallback=True,
                        latency_ms=latency_ms,
                        error=f"{p} HTTP {resp.status_code}: {err_detail}".strip(": "),
                    )

                data = resp.json()
                actual_model = data.get("model") or model_id
                content = (
                    data.get("choices", [{}])[0]
                    .get("message", {})
                    .get("content")
                    or ""
                )
                usage = data.get("usage")
                logger.info(
                    "llm_call provider=%s model=%s latency_ms=%.1f tokens=%s",
                    p,
                    actual_model,
                    latency_ms,
                    (usage or {}).get("total_tokens"),
                )
                return LLMResponse(
                    content=content,
                    model_id=actual_model,
                    provider=p,
                    used_fallback=False,
                    usage=usage,
                    latency_ms=latency_ms,
                )
            except Exception as exc:
                last_error = f"{p} call failed: {type(exc).__name__}"
                if attempt < retries:
                    time.sleep(0.6 * (attempt + 1))
                    continue

        latency_ms = round((time.perf_counter() - started) * 1000, 1)
        return LLMResponse(
            content="",
            model_id=model_id,
            provider=p,
            used_fallback=True,
            latency_ms=latency_ms,
            error=last_error or "Unknown LLM error.",
        )


# Backwards-compatible alias for earlier imports
OpenRouterAdapter = MultiProviderLLMClient
