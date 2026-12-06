"""Health and readiness endpoints."""

from __future__ import annotations

from fastapi import APIRouter, status
from fastapi.responses import JSONResponse

router = APIRouter(tags=["health"])


@router.get("/health", status_code=status.HTTP_200_OK)
async def health_check() -> dict[str, str]:
    """Liveness probe indicating the AI microservice process is up."""
    return {"status": "ok", "service": "mouna-ai"}


@router.get("/ready")
async def readiness_check() -> JSONResponse:
    """Readiness probe.

    Returns 503 Service Unavailable until the forecast model artifact is
    configured and loaded in Sprint 3.
    """
    return JSONResponse(
        status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
        content={
            "status": "not_ready",
            "reason": "forecast_model_not_loaded",
        },
    )
