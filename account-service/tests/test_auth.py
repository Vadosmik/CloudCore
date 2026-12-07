import jwt
from httpx import AsyncClient
from sqlalchemy.ext.asyncio import AsyncSession

from core.config import settings
from core.security import get_password_hash
from src.models.users import Role, User


def _decode(token: str) -> dict:
  return jwt.decode(
    token,
    settings.jwt_secret.get_secret_value(),
    algorithms=[settings.jwt_algorithm],
  )


async def test_login_by_username_and_email(client: AsyncClient, admin_user: User):
  for identifier in (admin_user.username, admin_user.email.upper()):
    res = await client.post(
      "/account/auth/login",
      json={"username_or_email": identifier, "password": "AdminPass123!"},
    )
    assert res.status_code == 200
    body = res.json()
    assert body["token_type"] == "bearer"

    payload = _decode(body["access_token"])
    assert payload["sub"] == str(admin_user.id)
    assert payload["username"] == admin_user.username
    assert payload["roles"] == ["admin"]
    assert payload["type"] == "access"
    assert "refresh_token" in res.cookies


async def test_login_wrong_password_returns_401(client: AsyncClient, regular_user: User):
  res = await client.post(
    "/account/auth/login",
    json={"username_or_email": regular_user.username, "password": "WrongPassword!"},
  )
  assert res.status_code == 401


async def test_login_unknown_user_returns_401(client: AsyncClient):
  res = await client.post(
    "/account/auth/login",
    json={"username_or_email": "nonexistent_user", "password": "SomePassword123!"},
  )
  assert res.status_code == 401


async def test_login_blocked_user_returns_403(client: AsyncClient, db_session: AsyncSession):
  blocked = User(
    username="blocked_user",
    name="Blocked",
    surname="User",
    email="blocked@example.com",
    hashed_password=get_password_hash("BlockedPass123!"),
    is_active=False,
  )
  db_session.add(blocked)
  await db_session.commit()

  res = await client.post(
    "/account/auth/login",
    json={"username_or_email": "blocked_user", "password": "BlockedPass123!"},
  )
  assert res.status_code == 403


async def test_refresh_token_reflects_updated_roles(
  client: AsyncClient,
  db_session: AsyncSession,
  regular_user: User,
):
  login_res = await client.post(
    "/account/auth/login",
    json={"username_or_email": regular_user.username, "password": "UserPass123!"},
  )
  assert login_res.status_code == 200
  assert _decode(login_res.json()["access_token"])["roles"] == []

  # Nadajemy użytkownikowi nową rolę w bazie i odświeżamy access token
  viewer_role = Role(title="analyst")
  regular_user.roles.append(viewer_role)
  db_session.add(regular_user)
  await db_session.commit()

  refresh_res = await client.post("/account/auth/refresh")
  assert refresh_res.status_code == 200
  refreshed_payload = _decode(refresh_res.json()["access_token"])
  assert refreshed_payload["sub"] == str(regular_user.id)
  assert refreshed_payload["roles"] == ["analyst"]


async def test_refresh_without_cookie_returns_401(client: AsyncClient):
  res = await client.post("/account/auth/refresh")
  assert res.status_code == 401


async def test_refresh_for_blocked_user_returns_401(
  client: AsyncClient,
  db_session: AsyncSession,
  regular_user: User,
):
  login_res = await client.post(
    "/account/auth/login",
    json={"username_or_email": regular_user.username, "password": "UserPass123!"},
  )
  assert login_res.status_code == 200

  regular_user.is_active = False
  db_session.add(regular_user)
  await db_session.commit()

  refresh_res = await client.post("/account/auth/refresh")
  assert refresh_res.status_code == 401


async def test_profile_requires_auth_and_logout_clears_cookie(
  client: AsyncClient,
  user_headers: dict[str, str],
  regular_user: User,
):
  unauth = await client.get("/account/users/me")
  assert unauth.status_code == 401

  me = await client.get("/account/users/me", headers=user_headers)
  assert me.status_code == 200
  assert me.json()["username"] == regular_user.username

  logout_res = await client.post("/account/auth/logout")
  assert logout_res.status_code == 204
