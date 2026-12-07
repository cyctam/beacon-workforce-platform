import type { Employee } from "./types";

const API_BASE = (import.meta.env.VITE_API_BASE_URL || "/api").replace(/\/$/, "");

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const headers = new Headers(init?.headers);
  if (!headers.has("Content-Type")) headers.set("Content-Type", "application/json");
  const response = await fetch(`${API_BASE}${path}`, { ...init, headers });
  const payload = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(payload.error || `Request failed (${response.status})`);
  return payload as T;
}

export const api = {
  employees: () => request<{ data: Employee[] }>("/employees"),
  createEmployee: (body: Partial<Employee>) =>
    request<{ data: Employee }>("/employees", { method: "POST", body: JSON.stringify(body) }),
  updateEmployee: (id: number, body: Partial<Employee>) =>
    request<{ data: Employee }>(`/employees/${id}`, { method: "PUT", body: JSON.stringify(body) }),
  deleteEmployee: (id: number) =>
    request<{ message: string }>(`/employees/${id}`, { method: "DELETE" }),
  health: () => request<{ status: string; timestamp: string }>("/health"),
};
