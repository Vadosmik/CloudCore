import { api } from "./api";
import type { UserAdminRead } from "../types/user";

const USERS_URL = "/account/admin";

export async function getUsers(): Promise<UserAdminRead[]> {
  const response = await api.get<UserAdminRead[]>(`${USERS_URL}/users`);
  return response.data;
}

export async function deleteUser(userId: number): Promise<void> {
  await api.delete(`${USERS_URL}/user/${userId}`);
}

// export async function deleteUser(): Promise<void> {
//   await api.delete(`${USERS_URL}/`);
// }
