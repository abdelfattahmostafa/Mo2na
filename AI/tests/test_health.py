"""Tests for health/readiness probes, correlation IDs, logging, and error handling."""

from __future__ import annotations

import json
import logging
import uuid

from fastapi.testclient import TestClient

from app.core.logging import JsonFormatter, correlation_id_ctx
from app.main import app, create_app

client = TestClient(app)


def test_health_returns_200_and_generates_correlation_id() -> None:
    response = client.get("/health")

    assert response.status_code == 200
    assert response.json() == {"status": "ok", "service": "mouna-ai"}
    correlation_id = response.headers.get("X-Correlation-ID")
    assert correlation_id is not None
    parsed = uuid.UUID(correlation_id)
    assert parsed.version == 4


def test_custom_correlation_id_is_echoed_back() -> None:
    custom_id = "req-mouna-12345"
    response = client.get("/health", headers={"X-Correlation-ID": custom_id})

    assert response.status_code == 200
    assert response.headers.get("X-Correlation-ID") == custom_id


def test_ready_returns_503_until_model_loaded() -> None:
    response = client.get("/ready")

    assert response.status_code == 503
    assert response.json() == {
        "status": "not_ready",
        "reason": "forecast_model_not_loaded",
    }
    assert response.headers.get("X-Correlation-ID")


def test_invalid_route_returns_unified_error_envelope() -> None:
    custom_id = "corr-404-test"
    response = client.get("/non-existent-route", headers={"X-Correlation-ID": custom_id})

    assert response.status_code == 404
    assert response.headers.get("X-Correlation-ID") == custom_id
    body = response.json()
    assert body == {
        "error_code": "NOT_FOUND",
        "message": "Not Found",
        "correlation_id": custom_id,
        "details": None,
    }


def test_validation_error_returns_unified_error_envelope() -> None:
    test_app = create_app()

    @test_app.get("/_test/items/{item_id}")
    async def get_item(item_id: int) -> dict[str, int]:
        return {"item_id": item_id}

    test_client = TestClient(test_app)
    custom_id = "corr-422-test"
    response = test_client.get(
        "/_test/items/not-an-int",
        headers={"X-Correlation-ID": custom_id},
    )

    assert response.status_code == 422
    assert response.headers.get("X-Correlation-ID") == custom_id
    body = response.json()
    assert body["error_code"] == "VALIDATION_ERROR"
    assert body["message"] == "Request validation failed"
    assert body["correlation_id"] == custom_id
    assert isinstance(body["details"], list)
    assert len(body["details"]) > 0


def test_unhandled_exception_returns_unified_error_envelope() -> None:
    test_app = create_app()

    @test_app.get("/_test/boom")
    async def trigger_boom() -> None:
        raise RuntimeError("boom")

    test_client = TestClient(test_app, raise_server_exceptions=False)
    custom_id = "corr-500-test"
    response = test_client.get("/_test/boom", headers={"X-Correlation-ID": custom_id})

    assert response.status_code == 500
    assert response.headers.get("X-Correlation-ID") == custom_id
    assert response.json() == {
        "error_code": "INTERNAL_SERVER_ERROR",
        "message": "An unexpected error occurred",
        "correlation_id": custom_id,
        "details": None,
    }


def test_json_formatter_outputs_required_fields() -> None:
    formatter = JsonFormatter()
    token = correlation_id_ctx.set("corr-log-test")
    try:
        record = logging.LogRecord(
            name="test.logger",
            level=logging.INFO,
            pathname=__file__,
            lineno=1,
            msg="Health check processed",
            args=(),
            exc_info=None,
        )
        formatted = formatter.format(record)
    finally:
        correlation_id_ctx.reset(token)

    parsed = json.loads(formatted)
    assert "timestamp" in parsed
    assert parsed["level"] == "INFO"
    assert parsed["message"] == "Health check processed"
    assert parsed["correlation_id"] == "corr-log-test"
