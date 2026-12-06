"""Unified error envelope and FastAPI exception handlers."""

from __future__ import annotations

import logging
import uuid
from typing import Any

from fastapi import FastAPI, Request, status
from fastapi.exceptions import RequestValidationError
from fastapi.responses import JSONResponse
from starlette.exceptions import HTTPException as StarletteHTTPException

from app.core.logging import correlation_id_ctx

logger = logging.getLogger(__name__)

_HTTP_ERROR_CODES: dict[int, str] = {
    status.HTTP_400_BAD_REQUEST: "BAD_REQUEST",
    status.HTTP_401_UNAUTHORIZED: "UNAUTHORIZED",
    status.HTTP_403_FORBIDDEN: "FORBIDDEN",
    status.HTTP_404_NOT_FOUND: "NOT_FOUND",
    status.HTTP_405_METHOD_NOT_ALLOWED: "METHOD_NOT_ALLOWED",
    status.HTTP_409_CONFLICT: "CONFLICT",
    status.HTTP_422_UNPROCESSABLE_CONTENT: "VALIDATION_ERROR",
    status.HTTP_429_TOO_MANY_REQUESTS: "TOO_MANY_REQUESTS",
    status.HTTP_500_INTERNAL_SERVER_ERROR: "INTERNAL_SERVER_ERROR",
    status.HTTP_503_SERVICE_UNAVAILABLE: "SERVICE_UNAVAILABLE",
}


def _get_correlation_id(request: Request) -> str:
    """Resolve the correlation ID from request state, contextvar, headers, or fallback UUID4."""
    cid = getattr(request.state, "correlation_id", None)
    if cid:
        return str(cid)
    ctx_cid = correlation_id_ctx.get()
    if ctx_cid:
        return ctx_cid
    header_cid = request.headers.get("X-Correlation-ID", "").strip()
    if header_cid:
        return header_cid
    return str(uuid.uuid4())


def _build_error_response(
    *,
    status_code: int,
    error_code: str,
    message: str,
    correlation_id: str,
    details: Any = None,
    headers: dict[str, str] | None = None,
) -> JSONResponse:
    response_headers = dict(headers) if headers else {}
    response_headers["X-Correlation-ID"] = correlation_id
    return JSONResponse(
        status_code=status_code,
        content={
            "error_code": error_code,
            "message": message,
            "correlation_id": correlation_id,
            "details": details,
        },
        headers=response_headers,
    )


async def validation_exception_handler(
    request: Request,
    exc: RequestValidationError,
) -> JSONResponse:
    """Handle FastAPI/Pydantic request validation errors (HTTP 422)."""
    correlation_id = _get_correlation_id(request)
    logger.warning(
        "Request validation error on %s %s",
        request.method,
        request.url.path,
        extra={"correlation_id": correlation_id},
    )
    return _build_error_response(
        status_code=status.HTTP_422_UNPROCESSABLE_CONTENT,
        error_code="VALIDATION_ERROR",
        message="Request validation failed",
        correlation_id=correlation_id,
        details=exc.errors(),
    )


async def http_exception_handler(
    request: Request,
    exc: StarletteHTTPException,
) -> JSONResponse:
    """Handle Starlette and FastAPI HTTP exceptions."""
    correlation_id = _get_correlation_id(request)
    error_code = _HTTP_ERROR_CODES.get(exc.status_code, f"HTTP_{exc.status_code}")
    if isinstance(exc.detail, str):
        message = exc.detail
        details: Any = None
    else:
        message = "HTTP error"
        details = exc.detail

    return _build_error_response(
        status_code=exc.status_code,
        error_code=error_code,
        message=message,
        correlation_id=correlation_id,
        details=details,
        headers=dict(exc.headers) if exc.headers else None,
    )


async def unhandled_exception_handler(
    request: Request,
    exc: Exception,
) -> JSONResponse:
    """Handle unexpected exceptions without leaking internal details (HTTP 500)."""
    correlation_id = _get_correlation_id(request)
    logger.exception(
        "Unhandled exception on %s %s",
        request.method,
        request.url.path,
        exc_info=exc,
        extra={"correlation_id": correlation_id},
    )
    return _build_error_response(
        status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
        error_code="INTERNAL_SERVER_ERROR",
        message="An unexpected error occurred",
        correlation_id=correlation_id,
        details=None,
    )


def register_exception_handlers(app: FastAPI) -> None:
    """Register unified exception handlers on the FastAPI application."""
    app.add_exception_handler(RequestValidationError, validation_exception_handler)  # type: ignore[arg-type]
    app.add_exception_handler(StarletteHTTPException, http_exception_handler)  # type: ignore[arg-type]
    app.add_exception_handler(Exception, unhandled_exception_handler)
