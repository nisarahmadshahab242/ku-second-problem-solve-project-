// Shared API HTTP client. Returns the full parsed body so callers can
// access both `data` and pagination `meta`.

const API_URL = "/api/v1";
const TOKEN_KEY = "pms_access_token";

export interface TableMeta {
  page: number;
  pageSize: number;
  total: number;
  totalPages?: number;
}

export interface TableParams {
  page?: number;
  pageSize?: number;
  q?: string;
  sortBy?: string;
  sortDir?: "asc" | "desc";
  [key: string]: string | number | boolean | undefined;
}

export interface PagedResult<T> {
  data: T[];
  meta: TableMeta;
}

export function buildQuery(params?: TableParams): string {
  if (!params) return "";
  const sp = new URLSearchParams();
  for (const [key, value] of Object.entries(params)) {
    if (value !== undefined && value !== null && value !== "") {
      sp.append(key, String(value));
    }
  }
  const s = sp.toString();
  return s ? `?${s}` : "";
}

export async function apiRequest(path: string, init: RequestInit = {}): Promise<any> {
  const token = sessionStorage.getItem(TOKEN_KEY);
  const headers: Record<string, string> = {
    Accept: "application/json",
    ...(init.headers as Record<string, string> || {}),
  };
  if (token) headers.Authorization = `Bearer ${token}`;
  if (init.body && !(init.body instanceof FormData)) headers["Content-Type"] = "application/json";

  const res = await fetch(`${API_URL}${path}`, { ...init, headers });
  if (res.status === 204) return null;
  const body = await res.json().catch(() => ({}));
  if (!res.ok) {
    const message =
      body?.error?.message ||
      (body?.errors ? Object.values(body.errors).flat().join(" ") : null) ||
      `API request failed: ${res.status}`;
    const err = new Error(message) as Error & { status?: number; body?: any };
    err.status = res.status;
    err.body = body;
    throw err;
  }
  return body;
}

/** Convenience: returns only `body.data` (legacy behaviour). */
export async function apiData(path: string, init: RequestInit = {}): Promise<any> {
  const body = await apiRequest(path, init);
  return body?.data ?? body;
}

/** Fetch a paginated table endpoint: returns { data, meta }. */
export async function apiPaged<T = any>(path: string, params?: TableParams): Promise<PagedResult<T>> {
  const body = await apiRequest(`${path}${buildQuery(params)}`);
  const data = Array.isArray(body?.data) ? body.data : body?.data?.data ?? [];
  const meta = body?.meta ?? {
    page: params?.page ?? 1,
    pageSize: params?.pageSize ?? data.length,
    total: data.length,
    totalPages: 1,
  };
  return { data, meta };
}
