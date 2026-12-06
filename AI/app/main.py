"""FastAPI application entrypoint for the Mou'na AI microservice."""

from __future__ import annotations

from fastapi import FastAPI

from app.api.routes_health import router as health_router
from app.core.config import get_settings
from app.core.errors import register_exception_handlers
from app.core.logging import configure_logging
from app.middleware.correlation import CorrelationIDMiddleware


def create_app() -> FastAPI:
    """Build and configure the FastAPI application instance."""
    settings = get_settings()
    configure_logging(settings.LOG_LEVEL)

    application = FastAPI(title=settings.APP_NAME)
    application.add_middleware(CorrelationIDMiddleware)
    register_exception_handlers(application)
    application.include_router(health_router)

    return application


app = create_app()
