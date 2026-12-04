import {
  createAuthService,
  createCabinetService,
  createChatService,
  createCustomService,
  createHomeService,
  createIngredientService,
  createMenuService,
  createRecipeService,
  createWorkbenchService,
  signedOut,
  tokensRefreshed,
} from '@cocktail/shared';
import { resolveApiBaseUrl } from './adapters/apiBase';
import { createFetchHttpClient } from './adapters/http';
import { openLoginPrompt } from './auth/loginGate';
import { clearPersistedAuth, savePersistedAuth } from './auth/storage';
import { store } from './store';

export const apiBaseUrl = resolveApiBaseUrl();

export const http = createFetchHttpClient(apiBaseUrl, {
  getAccessToken: () => store.getState().auth.accessToken,
  getRefreshToken: () => store.getState().auth.refreshToken,
  onTokensRefreshed: async ({ accessToken, refreshToken }) => {
    const { username, nickname, avatarUrl } = store.getState().auth;
    store.dispatch(tokensRefreshed({ accessToken, refreshToken }));
    if (username) {
      await savePersistedAuth({
        accessToken,
        refreshToken,
        username,
        nickname: nickname || username,
        avatarUrl: avatarUrl ?? null,
      });
    }
  },
  onAuthFailure: async () => {
    await clearPersistedAuth();
    store.dispatch(signedOut());
  },
  tryReauthenticate: () => openLoginPrompt(),
});

export const authService = createAuthService(http);
export const chatService = createChatService(http);
export const cabinetService = createCabinetService(http);
export const ingredientService = createIngredientService(http);
export const menuService = createMenuService(http);
export const recipeService = createRecipeService(http);
export const homeService = createHomeService(http);
export const workbenchService = createWorkbenchService(http);
export const customService = createCustomService(http);
