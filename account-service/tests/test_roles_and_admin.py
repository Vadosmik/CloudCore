from httpx import AsyncClient

from src.models.users import User


async def test_non_admin_forbidden_on_admin_and_role_endpoints(
  client: AsyncClient,
  user_headers: dict[str, str],
  regular_user: User,
):
  assert (await client.get("/account/admin/users", headers=user_headers)).status_code == 403
  assert (await client.get("/account/roles", headers=user_headers)).status_code == 403
  assert (
    await client.post(
      "/account/roles/assign",
      headers=user_headers,
      json={"user_id": regular_user.id, "role_id": 1},
    )
  ).status_code == 403
  assert (
    await client.post(
      "/account/auth/register",
      headers=user_headers,
      json={
        "username": "new_user",
        "name": "New",
        "surname": "User",
        "email": "new@example.com",
        "password": "Password123!",
      },
    )
  ).status_code == 403


async def test_admin_can_register_user_and_duplicate_returns_409(
  client: AsyncClient,
  admin_headers: dict[str, str],
):
  payload = {
    "username": "anna_nowak",
    "name": "Anna",
    "surname": "Nowak",
    "email": "anna@example.com",
    "password": "StrongPassword123!",
  }
  created = await client.post("/account/auth/register", headers=admin_headers, json=payload)
  assert created.status_code == 201
  assert created.json()["username"] == "anna_nowak"
  assert created.json()["roles"] == []

  duplicate = await client.post("/account/auth/register", headers=admin_headers, json=payload)
  assert duplicate.status_code == 409

  reserved = await client.post(
    "/account/auth/register",
    headers=admin_headers,
    json={**payload, "username": "admin", "email": "other@example.com"},
  )
  assert reserved.status_code == 422


async def test_admin_list_shows_all_users_and_protects_primary_admin(
  client: AsyncClient,
  admin_headers: dict[str, str],
  admin_user: User,
  regular_user: User,
):
  users_res = await client.get("/account/admin/users", headers=admin_headers)
  assert users_res.status_code == 200
  usernames = [u["username"] for u in users_res.json()]
  assert admin_user.username in usernames
  assert regular_user.username in usernames

  admin_role_id = admin_user.roles[0].id

  # Główny (pierwszy) admin jest chroniony przed usunięciem, blokadą i odebraniem roli admin
  assert (
    await client.delete(f"/account/admin/user/{admin_user.id}", headers=admin_headers)
  ).status_code == 403
  assert (
    await client.patch(
      f"/account/admin/user/{admin_user.id}", headers=admin_headers, json={"is_active": False}
    )
  ).status_code == 403
  assert (
    await client.request(
      "DELETE",
      "/account/roles/assign",
      headers=admin_headers,
      json={"user_id": admin_user.id, "role_id": admin_role_id},
    )
  ).status_code == 403
  assert (
    await client.delete(f"/account/roles/{admin_role_id}", headers=admin_headers)
  ).status_code == 403

  # Drugiemu adminowi można nadać rolę admin, odebrać ją oraz usunąć jego konto
  assert (
    await client.post(
      "/account/roles/assign",
      headers=admin_headers,
      json={"user_id": regular_user.id, "role_id": admin_role_id},
    )
  ).status_code == 200
  assert (
    await client.request(
      "DELETE",
      "/account/roles/assign",
      headers=admin_headers,
      json={"user_id": regular_user.id, "role_id": admin_role_id},
    )
  ).status_code == 200
  assert (
    await client.delete(f"/account/admin/user/{regular_user.id}", headers=admin_headers)
  ).status_code == 204


async def test_create_assign_and_remove_role(
  client: AsyncClient,
  admin_headers: dict[str, str],
  regular_user: User,
):
  create_res = await client.post(
    "/account/roles", headers=admin_headers, json={"title": "operator"}
  )
  assert create_res.status_code == 201
  role = create_res.json()
  assert role["title"] == "operator"

  dup_res = await client.post(
    "/account/roles", headers=admin_headers, json={"title": "operator"}
  )
  assert dup_res.status_code == 400

  # Przypisanie roli użytkownikowi
  assign_res = await client.post(
    "/account/roles/assign",
    headers=admin_headers,
    json={"user_id": regular_user.id, "role_id": role["id"]},
  )
  assert assign_res.status_code == 200

  user_res = await client.get(f"/account/admin/user/{regular_user.id}", headers=admin_headers)
  assert user_res.status_code == 200
  assert [r["title"] for r in user_res.json()["roles"]] == ["operator"]

  # Odebranie roli
  remove_res = await client.request(
    "DELETE",
    "/account/roles/assign",
    headers=admin_headers,
    json={"user_id": regular_user.id, "role_id": role["id"]},
  )
  assert remove_res.status_code == 200

  user_after = await client.get(f"/account/admin/user/{regular_user.id}", headers=admin_headers)
  assert user_after.json()["roles"] == []

  # Ponowne odebranie nieprzypisanej roli -> 404
  remove_again = await client.request(
    "DELETE",
    "/account/roles/assign",
    headers=admin_headers,
    json={"user_id": regular_user.id, "role_id": role["id"]},
  )
  assert remove_again.status_code == 404


async def test_assign_role_missing_user_or_role_returns_404(
  client: AsyncClient,
  admin_headers: dict[str, str],
  regular_user: User,
):
  missing_user = await client.post(
    "/account/roles/assign",
    headers=admin_headers,
    json={"user_id": 99999, "role_id": 1},
  )
  assert missing_user.status_code == 404

  missing_role = await client.post(
    "/account/roles/assign",
    headers=admin_headers,
    json={"user_id": regular_user.id, "role_id": 99999},
  )
  assert missing_role.status_code == 404
