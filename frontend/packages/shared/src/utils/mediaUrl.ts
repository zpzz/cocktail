const DEFAULT_MINIO_BUCKET = 'cocktail-images';

export type ResolveMediaUrlOptions = {
  /** AI 媒体代理基址，如 http://host:8000（无尾斜杠）；H5 同源反代时可为 '' */
  mediaBaseUrl: string;
  minioBucket?: string;
};

/**
 * 将配方/材料/特调配图地址解析为客户端可加载的 URL。
 *
 * 凡是 MinIO 桶内对象（含云端公网 IP），一律改写为 `/api/media/{key}`，
 * 由 AI 服务凭密钥拉取，避免浏览器直连 :9000（安全组常未放行）。
 */
export function resolveMediaUrl(
  url: string | null | undefined,
  options: ResolveMediaUrlOptions,
): string {
  if (!url) {
    return '';
  }
  const mediaBase = options.mediaBaseUrl.replace(/\/$/, '');
  const bucket = options.minioBucket || DEFAULT_MINIO_BUCKET;

  if (url.startsWith('/api/media/')) {
    return mediaBase ? `${mediaBase}${url}` : url;
  }

  try {
    const parsed = new URL(url);
    const marker = `/${bucket}/`;
    const index = parsed.pathname.indexOf(marker);
    if (index < 0) {
      return url;
    }
    const key = parsed.pathname.slice(index + marker.length).replace(/^\/+/, '');
    if (!key) {
      return url;
    }
    const proxied = `/api/media/${key}`;
    return mediaBase ? `${mediaBase}${proxied}` : proxied;
  } catch {
    return url;
  }
}
