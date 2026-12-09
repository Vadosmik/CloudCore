import { api } from "./api";
import type { Resource } from "../types/resources";

const URL = "/api/resources";

export async function getResources(): Promise<Resource[]> {
  const response = await api.get<Resource[]>(`${URL}`);
  return response.data;
}

export async function deleteResource(resourceId: number): Promise<void> {
  await api.delete(`${URL}/${resourceId}`);
}
