export class ApiError extends Error {
  status: number;
  data: Record<string, unknown>;

  constructor(message: string, status: number, data: Record<string, unknown> = {}) {
    super(message);
    this.status = status;
    this.data = data;
  }
}

let adminBearerToken: string | null = null;

export function setAdminBearerToken(token: string | null): void {
  adminBearerToken = token && token.trim() ? token.trim() : null;
}

export function getAdminBearerToken(): string | null {
  return adminBearerToken;
}

export async function apiFetch<T>(
  path: string,
  options: RequestInit & { json?: unknown } = {}
): Promise<T> {
  const headers = new Headers(options.headers || {});
  headers.set('X-Requested-With', 'BookCraftStudio');

  if (path.startsWith('/api/admin') && adminBearerToken && !headers.has('Authorization')) {
    headers.set('Authorization', `Bearer ${adminBearerToken}`);
  }

  let body = options.body;
  if (options.json !== undefined) {
    headers.set('Content-Type', 'application/json');
    body = JSON.stringify(options.json);
  }

  const res = await fetch(path, {
    ...options,
    headers,
    body,
    credentials: 'include',
  });

  const data = (await res.json().catch(() => ({}))) as Record<string, unknown>;
  if (!res.ok) {
    if (
      res.status === 401 &&
      path.startsWith('/api/admin') &&
      !path.startsWith('/api/admin/auth/request-otp') &&
      !path.startsWith('/api/admin/auth/verify-otp')
    ) {
      adminBearerToken = null;
    }
    throw new ApiError(
      String(data.error || `Request failed with status ${res.status}`),
      res.status,
      data
    );
  }
  return data as T;
}
