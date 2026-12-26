from __future__ import annotations

import asyncio
import json
from collections import defaultdict
from datetime import datetime, timezone
from typing import Any, AsyncGenerator


class SSEManager:
    def __init__(self) -> None:
        self._history: dict[str, list[dict[str, Any]]] = defaultdict(list)
        self._queues: dict[str, list[asyncio.Queue[dict[str, Any] | None]]] = defaultdict(list)
        self._completed: set[str] = set()

    def reset(self, audit_id: str) -> None:
        self._history[audit_id] = []
        self._completed.discard(audit_id)

    async def publish(
        self,
        audit_id: str,
        node: str,
        event_type: str,
        summary: str,
        iteration: int = 1,
        latency_ms: int | None = None,
        payload: dict[str, Any] | None = None,
    ) -> dict[str, Any]:
        event = {
            "timestamp": datetime.now(timezone.utc).isoformat(),
            "audit_id": audit_id,
            "node": node,
            "event_type": event_type,
            "iteration": iteration,
            "latency_ms": latency_ms,
            "summary": summary,
            "payload": payload or {},
        }
        self._history[audit_id].append(event)
        for q in list(self._queues.get(audit_id, [])):
            await q.put(event)
        return event

    async def mark_complete(self, audit_id: str, final_payload: dict[str, Any] | None = None) -> None:
        await self.publish(
            audit_id=audit_id,
            node="human_in_the_loop_gate",
            event_type="AUDIT_COMPLETE",
            summary="Audit complete and paused at Human-in-the-Loop approval gate.",
            payload=final_payload or {},
        )
        self._completed.add(audit_id)
        for q in list(self._queues.get(audit_id, [])):
            await q.put(None)

    async def subscribe(self, audit_id: str) -> AsyncGenerator[str, None]:
        queue: asyncio.Queue[dict[str, Any] | None] = asyncio.Queue()
        for ev in list(self._history.get(audit_id, [])):
            yield f"event: {ev['event_type']}\ndata: {json.dumps(ev, default=str)}\n\n"

        if audit_id in self._completed:
            return

        self._queues[audit_id].append(queue)
        try:
            while True:
                try:
                    ev = await asyncio.wait_for(queue.get(), timeout=20.0)
                except asyncio.TimeoutError:
                    yield ": keep-alive\n\n"
                    continue
                if ev is None:
                    break
                yield f"event: {ev['event_type']}\ndata: {json.dumps(ev, default=str)}\n\n"
        finally:
            if queue in self._queues.get(audit_id, []):
                self._queues[audit_id].remove(queue)


sse_manager = SSEManager()
