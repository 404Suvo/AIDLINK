from typing import AsyncGenerator
from sqlalchemy import create_engine
from sqlalchemy.ext.asyncio import AsyncSession, async_sessionmaker, create_async_engine
from sqlalchemy.orm import declarative_base, sessionmaker

from app.config import settings

# Determine Async Database URL (support sqlite and postgres)
async_db_url = settings.DATABASE_URL
sync_db_url = settings.DATABASE_SYNC_URL

# Handle SQLite connect args
async_connect_args = {}
sync_connect_args = {}
if "sqlite" in async_db_url:
    async_connect_args = {"check_same_thread": False}
if "sqlite" in sync_db_url:
    sync_connect_args = {"check_same_thread": False}

# Async Engine and Session
async_engine = create_async_engine(
    async_db_url,
    echo=False,
    future=True,
    connect_args=async_connect_args,
)

AsyncSessionLocal = async_sessionmaker(
    bind=async_engine,
    class_=AsyncSession,
    expire_on_commit=False,
    autocommit=False,
    autoflush=False,
)

# Sync Engine and Session (useful for Alembic, seeds, and unit testing)
sync_engine = create_engine(
    sync_db_url,
    echo=False,
    future=True,
    connect_args=sync_connect_args,
)

SyncSessionLocal = sessionmaker(
    bind=sync_engine,
    autocommit=False,
    autoflush=False,
)

Base = declarative_base()


async def get_db() -> AsyncGenerator[AsyncSession, None]:
    async with AsyncSessionLocal() as session:
        try:
            yield session
        finally:
            await session.close()
