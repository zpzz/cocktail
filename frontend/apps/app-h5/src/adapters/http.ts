import type {
  ApiEnvelope,
  HttpClient,
  HttpClientOptions,
  MultipartFilePart,
  QueryParams,
  SseEventHandler,
  StreamOptions,
  TokenResponse,
} from '@cocktail/shared';
import { API_PATHS, readSseStream } from '@cocktail/shared';

function toQuery(params?: QueryParams): string {
  if (!params) {
    return '';
  }
  const search = new URLSearchParams();
  for (const [key, value] of Object.entries(params)) {
    if (value !== undefined && value !== '') {
      search.set(key, String(value));
    }
  }
  const qs = search.toString();
  return qs ? `?${qs}` : '';
}

function authHeaders(options?: HttpClientOptions): Record<string, string> {
  const token = options?.getAccessToken?.();
  return token ? { Authorization: `Bearer ${token}` } : {};
}

function shouldSkipAuthRetry(path: string): boolean {
  return (
    path.startsWith(API_PATHS.authLogin) ||
    path.startsWith(API_PATHS.authRegister) ||
    path.startsWith(API_PATHS.authWechat) ||
    path.startsWith(API_PATHS.authRefresh) ||
    path.startsWith(API_PATHS.authLogout) ||
    path.startsWith(API_PATHS.authProfile) ||
    path.startsWith(API_PATHS.authAvatar)
  );
}

export function createFetchHttpClient(
  baseUrl: string,
  options: HttpClientOptions = {},
): HttpClient {
  let refreshInFlight: Promise<boolean> | null = null;

  async function refreshAccessToken(): Promise<boolean> {
    if (refreshInFlight) {
      return refreshInFlight;
    }
    refreshInFlight = (async () => {
      const refreshToken = options.getRefreshToken?.();
      if (!refreshToken) {
        await options.onAuthFailure?.();
        return false;
      }
      try {
        const response = await fetch(`${baseUrl}${API_PATHS.authRefresh}`, {
          method: 'POST',
          headers: {
            Accept: 'application/json',
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({ refreshToken }),
        });
        let envelope: ApiEnvelope<TokenResponse> | null = null;
        try {
          envelope = (await response.json()) as ApiEnvelope<TokenResponse>;
        } catch {
          // non-JSON
        }
        const data = envelope?.data;
        if (
          !response.ok ||
          !envelope?.success ||
          !data?.accessToken ||
          !data?.refreshToken
        ) {
          if (response.status === 401 || response.status === 403) {
            await options.onAuthFailure?.();
          }
          return false;
        }
        await options.onTokensRefreshed?.({
          accessToken: data.accessToken,
          refreshToken: data.refreshToken,
        });
        return true;
      } catch {
        return false;
      }
    })().finally(() => {
      refreshInFlight = null;
    });
    return refreshInFlight;
  }

  async function parseJson<T>(response: Response, path: string): Promise<T> {
    let envelope: ApiEnvelope<T> | null = null;
    try {
      envelope = (await response.json()) as ApiEnvelope<T>;
    } catch {
      // non-JSON
    }

    if (!response.ok) {
      throw new Error(envelope?.message || `HTTP ${response.status} ${path}`);
    }

    if (envelope && typeof envelope.success === 'boolean') {
      if (!envelope.success) {
        throw new Error(envelope.message || envelope.code || '请求失败');
      }
      return envelope.data;
    }

    return envelope as unknown as T;
  }

  async function requestJson<T>(
    path: string,
    init?: RequestInit,
    retried = false,
  ): Promise<T> {
    const response = await fetch(`${baseUrl}${path}`, {
      ...init,
      headers: {
        Accept: 'application/json',
        'Content-Type': 'application/json',
        ...authHeaders(options),
        ...init?.headers,
      },
    });

    if (
      (response.status === 401 || response.status === 403) &&
      !retried &&
      !shouldSkipAuthRetry(path)
    ) {
      const refreshed = await refreshAccessToken();
      if (refreshed) {
        return requestJson<T>(path, init, true);
      }
      const reauthed = await options.tryReauthenticate?.();
      if (reauthed) {
        return requestJson<T>(path, init, true);
      }
    }

    return parseJson<T>(response, path);
  }

  async function uploadMultipart<T>(
    path: string,
    fieldName: string,
    file: MultipartFilePart,
    retried = false,
  ): Promise<T> {
    const form = new FormData();
    // H5：uri 可以是 blob: / object URL，或由 File 构造
    const blob = await fetch(file.uri).then((r) => r.blob());
    form.append(fieldName, blob, file.name || 'file.jpg');

    const response = await fetch(`${baseUrl}${path}`, {
      method: 'POST',
      headers: {
        Accept: 'application/json',
        ...authHeaders(options),
      },
      body: form,
    });

    if (
      (response.status === 401 || response.status === 403) &&
      !retried &&
      !shouldSkipAuthRetry(path)
    ) {
      const refreshed = await refreshAccessToken();
      if (refreshed) {
        return uploadMultipart<T>(path, fieldName, file, true);
      }
      const reauthed = await options.tryReauthenticate?.();
      if (reauthed) {
        return uploadMultipart<T>(path, fieldName, file, true);
      }
    }

    return parseJson<T>(response, path);
  }

  async function streamSse(
    path: string,
    body: unknown,
    onEvent: SseEventHandler,
    streamOptions?: StreamOptions,
    retried = false,
  ): Promise<void> {
    const response = await fetch(`${baseUrl}${path}`, {
      method: 'POST',
      headers: {
        Accept: 'text/event-stream',
        'Content-Type': 'application/json',
        ...authHeaders(options),
      },
      body: JSON.stringify(body),
      signal: streamOptions?.signal,
    });

    if (
      (response.status === 401 || response.status === 403) &&
      !retried &&
      !shouldSkipAuthRetry(path)
    ) {
      const refreshed = await refreshAccessToken();
      if (refreshed) {
        return streamSse(path, body, onEvent, streamOptions, true);
      }
      const reauthed = await options.tryReauthenticate?.();
      if (reauthed) {
        return streamSse(path, body, onEvent, streamOptions, true);
      }
    }

    if (!response.ok) {
      throw new Error(await sseErrorMessage(response, path));
    }
    if (!response.body) {
      throw new Error('当前环境不支持流式响应');
    }
    await readSseStream(response.body, onEvent);
  }

  return {
    get<T>(path: string, params?: QueryParams) {
      return requestJson<T>(`${path}${toQuery(params)}`);
    },
    post<T>(path: string, body?: unknown) {
      return requestJson<T>(path, {
        method: 'POST',
        body: body === undefined ? undefined : JSON.stringify(body),
      });
    },
    put<T>(path: string, body?: unknown) {
      return requestJson<T>(path, {
        method: 'PUT',
        body: body === undefined ? undefined : JSON.stringify(body),
      });
    },
    patch<T>(path: string, body?: unknown) {
      return requestJson<T>(path, {
        method: 'PATCH',
        body: body === undefined ? undefined : JSON.stringify(body),
      });
    },
    delete<T>(path: string) {
      return requestJson<T>(path, { method: 'DELETE' });
    },
    postMultipart<T>(path: string, fieldName: string, file: MultipartFilePart) {
      return uploadMultipart<T>(path, fieldName, file);
    },
    postSse(path, body, onEvent, streamOptions) {
      return streamSse(path, body, onEvent, streamOptions);
    },
  };
}

async function sseErrorMessage(response: Response, path: string): Promise<string> {
  try {
    const data = (await response.json()) as Partial<ApiEnvelope<unknown>>;
    if (data.message) {
      return data.message;
    }
  } catch {
    // ignore
  }
  return `HTTP ${response.status} ${path}`;
}
