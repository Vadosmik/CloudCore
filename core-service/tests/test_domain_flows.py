from datetime import datetime, timedelta, timezone

from httpx import AsyncClient


async def test_metric_data_filters_by_time_range_and_sorts_ascending(
  client: AsyncClient,
  internal_headers: dict[str, str],
  user_headers: dict[str, str],
  sample_connection: dict,
):
  synced = await client.post(
    "/internal/resources/sync",
    headers=internal_headers,
    json={
      "connection_id": sample_connection["id"],
      "resources": [
        {
          "external_id": "i-range-1",
          "name": "api-node",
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
  old_point = (now - timedelta(hours=2)).isoformat()
  recent_newer = (now - timedelta(minutes=2)).isoformat()
  recent_older = (now - timedelta(minutes=10)).isoformat()

  # Celowo wysyłamy punkty nieposortowane
  await client.post(
    "/internal/metrics/data",
    headers=internal_headers,
    json={
      "metric_definition_id": metric_id,
      "data_points": [
        {"timestamp": recent_newer, "value": 60.0},
        {"timestamp": old_point, "value": 10.0},
        {"timestamp": recent_older, "value": 40.0},
      ],
    },
  )

  # Okno 15m powinno odfiltrować punkt sprzed 2h i zwrócić 2 punkty rosnąco po czasie
  res_15m = await client.get(
    "/api/metrics/data",
    headers=user_headers,
    params={"metric_definition_id": metric_id, "time_range": "15m"},
  )
  assert res_15m.status_code == 200
  values_15m = [p["value"] for p in res_15m.json()]
  assert values_15m == [40.0, 60.0]

  # Okno 24h zawiera wszystkie 3 punkty
  res_24h = await client.get(
    "/api/metrics/data",
    headers=user_headers,
    params={"metric_definition_id": metric_id, "time_range": "24h"},
  )
  assert res_24h.status_code == 200
  assert [p["value"] for p in res_24h.json()] == [10.0, 40.0, 60.0]


async def test_dashboard_layout_update_and_cross_dashboard_protection(
  client: AsyncClient,
  admin_headers: dict[str, str],
  internal_headers: dict[str, str],
  sample_connection: dict,
):
  d1 = (await client.post("/api/dashboards", headers=admin_headers, json={"title": "Main"})).json()
  d2 = (await client.post("/api/dashboards", headers=admin_headers, json={"title": "Other"})).json()

  synced = await client.post(
    "/internal/resources/sync",
    headers=internal_headers,
    json={
      "connection_id": sample_connection["id"],
      "resources": [
        {
          "external_id": "i-layout-1",
          "name": "node-1",
          "resource_type": "COMPUTE",
          "provider_type": "aws:ec2",
          "region": "eu-central-1",
          "status": "RUNNING",
        }
      ],
    },
  )
  metric = (
    await client.post(
      "/internal/metrics/definitions",
      headers=internal_headers,
      json={"resource_id": synced.json()[0]["id"], "name": "CPUUtilization", "unit": "Percent"},
    )
  ).json()

  chart = (
    await client.post(
      "/api/charts",
      headers=admin_headers,
      json={
        "title": "CPU Chart",
        "dashboard_id": d1["id"],
        "metric_ids": [metric["id"]],
        "chart_type": "line",
        "time_range": "1h",
      },
    )
  ).json()

  # Poprawna aktualizacja pozycji wykresu w jego dashboardzie
  ok = await client.put(
    f"/api/dashboards/{d1['id']}/layout",
    headers=admin_headers,
    json=[{"chart_id": chart["id"], "pos_x": 2, "pos_y": 3, "width": 8, "height": 5}],
  )
  assert ok.status_code == 204

  fetched = (await client.get(f"/api/dashboards/{d1['id']}", headers=admin_headers)).json()
  assert fetched["charts"][0]["pos_x"] == 2
  assert fetched["charts"][0]["width"] == 8

  # Próba przesunięcia wykresu z d1 przez endpoint d2 -> 404
  wrong_dashboard = await client.put(
    f"/api/dashboards/{d2['id']}/layout",
    headers=admin_headers,
    json=[{"chart_id": chart["id"], "pos_x": 0, "pos_y": 0, "width": 6, "height": 4}],
  )
  assert wrong_dashboard.status_code == 404


async def test_deleting_connection_cascades_resources_and_metrics(
  client: AsyncClient,
  admin_headers: dict[str, str],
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
          "external_id": "i-cascade-1",
          "name": "ephemeral-node",
          "resource_type": "COMPUTE",
          "provider_type": "aws:ec2",
          "region": "eu-central-1",
          "status": "RUNNING",
        }
      ],
    },
  )
  resource_id = synced.json()[0]["id"]
  await client.post(
    "/internal/metrics/definitions",
    headers=internal_headers,
    json={"resource_id": resource_id, "name": "CPUUtilization", "unit": "Percent"},
  )

  deleted = await client.delete(f"/api/connections/{sample_connection['id']}", headers=admin_headers)
  assert deleted.status_code == 204

  assert (await client.get("/api/resources", headers=admin_headers)).json() == []
  assert (await client.get("/api/metrics", headers=admin_headers)).json() == []
