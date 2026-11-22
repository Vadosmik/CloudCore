import { api } from "./api";
import type {
  Dashboard,
  DashboardListItem,
  CreateDashboardDTO,
  UpdateDashboardDTO,
} from "../types/dashboards";
import type { ChartLayoutItem } from "../types/charts";

const URL = "/api/dashboards";

export async function getDashboards(): Promise<DashboardListItem[]> {
  const response = await api.get<DashboardListItem[]>(`${URL}`);
  return response.data;
}

export async function getDashboardById(dashboardId: string): Promise<Dashboard> {
  const response = await api.get<Dashboard>(`${URL}/${dashboardId}`);
  return response.data;
}

export async function createDashboard(dashboard: CreateDashboardDTO): Promise<Dashboard> {
  const response = await api.post<Dashboard>(`${URL}`, dashboard);
  return response.data;
}

export async function updateDashboard(
  dashboardId: number,
  dashboard: UpdateDashboardDTO,
): Promise<Dashboard> {
  const response = await api.put<Dashboard>(`${URL}/${dashboardId}`, dashboard);
  return response.data;
}

export async function updateDashboardLayout(
  dashboardId: number,
  layout: ChartLayoutItem[],
): Promise<void> {
  await api.put(`${URL}/${dashboardId}/layout`, layout);
}

export async function deleteDashboard(dashboardId: number): Promise<void> {
  await api.delete(`${URL}/${dashboardId}`);
}
