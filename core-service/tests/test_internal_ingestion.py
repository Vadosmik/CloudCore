from datetime import datetime, timedelta, timezone

from httpx import AsyncClient


async def test_sync_resources_is_idempotent_upsert(
  client: AsyncClient,
  internal_headers: dict[str, str],
  admin_headers: dict[str, str],
  sample_connection: dict,
):
  first_payload = {
    "connection_id": sample_connection["id"],
    "resources": [
      {
        "external_id": "i-0123456789abcdef0",
        "name": "web-server-1",
        "resource_type": "COMPUTE",
        "provider_type": "aws:ec2",
        "region": "eu-central-1",
        "status": "RUNNING",
      }
    ],
  }
  first = await client.post("/internal/resources/sync", headers=internal_headers, json=first_payload)
  assert first.status_code == 200
  first_id = first.json()[0]["id"]

  # Ponowna synchronizacja tej samej instancji (zmiana nazwy i statusu) nie tworzy duplikatu
  second_payload = {
    "connection_id": sample_connection["id"],
    "resources": [
      {
        "external_id": "i-0123456789abcdef0",
        "name": "web-server-1-renamed",
        "resource_type": "COMPUTE",
        "provider_type": "aws:ec2",
        "region": "eu-central-1",
        "status": "STOPPED",
      }
    ],
  }
  second = await client.post("/internal/resources/sync", headers=internal_headers, json=second_payload)
  assert second.status_code == 200
  updated = second.json()[0]
  assert updated["id"] == first_id
  assert updated["name"] == "web-server-1-renamed"
  assert updated["status"] == "STOPPED"

  all_resources = await client.get("/api/resources", headers=admin_headers)
  assert len(all_resources.json()) == 1


async def test_sync_resources_unknown_connection_returns_404(
  client: AsyncClient,
  internal_headers: dict[str, str],
):
  res = await client.post(
    "/internal/resources/sync",
    headers=internal_headers,
    json={"connection_id": 99999, "resources": []},
  )
  assert res.status_code == 404


async def test_metric_definition_creation_is_idempotent(
  client: AsyncClient,
  internal_headers: dict[str, str],
  sample_connection: dict,
):
  synced = await client.post(
    "/internal/resources/sync",
    headers=internal_headers,
    json={
      "connection_id": sample_connection["id"],
      "resources": [
        {
          "external_id": "i-metrics-1",
          "name": "worker-1",
          "resource_type": "COMPUTE",
          "provider_type": "aws:ec2",
          "region": "eu-central-1",
          "status": "RUNNING",
        }
      ],
    },
  )
  resource_id = synced.json()[0]["id"]

  payload = {"resource_id": resource_id, "name": "CPUUtilization", "unit": "Percent"}
  first = await client.post("/internal/metrics/definitions", headers=internal_headers, json=payload)
  second = await client.post("/internal/metrics/definitions", headers=internal_headers, json=payload)

  assert first.status_code == 201
  assert second.status_code == 201
  assert first.json()["id"] == second.json()["id"]


async def test_save_measurements_deduplicates_timestamps(
  client: AsyncClient,
  internal_headers: dict[str, str],
  sample_connection: dict,
):
  synced = await client.post(
    "/internal/resources/sync",
    headers=internal_headers,
    json={
      "connection_id": sample_connection["id"],
      "resources": [
        {
          "external_id": "i-dedup-1",
          "name": "worker-dedup",
          "resource_type": "COMPUTE",
          "provider_type": "aws:ec2",
          "region": "eu-central-1",
          "status": "RUNNING",
        }
      ],
    },
  )
  resource_id = synced.json()[0]["id"]

  metric_def = await client.post(
    "/internal/metrics/definitions",
    headers=internal_headers,
    json={"resource_id": resource_id, "name": "CPUUtilization", "unit": "Percent"},
  )
  metric_id = metric_def.json()["id"]

  now = datetime.now(timezone.utc).replace(microsecond=0)
  t1 = (now - timedelta(minutes=10)).isoformat()
  t2 = (now - timedelta(minutes=5)).isoformat()
  t3 = (now - timedelta(minutes=1)).isoformat()

  first_batch = await client.post(
    "/internal/metrics/data",
    headers=internal_headers,
    json={
      "metric_definition_id": metric_id,
      "data_points": [
        {"timestamp": t1, "value": 25.0},
        {"timestamp": t2, "value": 30.5},
      ],
    },
  )
  assert first_batch.status_code == 201
  assert first_batch.json() == {"received": 2, "inserted": 2}

  # Ponowne wysłanie t1 i t2 + nowy punkt t3 -> tylko 1 nowy wiersz
  second_batch = await client.post(
    "/internal/metrics/data",
    headers=internal_headers,
    json={
      "metric_definition_id": metric_id,
      "data_points": [
        {"timestamp": t1, "value": 25.0},
        {"timestamp": t2, "value": 30.5},
        {"timestamp": t3, "value": 42.0},
      ],
    },
  )
  assert second_batch.status_code == 201
  assert second_batch.json() == {"received": 3, "inserted": 1}
