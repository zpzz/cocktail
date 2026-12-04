/**
 * 接口基址：
 * - 开发默认空串，走 Umi proxy（同源 /api）
 * - 生产/直连可通过 UMI_APP_* 环境变量注入
 */

function trimSlash(url: string) {
  return url.replace(/\/$/, '');
}

/** Java 业务 API */
export const API_BASE_URL = trimSlash(
  process.env.UMI_APP_API_BASE_URL || '',
);

/** AI 媒体代理（配方图 /api/media） */
export const MEDIA_BASE_URL = trimSlash(
  process.env.UMI_APP_MEDIA_BASE_URL || '',
);
