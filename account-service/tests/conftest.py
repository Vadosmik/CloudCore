from collections.abc import AsyncGenerator

import pytest
from httpx import ASGITransport, AsyncClient
from sqlalchemy import text
from sqlalchemy.ext.asyncio import AsyncSession, async_sessionmaker, create_async_engine
from sqlalchemy.pool import NullPool

from core.config import settings
from core.database import get_session
from core.security import create_access_token, get_password_hash
from src.main import app
from src.models.users import Role, User

test_engine = create_async_engine(settings.database_url, poolclass=NullPool)
TestSessionLocal = async_sessionmaker(
  bind=test_engine,
  class_=AsyncSession,
  expire_on_commit=False,
)


@pytest.fixture(autouse=True)
async def clean_db() -> AsyncGenerator[None, None]:
  schema = settings.db_schema
  async with test_engine.begin() as conn:
    await conn.execute(
      text(f'TRUNCATE "{schema}".user_roles, "{schema}".users, "{schema}".roles RESTART IDENTITY CASCADE')
    )
  yield


@pytest.fixture
async def db_session() -> AsyncGenerator[AsyncSession, None]:
  async with TestSessionLocal() as session:
    yield session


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
async def admin_user(db_session: AsyncSession) -> User:
  role = Role(title="admin")
  user = User(
    username="superadmin",
    name="Super",
    surname="Admin",
    email="superadmin@example.com",
    hashed_password=get_password_hash("AdminPass123!"),
    is_active=True,
  )
  user.roles.append(role)
  db_session.add(user)
  await db_session.commit()
  await db_session.refresh(user)
  return user


@pytest.fixture
async def regular_user(db_session: AsyncSession) -> User:
  user = User(
    username="jan_kowalski",
    name="Jan",
    surname="Kowalski",
    email="jan@example.com",
    hashed_password=get_password_hash("UserPass123!"),
    is_active=True,
  )
  db_session.add(user)
  await db_session.commit()
  await db_session.refresh(user)
  return user


@pytest.fixture
def admin_headers(admin_user: User) -> dict[str, str]:
  token = create_access_token(
    user_id=admin_user.id,
    username=admin_user.username,
    roles=[role.title for role in admin_user.roles],
  )
  return {"Authorization": f"Bearer {token}"}


@pytest.fixture
def user_headers(regular_user: User) -> dict[str, str]:
  token = create_access_token(
    user_id=regular_user.id,
    username=regular_user.username,
    roles=[role.title for role in regular_user.roles],
  )
  return {"Authorization": f"Bearer {token}"}
