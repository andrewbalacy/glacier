from functools import lru_cache

from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_file=".env", extra="ignore")

    environment: str = "development"

    railway_environment: str | None = None
    database_ca_pem: str | None = None
    glacier_request_key: str | None = None
    allow_legacy_reads: bool = False

    @property
    def hosted(self) -> bool:
        return bool(self.railway_environment) or self.environment.lower() == "production"

    supabase_url: str | None = None
    supabase_service_role_key: str | None = None
    database_url: str | None = None

    # Ingestion
    order_book_retention_hours: int = 72
    ingestion_poll_seconds: int = 60

    # CORS
    web_origin: str = "http://localhost:3000"
    web_origin_alias: str | None = None

    @property
    def sqlalchemy_url(self) -> str:
        """DATABASE_URL as given by Supabase (postgresql://...), rewritten
        for the async asyncpg driver so the env var itself can stay in the
        plain form Supabase's dashboard copies to the clipboard."""
        if not self.database_url:
            raise RuntimeError("DATABASE_URL is not set")
        if self.database_url.startswith("postgresql+asyncpg://"):
            return self.database_url
        return self.database_url.replace("postgresql://", "postgresql+asyncpg://", 1)


@lru_cache
def get_settings() -> Settings:
    return Settings()
