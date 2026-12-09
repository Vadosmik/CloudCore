import { api } from "./api";
import type { PasswordUpdate, UserMeRead, UserUpdate } from "../types/user";

const USERS_URL = "/account/users";

export async function getMyProfile(): Promise<UserMeRead> {
  const response = await api.get<UserMeRead>(`${USERS_URL}/me`);
  return response.data;
}

export async function updateMyProfile(data: UserUpdate): Promise<UserMeRead> {
  const response = await api.patch<UserMeRead>(`${USERS_URL}/me`, data);
  return response.data;
}

export async function changeMyPassword(data: PasswordUpdate): Promise<void> {
  await api.patch(`${USERS_URL}/me/password`, data);
}
