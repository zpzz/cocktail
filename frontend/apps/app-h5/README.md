# 酒方 Web H5 `@cocktail/app-h5`

基于 Umi Max 的移动端 H5，视觉与功能对齐 `app-mp`；业务逻辑复用 `@cocktail/shared`。

## 开发

```bash
cd frontend
pnpm install
pnpm h5          # max dev，默认 http://localhost:3000
```

本地默认通过 Umi proxy 转发：

- `/api/*` → Java `http://127.0.0.1:8080`
- `/api/media` → AI `http://127.0.0.1:8000`

可用环境变量覆盖：

```bash
# API 直连（不走 proxy）时设置
UMI_APP_API_BASE_URL=http://192.168.x.x:8080
UMI_APP_MEDIA_BASE_URL=http://192.168.x.x:8000

# 或只改 proxy 目标
H5_API_PROXY_TARGET=http://192.168.x.x:8080
H5_MEDIA_PROXY_TARGET=http://192.168.x.x:8000
```

## 构建

```bash
pnpm h5:build
```

产物在 `apps/app-h5/dist/`。

## 结构

```text
src/
  adapters/   # fetch HttpClient、媒体 URL
  auth/       # localStorage + hydrate + 登录闸门
  components/ # TabBar / LoginPrompt / PageHeader
  layouts/    # 主布局 + 底栏
  pages/      # 首页 / 工作台 / 酒柜 / 我的 / 登录 / 聊天 / 特调 / 酒单 / 详情
```

## 说明

- 登录使用用户名密码（与 app-mp 账号体系同一套 API）；微信网页授权可后续接入。
- SSE 使用浏览器 `fetch` + shared 的 `readSseStream`。
- Hash 路由，便于静态部署。
