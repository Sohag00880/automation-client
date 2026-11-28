const API_URL = process.env.NEXT_PUBLIC_API_URL ?? "/api";

export function browserStreamUrl(accountId: string) {
  const url = new URL(`${API_URL.replace(/\/$/, "")}/browser-stream`, window.location.origin);
  url.protocol = url.protocol === "https:" ? "wss:" : "ws:";
  url.searchParams.set("accountId", accountId);
  return url.toString();
}

export class ApiError extends Error {
  constructor(message: string, public status: number) { super(message); }
}

export async function apiFetch<T>(path: string, options?: RequestInit): Promise<T> {
  const response = await fetch(`${API_URL}/${path.replace(/^\/+/, "")}`, {
    ...options,
    credentials: "include",
    cache: "no-store",
    headers: { ...(options?.body ? { "Content-Type": "application/json" } : {}), ...options?.headers },
  });
  if (!response.ok) {
    const body = await response.json().catch(() => null);
    throw new ApiError(body?.message ?? `API request failed (${response.status})`, response.status);
  }
  return response.json() as Promise<T>;
}
