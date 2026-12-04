declare module '*.css';
declare module '*.less';
declare module '*.png';
declare module '*.jpg';
declare module '*.svg';

declare namespace NodeJS {
  interface ProcessEnv {
    UMI_APP_API_BASE_URL?: string;
    UMI_APP_MEDIA_BASE_URL?: string;
  }
}
