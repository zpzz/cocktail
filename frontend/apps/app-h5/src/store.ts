import { createAppStore } from '@cocktail/shared';

export const store = createAppStore();
export type AppDispatch = typeof store.dispatch;
export type RootState = ReturnType<typeof store.getState>;
