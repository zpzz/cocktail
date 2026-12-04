import {
  API_PATHS,
  authHydrated,
  signedOut,
  type ApiEnvelope,
  type TokenResponse,
} from '@cocktail/shared';
import { apiBaseUrl, authService } from '../api';
import type { AppDispatch } from '../store';
import {
  clearPersistedAuth,
  loadPersistedAuth,
  savePersistedAuth,
  type PersistedAuth,
} from './storage';

let hydrateInFlight: Promise<void> | null = null;

async function refreshTokensRaw(refreshToken: string): Promise<TokenResponse> {
  const response = await fetch(`${apiBaseUrl}${API_PATHS.authRefresh}`, {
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
    throw new Error(envelope?.message || '刷新令牌失败');
  }
  return data;
}

async function doHydrate(dispatch: AppDispatch): Promise<void> {
  try {
    const saved = await loadPersistedAuth();
    if (!saved) {
      dispatch(
        authHydrated({
          accessToken: null,
          refreshToken: null,
          username: null,
          nickname: null,
          avatarUrl: null,
        }),
      );
      return;
    }

    try {
      const tokens = await refreshTokensRaw(saved.refreshToken);
      const session: PersistedAuth = {
        accessToken: tokens.accessToken,
        refreshToken: tokens.refreshToken,
        username: tokens.username || saved.username,
        nickname: tokens.nickname || saved.nickname,
        avatarUrl: tokens.avatarUrl ?? saved.avatarUrl ?? null,
      };
      await savePersistedAuth(session);
      dispatch(authHydrated(session));
      return;
    } catch {
      dispatch(
        authHydrated({
          accessToken: saved.accessToken,
          refreshToken: saved.refreshToken,
          username: saved.username,
          nickname: saved.nickname,
          avatarUrl: saved.avatarUrl ?? null,
        }),
      );
      return;
    }
  } catch {
    // ignore
  }
  dispatch(
    authHydrated({
      accessToken: null,
      refreshToken: null,
      username: null,
      nickname: null,
      avatarUrl: null,
    }),
  );
}

export async function hydrateAuth(dispatch: AppDispatch) {
  if (hydrateInFlight) {
    return hydrateInFlight;
  }
  hydrateInFlight = doHydrate(dispatch).finally(() => {
    hydrateInFlight = null;
  });
  return hydrateInFlight;
}

export async function performSignOut(dispatch: AppDispatch) {
  try {
    await authService.logout();
  } catch {
    // local logout
  }
  await clearPersistedAuth();
  dispatch(signedOut());
}
