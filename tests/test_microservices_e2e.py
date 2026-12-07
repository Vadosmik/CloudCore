import os
from datetime import datetime, timedelta, timezone
from uuid import uuid4

import httpx
import pytest

GATEWAY_URL = os.environ.get("GATEWAY_URL", "http://nginx")
CORE_INTERNAL_URL = os.environ.get("CORE_INTERNAL_URL", "http://core-service:8080")
ACCOUNT_INTERNAL_URL = os.environ.get("ACCOUNT_INTERNAL_URL", "http://account-service:8000")
INTERNAL_API_KEY = os.environ["INTERNAL_API_KEY"]

ADMIN_USERNAME = os.environ["INITIAL_ADMIN_USERNAME"]
ADMIN_PASSWORD = os.environ["INITIAL_ADMIN_PASSWORD"]


async def _login(client: httpx.AsyncClient, username: str, password: str) -> str:
  res = await client.post(
    "/account/auth/login",
    json={"username_or_email": username, "password": password},
  )
  assert res.status_code == 200, res.text
  return res.json()["access_token"]


@pytest.fixture
async def gateway():
  async with httpx.AsyncClient(base_url=GATEWAY_URL, timeout=10.0) as client:
    yield client


@pytest.fixture
async def admin_token(gateway: httpx.AsyncClient) -> str:
  return await _login(gateway, ADMIN_USERNAME, ADMIN_PASSWORD)


async def test_services_health_and_gateway_blocks_internal_api(gateway: httpx.AsyncClient):
  # Bezpośrednie healthchecki mikroserwisów wewnątrz sieci Docker
  async with httpx.AsyncClient(timeout=10.0) as internal:
    acc_health = await internal.get(f"{ACCOUNT_INTERNAL_URL}/health")
    core_health = await internal.get(f"{CORE_INTERNAL_URL}/health")
    assert acc_health.status_code == 200
    assert core_health.status_code == 200

    # Wewnętrzne API core-service wymaga X-Internal-Key
    no_key = await internal.get(f"{CORE_INTERNAL_URL}/internal/connections")
    assert no_key.status_code == 401

    with_key = await internal.get(
      f"{CORE_INTERNAL_URL}/internal/connections",
      headers={"X-Internal-Key": INTERNAL_API_KEY},
    )
    assert with_key.status_code == 200

  # Brama Nginx MUSI blokować /internal z zewnątrz nawet z poprawnym kluczem
  blocked = await gateway.get(
    "/internal/connections",
    headers={"X-Internal-Key": INTERNAL_API_KEY},
  )
  assert blocked.status_code == 404


async def test_cross_service_jwt_from_account_works_in_core(
  gateway: httpx.AsyncClient,
  admin_token: str,
):
  headers = {"Authorization": f"Bearer {admin_token}"}
  title = f"E2E-Dashboard-{uuid4().hex[:8]}"

  created = await gateway.post("/api/dashboards", headers=headers, json={"title": title})
  assert created.status_code == 201, created.text
  dashboard_id = created.json()["id"]

  listed = await gateway.get("/api/dashboards", headers=headers)
  assert listed.status_code == 200
  assert any(d["id"] == dashboard_id for d in listed.json())

  deleted = await gateway.delete(f"/api/dashboards/{dashboard_id}", headers=headers)
  assert deleted.status_code == 204


async def test_role_propagation_from_account_to_core_service(
  gateway: httpx.AsyncClient,
  admin_token: str,
):
  admin_headers = {"Authorization": f"Bearer {admin_token}"}
  suffix = uuid4().hex[:6]
  username = f"e2e_user_{suffix}"
  password = "UserPassword123!"

  # 1. Admin rejestruje zwykłego użytkownika bez roli admin
  reg = await gateway.post(
    "/account/auth/register",
    headers=admin_headers,
    json={
      "username": username,
      "name": "E2E",
      "surname": "Tester",
      "email": f"{username}@example.com",
      "password": password,
    },
  )
  assert reg.status_code == 201, reg.text
  user_id = reg.json()["id"]

  # 2. Użytkownik loguje się w osobnej sesji HTTP (osobne cookies)
  async with httpx.AsyncClient(base_url=GATEWAY_URL, timeout=10.0) as user_client:
    user_token = await _login(user_client, username, password)
    user_headers = {"Authorization": f"Bearer {user_token}"}

    # Może czytać dashboardy, ale nie może ich tworzyć (403 w core-service)
    assert (await user_client.get("/api/dashboards", headers=user_headers)).status_code == 200
    assert (
      await user_client.post(
        "/api/dashboards",
        headers=user_headers,
        json={"title": f"Denied-{suffix}"},
      )
    ).status_code == 403

    # 3. Admin nadaje mu rolę admin w account-service
    roles = (await gateway.get("/account/roles", headers=admin_headers)).json()
    admin_role = next(r for r in roles if r["title"] == "admin")
    assigned = await gateway.post(
      "/account/roles/assign",
      headers=admin_headers,
      json={"user_id": user_id, "role_id": admin_role["id"]},
    )
    assert assigned.status_code == 200

    # 4. Użytkownik odświeża access token (refresh cookie) -> otrzymuje nowy JWT z rolą admin
    refreshed = await user_client.post("/account/auth/refresh")
    assert refreshed.status_code == 200, refreshed.text
    promoted_headers = {"Authorization": f"Bearer {refreshed.json()['access_token']}"}

    # 5. Nowy JWT odblokowuje zapis w core-service
    allowed = await user_client.post(
      "/api/dashboards",
      headers=promoted_headers,
      json={"title": f"Allowed-{suffix}"},
    )
    assert allowed.status_code == 201, allowed.text


async def test_end_to_end_collector_to_viewer_metrics_pipeline(
  gateway: httpx.AsyncClient,
  admin_token: str,
):
  admin_headers = {"Authorization": f"Bearer {admin_token}"}
  suffix = uuid4().hex[:6]

  # 1. Admin tworzy połączenie chmurowe przez bramę Nginx -> core-service
  conn_res = await gateway.post(
    "/api/connections",
    headers=admin_headers,
    json={
      "name": f"e2e-aws-{suffix}",
      "provider": "AWS",
      "credentials": '{"aws_access_key_id":"AKIA","aws_secret_access_key":"SECRET","region":"eu-central-1"}',
    },
  )
  assert conn_res.status_code == 201, conn_res.text
  conn = conn_res.json()
  assert "credentials" not in conn

  # 2. Symulacja kolektora w sieci wewnętrznej (X-Internal-Key -> core-service)
  internal_headers = {"X-Internal-Key": INTERNAL_API_KEY}
  async with httpx.AsyncClient(base_url=CORE_INTERNAL_URL, timeout=10.0) as collector:
    conns = await collector.get(
      "/internal/connections", params={"provider": "AWS"}, headers=internal_headers
    )
    assert conns.status_code == 200
    matched = next(c for c in conns.json() if c["id"] == conn["id"])
    assert "credentials" in matched

    synced = await collector.post(
      "/internal/resources/sync",
      headers=internal_headers,
      json={
        "connection_id": conn["id"],
        "resources": [
          {
            "external_id": f"i-e2e-{suffix}",
            "name": f"e2e-node-{suffix}",
            "resource_type": "COMPUTE",
            "provider_type": "aws:ec2",
            "region": "eu-central-1",
            "status": "RUNNING",
          }
        ],
      },
    )
    assert synced.status_code == 200
    resource_id = synced.json()[0]["id"]

    metric_def = await collector.post(
      "/internal/metrics/definitions",
      headers=internal_headers,
      json={"resource_id": resource_id, "name": "CPUUtilization", "unit": "Percent"},
    )
    assert metric_def.status_code == 201
    metric_id = metric_def.json()["id"]

    now = datetime.now(timezone.utc).replace(microsecond=0)
    points = [
      {"timestamp": (now - timedelta(minutes=10)).isoformat(), "value": 18.5},
      {"timestamp": (now - timedelta(minutes=5)).isoformat(), "value": 47.2},
    ]

    ingest_1 = await collector.post(
      "/internal/metrics/data",
      headers=internal_headers,
      json={"metric_definition_id": metric_id, "data_points": points},
    )
    assert ingest_1.status_code == 201
    assert ingest_1.json() == {"received": 2, "inserted": 2}

    # Ponowne wysłanie tych samych pomiarów -> idempotentność (0 duplikatów)
    ingest_2 = await collector.post(
      "/internal/metrics/data",
      headers=internal_headers,
      json={"metric_definition_id": metric_id, "data_points": points},
    )
    assert ingest_2.status_code == 201
    assert ingest_2.json() == {"received": 2, "inserted": 0}

  # 3. Zwykły użytkownik odczytuje zasób i metryki przez Nginx
  viewer_username = f"viewer_{suffix}"
  await gateway.post(
    "/account/auth/register",
    headers=admin_headers,
    json={
      "username": viewer_username,
      "name": "Viewer",
      "surname": "User",
      "email": f"{viewer_username}@example.com",
      "password": "ViewerPassword123!",
    },
  )
  async with httpx.AsyncClient(base_url=GATEWAY_URL, timeout=10.0) as viewer_client:
    viewer_token = await _login(viewer_client, viewer_username, "ViewerPassword123!")
    viewer_headers = {"Authorization": f"Bearer {viewer_token}"}

    res_list = await viewer_client.get("/api/resources", headers=viewer_headers)
    assert res_list.status_code == 200
    assert any(r["id"] == resource_id for r in res_list.json())

    data_res = await viewer_client.get(
      "/api/metrics/data",
      headers=viewer_headers,
      params={"metric_definition_id": metric_id, "time_range": "1h"},
    )
    assert data_res.status_code == 200
    assert [p["value"] for p in data_res.json()] == [18.5, 47.2]
