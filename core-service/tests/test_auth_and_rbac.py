from datetime import timedelta

from httpx import AsyncClient


async def test_api_rejects_missing_invalid_expired_and_refresh_tokens(
  client: AsyncClient,
  token_factory,
):
  # Brak tokenu
  assert (await client.get("/api/dashboards")).status_code == 401

  # Podpisany innym sekretem
  wrong_secret = token_factory(secret="wrong-secret-key-at-least-32-bytes-long")
  assert (
    await client.get("/api/dashboards", headers={"Authorization": f"Bearer {wrong_secret}"})
  ).status_code == 401

  # Wygasły token
  expired = token_factory(expires_delta=timedelta(minutes=-5))
  assert (
    await client.get("/api/dashboards", headers={"Authorization": f"Bearer {expired}"})
  ).status_code == 401

  # Refresh token nie może być użyty jako access token
  refresh_as_access = token_factory(token_type="refresh")
  assert (
    await client.get("/api/dashboards", headers={"Authorization": f"Bearer {refresh_as_access}"})
  ).status_code == 401


async def test_viewer_can_read_but_cannot_modify(
  client: AsyncClient,
  user_headers: dict[str, str],
):
  assert (await client.get("/api/dashboards", headers=user_headers)).status_code == 200
  assert (await client.get("/api/resources", headers=user_headers)).status_code == 200
  assert (await client.get("/api/metrics", headers=user_headers)).status_code == 200

  # Operacje administracyjne i zapis wymagają roli admin
  assert (
    await client.post("/api/dashboards", headers=user_headers, json={"title": "Blocked"})
  ).status_code == 403
  assert (
    await client.get("/api/connections", headers=user_headers)
  ).status_code == 403
  assert (
    await client.post(
      "/api/connections",
      headers=user_headers,
      json={"name": "unauth-conn", "provider": "AWS", "credentials": "{}"},
    )
  ).status_code == 403


async def test_public_connections_hide_credentials_and_reject_duplicates(
  client: AsyncClient,
  admin_headers: dict[str, str],
  sample_connection: dict,
):
  assert "credentials" not in sample_connection

  list_res = await client.get("/api/connections", headers=admin_headers)
  assert list_res.status_code == 200
  assert len(list_res.json()) == 1
  assert "credentials" not in list_res.json()[0]

  dup = await client.post(
    "/api/connections",
    headers=admin_headers,
    json={"name": sample_connection["name"], "provider": "AWS", "credentials": "{}"},
  )
  assert dup.status_code == 400


async def test_internal_endpoints_require_valid_internal_key(
  client: AsyncClient,
  internal_headers: dict[str, str],
  sample_connection: dict,
):
  assert (await client.get("/internal/connections")).status_code == 401
  assert (
    await client.get("/internal/connections", headers={"X-Internal-Key": "invalid-key"})
  ).status_code == 401

  ok = await client.get("/internal/connections", params={"provider": "AWS"}, headers=internal_headers)
  assert ok.status_code == 200
  items = ok.json()
  assert len(items) == 1
  assert items[0]["id"] == sample_connection["id"]
  assert "credentials" in items[0]
