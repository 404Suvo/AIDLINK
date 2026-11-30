import json
from pathlib import Path
from typing import List, Optional, Union
from pydantic import AnyHttpUrl, field_validator
from pydantic_settings import BaseSettings, SettingsConfigDict

API_DIR = Path(__file__).resolve().parent.parent
ROOT_DIR = API_DIR.parent.parent


class Settings(BaseSettings):
    ENVIRONMENT: str = "development"
    PROJECT_NAME: str = "PoultryCare API"
    API_V1_STR: str = "/api/v1"

    # Database
    POSTGRES_SERVER: str = "localhost"
    POSTGRES_PORT: int = 5432
    POSTGRES_DB: str = "poultrycare"
    POSTGRES_USER: str = "postgres"
    POSTGRES_PASSWORD: str = "postgres"
    DATABASE_URL: str = "sqlite+aiosqlite:///./poultrycare.db"
    DATABASE_SYNC_URL: str = "sqlite:///./poultrycare.db"

    # Security
    SECRET_KEY: str = "dev_secret_key_poultrycare_super_secure_32_characters_long!"
    ACCESS_TOKEN_EXPIRE_MINUTES: int = 120
    REFRESH_TOKEN_EXPIRE_DAYS: int = 7
    ALGORITHM: str = "HS256"

    # CORS
    BACKEND_CORS_ORIGINS: Union[List[str], str] = ["http://localhost:3000", "http://127.0.0.1:3000"]

    # AI Health Assistant (Gemini)
    GEMINI_API_KEY: Optional[str] = None
    GEMINI_MODEL: str = "gemini-4-hydrogen"

    @field_validator("BACKEND_CORS_ORIGINS", mode="before")
    @classmethod
    def assemble_cors_origins(cls, v: Union[str, List[str]]) -> List[str]:
        if isinstance(v, str):
            if v.startswith("[") and v.endswith("]"):
                try:
                    return json.loads(v)
                except Exception:
                    pass
            return [i.strip() for i in v.split(",") if i.strip()]
        elif isinstance(v, list):
            return v
        return ["http://localhost:3000", "http://127.0.0.1:3000"]

    # MQTT
    MQTT_BROKER_HOST: str = "localhost"
    MQTT_BROKER_PORT: int = 1883
    MQTT_USERNAME: str = "poultry_worker"
    MQTT_PASSWORD: str = "poultry_mqtt_password"
    MQTT_CLIENT_ID: str = "poultrycare-api"
    MQTT_TELEMETRY_TOPIC: str = "poultrycare/v1/devices/+/telemetry"

    # Heartbeat
    HEARTBEAT_TIMEOUT_SECONDS: int = 180

    # Initial Demo Admin
    INITIAL_SUPERADMIN_EMAIL: str = "superadmin@poultrycare.local"
    INITIAL_SUPERADMIN_PASSWORD: str = "AdminPass123!"
    INITIAL_COMPANY_NAME: str = "PoultryCare Demo Agribusiness"

    model_config = SettingsConfigDict(
        env_file=(str(ROOT_DIR / ".env"), str(API_DIR / ".env")),
        env_file_encoding="utf-8",
        extra="ignore"
    )


settings = Settings()
