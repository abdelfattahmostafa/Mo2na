"""Correlation ID ASGI middleware.

Reads X-Correlation-ID from incoming request headers or generates a UUID4 if
missing, attaches it to request.state.correlation_id and the logging context,
and echoes it in the response X-Correlation-ID header.
"""

from __future__ import annotations

import uuid

from starlette.datastructures import Headers, MutableHeaders
from starlette.types import ASGIApp, Message, Receive, Scope, Send

from app.core.logging import correlation_id_ctx

CORRELATION_ID_HEADER = "X-Correlation-ID"


class CorrelationIDMiddleware:
    """Pure ASGI middleware that propagates X-Correlation-ID across requests."""

    def __init__(self, app: ASGIApp) -> None:
        self.app = app

    async def __call__(self, scope: Scope, receive: Receive, send: Send) -> None:
        if scope["type"] != "http":
            await self.app(scope, receive, send)
            return

        headers = Headers(scope=scope)
        incoming_id = headers.get(CORRELATION_ID_HEADER, "").strip()
        correlation_id = incoming_id if incoming_id else str(uuid.uuid4())

        # Starlette's Request.state reads directly from scope["state"].
        state = scope.setdefault("state", {})
        state["correlation_id"] = correlation_id

        token = correlation_id_ctx.set(correlation_id)

        async def send_with_correlation_id(message: Message) -> None:
            if message["type"] == "http.response.start":
                response_headers = MutableHeaders(scope=message)
                response_headers[CORRELATION_ID_HEADER] = correlation_id
            await send(message)

        try:
            await self.app(scope, receive, send_with_correlation_id)
        finally:
            correlation_id_ctx.reset(token)
