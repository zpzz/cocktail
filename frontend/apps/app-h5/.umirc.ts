import { defineConfig } from '@umijs/max';
import path from 'path';

const apiTarget = process.env.H5_API_PROXY_TARGET || 'http://127.0.0.1:8080';
const mediaTarget = process.env.H5_MEDIA_PROXY_TARGET || 'http://127.0.0.1:8000';

export default defineConfig({
  title: '酒方',
  npmClient: 'pnpm',
  hash: true,
  history: { type: 'hash' },
  // H5 移动端视口
  metas: [
    {
      name: 'viewport',
      content:
        'width=device-width, initial-scale=1, maximum-scale=1, user-scalable=no, viewport-fit=cover',
    },
    { name: 'theme-color', content: '#111111' },
  ],
  // 业务逻辑走 shared，不启用 Max 默认 layout/request
  antd: false,
  access: {},
  model: {},
  initialState: {},
  request: false,
  // 关掉 Pro 布局；页面外壳只用 src/layouts/index.tsx（避免 routes 再包一层导致双 TabBar）
  layout: false,
  locale: false,
  monorepoRedirect: {},
  alias: {
    '@cocktail/shared': path.resolve(__dirname, '../../packages/shared/src'),
  },
  define: {
    'process.env.UMI_APP_API_BASE_URL': process.env.UMI_APP_API_BASE_URL || '',
    'process.env.UMI_APP_MEDIA_BASE_URL': process.env.UMI_APP_MEDIA_BASE_URL || '',
  },
  proxy: {
    '/api/media': {
      target: mediaTarget,
      changeOrigin: true,
    },
    '/ws': {
      target: apiTarget,
      changeOrigin: true,
      ws: true,
    },
    '/api': {
      target: apiTarget,
      changeOrigin: true,
    },
  },
  // 约定由 src/layouts/index.tsx 作为全局布局；auth 关闭布局
  routes: [
    { path: '/', redirect: '/home' },
    { path: '/home', component: '@/pages/home' },
    { path: '/workbench', component: '@/pages/workbench' },
    { path: '/cabinet', component: '@/pages/cabinet' },
    { path: '/profile', component: '@/pages/profile' },
    { path: '/auth', component: '@/pages/auth', layout: false },
    { path: '/chat', component: '@/pages/chat' },
    { path: '/customs', component: '@/pages/customs' },
    { path: '/menus', component: '@/pages/menus' },
    { path: '/recipe-detail', component: '@/pages/recipe-detail' },
    { path: '/games', component: '@/pages/games' },
    { path: '/games/turtle-soup', component: '@/pages/games/turtle-soup' },
    { path: '/games/turtle-soup/play', component: '@/pages/games/turtle-soup/play' },
    { path: '/games/dice', component: '@/pages/games/dice' },
    { path: '/drawguess', component: '@/pages/drawguess' },
    { path: '/drawguess/room', component: '@/pages/drawguess/room' },
  ],
  esbuildMinifyIIFE: true,
});
