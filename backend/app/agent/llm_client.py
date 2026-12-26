from __future__ import annotations

import base64
import json
import re
from typing import Any

from app.config import settings


def wrap_untrusted_document(content: str, label: str = "document") -> str:
    cleaned = content.replace("</untrusted_document>", "&lt;/untrusted_document&gt;")
    return (
        f'<untrusted_document source="{label}">\n'
        f"{cleaned}\n"
        f"</untrusted_document>"
    )


class GeminiClient:
    def __init__(self) -> None:
        self._client = None
        if settings.has_gemini_key:
            try:
                from google import genai  # type: ignore

                self._client = genai.Client(api_key=settings.gemini_api_key)
            except Exception:
                self._client = None

    @property
    def is_live(self) -> bool:
        return self._client is not None

    async def generate_json(
        self,
        system_prompt: str,
        user_prompt: str,
        media_parts: list[tuple[bytes, str]] | None = None,
    ) -> dict[str, Any] | None:
        if not self._client:
            return None

        import asyncio

        def _call() -> dict[str, Any] | None:
            from google.genai import types  # type: ignore

            contents: list[Any] = [user_prompt]
            if media_parts:
                for raw_bytes, mime in media_parts:
                    contents.append(types.Part.from_bytes(data=raw_bytes, mime_type=mime))

            resp = self._client.models.generate_content(
                model=settings.gemini_model,
                contents=contents,
                config=types.GenerateContentConfig(
                    system_instruction=system_prompt,
                    response_mime_type="application/json",
                    temperature=0.1,
                ),
            )
            text = (resp.text or "").strip()
            if text.startswith("```"):
                text = re.sub(r"^```(?:json)?\s*|\s*```$", "", text, flags=re.DOTALL)
            return json.loads(text)

        try:
            return await asyncio.wait_for(asyncio.to_thread(_call), timeout=15.0)
        except Exception:
            return None

    async def generate_text(
        self,
        system_prompt: str,
        user_prompt: str,
        media_parts: list[tuple[bytes, str]] | None = None,
    ) -> str | None:
        if not self._client:
            return None

        import asyncio

        def _call() -> str | None:
            from google.genai import types  # type: ignore

            contents: list[Any] = [user_prompt]
            if media_parts:
                for raw_bytes, mime in media_parts:
                    contents.append(types.Part.from_bytes(data=raw_bytes, mime_type=mime))

            resp = self._client.models.generate_content(
                model=settings.gemini_model,
                contents=contents,
                config=types.GenerateContentConfig(
                    system_instruction=system_prompt,
                    temperature=0.25,
                ),
            )
            return (resp.text or "").strip()

        try:
            return await asyncio.wait_for(asyncio.to_thread(_call), timeout=15.0)
        except Exception:
            return None


def decode_base64_media(b64_str: str) -> bytes | None:
    if not b64_str:
        return None
    if "," in b64_str and b64_str.startswith("data:"):
        b64_str = b64_str.split(",", 1)[1]
    try:
        return base64.b64decode(b64_str)
    except Exception:
        return None


gemini_client = GeminiClient()
