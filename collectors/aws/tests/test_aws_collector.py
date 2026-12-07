import json
from datetime import datetime, timezone
from unittest.mock import AsyncMock, MagicMock, patch

import main as collector_main
from src.aws_client import EC2_METRICS, AwsClient
from src.core_api import _headers, _to_iso


def test_normalize_instance_maps_name_tag_and_status():
  client = object.__new__(AwsClient)
  client.region = "eu-central-1"

  running = client._normalize_instance(
    {
      "InstanceId": "i-0abc123",
      "State": {"Name": "running"},
      "Tags": [{"Key": "Name", "Value": "prod-api"}],
    }
  )
  assert running == {
    "external_id": "i-0abc123",
    "name": "prod-api",
    "resource_type": "COMPUTE",
    "provider_type": "aws:ec2",
    "region": "eu-central-1",
    "status": "RUNNING",
  }

  # Brak tagu Name -> fallback na InstanceId; nieznany stan -> UNKNOWN
  unnamed = client._normalize_instance(
    {"InstanceId": "i-0def456", "State": {"Name": "pending"}}
  )
  assert unnamed["name"] == "i-0def456"
  assert unnamed["status"] == "UNKNOWN"


def test_get_metric_sorts_datapoints_chronologically():
  client = object.__new__(AwsClient)
  t1 = datetime(2026, 12, 1, 10, 0, tzinfo=timezone.utc)
  t2 = datetime(2026, 12, 1, 10, 5, tzinfo=timezone.utc)

  client.cloudwatch = MagicMock()
  client.cloudwatch.get_metric_statistics.return_value = {
    "Datapoints": [
      {"Timestamp": t2, "Average": 55.0},
      {"Timestamp": t1, "Average": 20.0},
    ]
  }

  points = client.get_metric("i-0abc123", "CPUUtilization", t1, t2, "Average")
  assert points == [
    {"timestamp": t1, "value": 20.0},
    {"timestamp": t2, "value": 55.0},
  ]


def test_core_api_headers_and_iso_serialization():
  headers = _headers()
  assert "X-Internal-Key" in headers
  assert len(headers["X-Internal-Key"]) > 0

  dt = datetime(2026, 12, 1, 12, 30, tzinfo=timezone.utc)
  assert _to_iso(dt) == "2026-12-01T12:30:00+00:00"
  assert _to_iso("2026-12-01T12:30:00Z") == "2026-12-01T12:30:00Z"


async def test_collect_orchestrates_sync_metric_definitions_and_push():
  conn = {
    "id": 7,
    "credentials": json.dumps(
      {
        "aws_access_key_id": "AKIA_FAKE",
        "aws_secret_access_key": "SECRET_FAKE",
        "region": "eu-central-1",
      }
    ),
  }
  fake_cloud = MagicMock()
  fake_cloud.list_instances.return_value = [
    {
      "external_id": "i-111",
      "name": "web-1",
      "resource_type": "COMPUTE",
      "provider_type": "aws:ec2",
      "region": "eu-central-1",
      "status": "RUNNING",
    }
  ]
  sample_ts = datetime(2026, 12, 1, 12, 0, tzinfo=timezone.utc)
  fake_cloud.get_metric.return_value = [{"timestamp": sample_ts, "value": 33.3}]

  sync_mock = AsyncMock(return_value=[{"id": 101, "external_id": "i-111"}])
  ensure_mock = AsyncMock(return_value={"id": 202})
  push_mock = AsyncMock(return_value={"received": 1, "inserted": 1})

  with (
    patch.object(collector_main, "AwsClient", return_value=fake_cloud),
    patch.object(collector_main, "sync_resources", sync_mock),
    patch.object(collector_main, "ensure_metric", ensure_mock),
    patch.object(collector_main, "push_points", push_mock),
  ):
    await collector_main.collect(conn)

  sync_mock.assert_awaited_once_with(7, fake_cloud.list_instances.return_value)
  assert ensure_mock.await_count == len(EC2_METRICS)
  assert push_mock.await_count == len(EC2_METRICS)
  push_mock.assert_any_await(202, [{"timestamp": sample_ts, "value": 33.3}])
