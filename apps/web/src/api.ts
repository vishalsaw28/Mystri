import type { ApiResponse, User } from "@mystri/shared-types";

const base = (import.meta.env.VITE_API_BASE_URL ?? "") + "/api/v1";
export interface Session {
  user: User;
  accessToken: string;
}
let session: Session | null = null;
let refreshing: Promise<Session> | null = null;

export class ApiError extends Error {
  constructor(
    public status: number,
    message: string
  ) {
    super(message);
  }
}

export function saveSession(value: Session | null) {
  session = value;
  window.dispatchEvent(new CustomEvent("mystri-session", { detail: value?.user ?? null }));
}

export function refresh() {
  if (!refreshing) {
    const previous = session;
    refreshing = api<Session>("/auth/refresh", "POST")
      .then((result) => {
        if (session === previous) saveSession(result);
        return result;
      })
      .catch((error) => {
        if (session === previous && error instanceof ApiError && error.status === 401)
          saveSession(null);
        throw error;
      })
      .finally(() => {
        refreshing = null;
      });
  }
  return refreshing;
}

// Access tokens stay in memory. Simultaneous requests share a single cookie rotation.
async function request(
  path: string,
  method = "GET",
  data?: unknown,
  retry = true
): Promise<Response> {
  const headers = new Headers();
  const authenticated =
    session &&
    !["/auth/refresh", "/auth/logout", "/auth/send-otp", "/auth/verify-otp"].includes(path);
  if (authenticated && session) headers.set("Authorization", "Bearer " + session.accessToken);
  if (data !== undefined)
    headers.set("Content-Type", data instanceof File ? data.type : "application/json");
  const options: RequestInit = { method, credentials: "include", headers };
  if (data !== undefined) options.body = data instanceof File ? data : JSON.stringify(data);
  const original = session;
  const response = await fetch(base + path, options);
  if (response.status === 401 && retry && authenticated && original) {
    if (session === original) await refresh();
    if (session?.user.id === original.user.id) return request(path, method, data, false);
  }
  return response;
}

export async function api<T>(path: string, method = "GET", data?: unknown): Promise<T> {
  const response = await request(path, method, data);
  const payload = (await response.json().catch(() => null)) as ApiResponse<T> | null;
  if (!response.ok || !payload?.success) {
    throw new ApiError(
      response.status,
      payload?.message ?? "Unable to complete this request. Please retry."
    );
  }
  return payload.data;
}

// A private photo needs the same bearer token and refresh handling as JSON requests.
export async function fetchJobPhoto(path: string) {
  const response = await request(path);
  if (!response.ok || response.headers.get("content-type") !== "image/webp") {
    throw new ApiError(response.status, "Photo unavailable. Refresh your jobs and try again.");
  }
  return response.blob();
}
