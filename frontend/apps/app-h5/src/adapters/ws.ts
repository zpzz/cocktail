import { resolveApiBaseUrl } from './apiBase';

/** 把业务 API 基址转成 WebSocket 地址。 */
export function resolveWsUrl(path: string, query: Record<string, string>): string {
  const apiBase = resolveApiBaseUrl();
  const httpBase = apiBase || window.location.origin;
  const wsBase = httpBase.replace(/^http/i, (m) => (m.toLowerCase() === 'https' ? 'wss' : 'ws'));
  const normalized = path.startsWith('/') ? path : `/${path}`;
  const params = new URLSearchParams(query);
  return `${wsBase}${normalized}?${params.toString()}`;
}
