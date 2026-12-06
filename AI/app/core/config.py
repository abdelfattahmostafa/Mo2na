"""Application configuration using pydantic-settings.

Strict architectural constraint (SC-005): This service is completely isolated
from PostgreSQL and all databases. Do not add database settings here.
"""

from functools import lru_cache

from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    """Runtime configuration for the Mou'na AI microservice."""

    APP_NAME: str = "Mou'na AI Service"
    APP_ENV: str = "development"
    LOG_LEVEL: str = "INFO"
    MODEL_ARTIFACT_PATH: str = ""

    model_config = SettingsConfigDict(
        env_file=".env",
        env_file_encoding="utf-8",
        extra="ignore",
    )


@lru_cache
def get_settings() -> Settings:
    """Return cached application settings instance."""
    return Settings()
