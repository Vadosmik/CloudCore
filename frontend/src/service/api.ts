import axios, { AxiosError } from "axios";
import type { InternalAxiosRequestConfig } from "axios";

const baseURL = import.meta.env.VITE_API_URL ?? "";
const TOKEN_KEY = "access_token";
const REFRESH_URL = "/account/auth/refresh";

export const api = axios.create({
  baseURL,
  timeout: 10_000,
});

const authApi = axios.create({
  baseURL,
  timeout: 10_000,
  withCredentials: true,
});

type RetryConfig = InternalAxiosRequestConfig & {
  _retry?: boolean;
  _guest?: boolean;
};

api.interceptors.request.use((config) => {
  const token = localStorage.getItem(TOKEN_KEY);
  if (token && !(config as RetryConfig)._guest) {
    config.headers.Authorization = `Bearer ${token}`;
  }
  return config;
});

let refreshPromise: Promise<string> | null = null;

export function refreshAccessToken(): Promise<string> {
  if (!refreshPromise) {
    refreshPromise = authApi
      .post<{ access_token: string }>(REFRESH_URL)
      .then((response) => {
        localStorage.setItem(TOKEN_KEY, response.data.access_token);
        return response.data.access_token;
      })
      .finally(() => {
        refreshPromise = null;
      });
  }
  return refreshPromise;
}

api.interceptors.response.use(
  (response) => response,
  async (error: AxiosError) => {
    const original = error.config as RetryConfig | undefined;

    const isAuthRequest = original?.url?.includes("/auth/");
    if (error.response?.status !== 401 || !original || original._retry || isAuthRequest) {
      return Promise.reject(error);
    }

    original._retry = true;

    try {
      const token = await refreshAccessToken();
      original.headers.Authorization = `Bearer ${token}`;
      return api(original);
    } catch (refreshError) {
      original._guest = true;
      delete original.headers.Authorization;

      try {
        const response = await api(original);
        localStorage.removeItem(TOKEN_KEY);
        window.dispatchEvent(new Event("auth-changed"));
        return response;
      } catch (guestError) {
        if (axios.isAxiosError(guestError) && guestError.response?.status === 401) {
          window.location.hash = "login";
          return Promise.reject(refreshError);
        }
        return Promise.reject(guestError);
      }
    }
  },
);

export async function ensureSession(): Promise<boolean> {
  if (localStorage.getItem(TOKEN_KEY)) return true;
  try {
    await refreshAccessToken();
    return true;
  } catch {
    return false;
  }
}
