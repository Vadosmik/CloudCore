from collections.abc import AsyncGenerator
from datetime import datetime, timedelta, timezone

import jwt
import pytest
from httpx import ASGITransport, AsyncClient
from sqlalchemy import text
from sqlalchemy.ext.asyncio import AsyncSession, async_sessionmaker, create_async_engine
from sqlalchemy.pool import NullPool

from core.config import settings
from core.database import get_session
from main import app

test_engine = create_async_engine(settings.database_url, poolclass=NullPool)
TestSessionLocal = async_sessionmaker(
  bind=test_engine,
  class_=AsyncSession,
  expire_on_commit=False,
)


def make_token(
  user_id: int = 1,
  roles: list[str] | None = None,
  token_type: str = "access",
  expires_delta: timedelta = timedelta(minutes=30),
  secret: str | None = None,
) -> str:
  now = datetime.now(timezone.utc)
  payload = {
    "sub": str(user_id),
    "username": f"user_{user_id}",
    "roles": roles or [],
    "type": token_type,
    "iat": now,
    "exp": now + expires_delta,
  }
  return jwt.encode(
    payload,
    secret or settings.jwt_secret.get_secret_value(),
    algorithm=settings.jwt_algorithm,
  )


@pytest.fixture(autouse=True)
async def clean_db() -> AsyncGenerator[None, None]:
  async with test_engine.begin() as conn:
    await conn.execute(
      text(
        "TRUNCATE chart_metrics, charts, dashboards, "
        "metric_data_points, metric_definitions, resources, connections "
        "RESTART IDENTITY CASCADE"
      )
    )
  yield


@pytest.fixture
async def client() -> AsyncGenerator[AsyncClient, None]:
  async def override_get_session() -> AsyncGenerator[AsyncSession, None]:
    async with TestSessionLocal() as session:
      yield session

  app.dependency_overrides[get_session] = override_get_session
  transport = ASGITransport(app=app)
  async with AsyncClient(transport=transport, base_url="http://test") as ac:
    yield ac
  app.dependency_overrides.clear()


@pytest.fixture
def token_factory():
  return make_token


@pytest.fixture
def admin_headers() -> dict[str, str]:
  return {"Authorization": f"Bearer {make_token(user_id=1, roles=['admin'])}"}


@pytest.fixture
def user_headers() -> dict[str, str]:
  return {"Authorization": f"Bearer {make_token(user_id=2, roles=[])}"}


@pytest.fixture
def internal_headers() -> dict[str, str]:
  return {"X-Internal-Key": settings.internal_api_key.get_secret_value()}


@pytest.fixture
async def sample_connection(client: AsyncClient, admin_headers: dict[str, str]) -> dict:
  res = await client.post(
    "/api/connections",
    headers=admin_headers,
    json={
      "name": "aws-prod",
      "provider": "AWS",
      "credentials": '{"aws_access_key_id":"AKIA_TEST","aws_secret_access_key":"SECRET","region":"eu-central-1"}',
    },
  )
  assert res.status_code == 201
  return res.json()
