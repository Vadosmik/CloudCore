import type { AccessTokenPayload } from "../types/user";

export function getTokenPayload(): AccessTokenPayload | null {
  const token = localStorage.getItem("access_token");
  if (!token) return null;
  try {
    const base64 = token.split(".")[1].replace(/-/g, "+").replace(/_/g, "/");
    return JSON.parse(atob(base64)) as AccessTokenPayload;
  } catch {
    return null;
  }
}
