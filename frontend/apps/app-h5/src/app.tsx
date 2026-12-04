import type { ReactNode } from 'react';
import { Provider } from 'react-redux';
import { hydrateAuth } from './auth/session';
import { store } from './store';
import './global.less';

export function rootContainer(container: ReactNode) {
  return <Provider store={store}>{container}</Provider>;
}

export async function render(oldRender: () => void) {
  await hydrateAuth(store.dispatch);
  oldRender();
}
