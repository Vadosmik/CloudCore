import { api } from "./api";
import type { UserCreate, Token, UserLogin, UserMeRead } from "../types/user";

const AUTH_URL = "/account/auth";

// === login ===
export async function login(data: UserLogin): Promise<Token> {
  const response = await api.post<Token>(`${AUTH_URL}/login`, data, { withCredentials: true });
  return response.data;
}

// === register ===
export async function register(data: UserCreate): Promise<UserMeRead> {
  const response = await api.post<UserMeRead>(`${AUTH_URL}/register`, data);
  return response.data;
}

// === logout ===
export async function logout(): Promise<void> {
  try {
    await api.post(`${AUTH_URL}/logout`, null, { withCredentials: true });
  } finally {
    localStorage.removeItem("access_token");
  }
}
