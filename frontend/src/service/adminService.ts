import { api } from "./api";
import type { RoleAssign, RoleCreate, RoleRead, UserAdminRead, UserAdminUpdate } from "../types/user";

const USERS_URL = "/account/admin";
const ROLES_URL = "/account/roles";

export async function getUsers(): Promise<UserAdminRead[]> {
  const response = await api.get<UserAdminRead[]>(`${USERS_URL}/users`);
  return response.data;
}

export async function getUser(userId: number): Promise<UserAdminRead> {
  const response = await api.get<UserAdminRead>(`${USERS_URL}/user/${userId}`);
  return response.data;
}

export async function updateUser(userId: number, data: UserAdminUpdate): Promise<UserAdminRead> {
  const response = await api.patch<UserAdminRead>(`${USERS_URL}/user/${userId}`, data);
  return response.data;
}

export async function deleteUser(userId: number): Promise<void> {
  await api.delete(`${USERS_URL}/user/${userId}`);
}

export async function getRoles(): Promise<RoleRead[]> {
  const response = await api.get<RoleRead[]>(ROLES_URL);
  return response.data;
}

export async function createRole(data: RoleCreate): Promise<RoleRead> {
  const response = await api.post<RoleRead>(ROLES_URL, data);
  return response.data;
}

export async function deleteRole(roleId: number): Promise<void> {
  await api.delete(`${ROLES_URL}/${roleId}`);
}

export async function assignRole(data: RoleAssign): Promise<void> {
  await api.post(`${ROLES_URL}/assign`, data);
}

export async function removeRole(data: RoleAssign): Promise<void> {
  await api.delete(`${ROLES_URL}/assign`, { data });
}
