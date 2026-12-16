# azurlanebob/vue-web

**中世紀劍與魔法 RPG 多 NPC 動態場景聊天室（Vue 3 + TypeScript + Vite，部署於 Cloudflare Pages）**

## 核心功能

- **嚴格單一 Google 登入門禁 (`/`)**：採用官方 **Google Identity Services (GIS)** 驗證，未登入無法進入冒險大廳（Vue Router 路由守衛保護）。
- **中世紀奇幻 RPG 世界觀**：支援選擇冒險者 **種族**（人類 / 精靈 / 矮人 / 獸人）與 **職業**（劍士 / 魔導師 / 遊俠 / 聖騎士）。
- **多 NPC 動態場景即時串流 (`/tavern`)**：
  - 直連 `azurlanebob/go-chat` WebSocket (`wss://ws-uat.azurlane.uk/ws/{roomId}`)
  - 獨立呈現 **場景旁白 (`narrator`)**、**多位 NPC 輪流打字機串流 (`npc`)** 與 **玩家發言 (`user`)**
  - 右側導演控制面板可一鍵切換天氣（如「微風轉涼」、「雷鳴暴雨」）、時間與地點，即時觸發旁白描寫與 NPC 互動反應
  - 內建 **Laravel Swoole vs Go** 雙引擎歷史訊息載入切換與延遲顯示
  - 繁中輸入法安全送出（IME-safe `Enter` 處理，避免選字誤送）

## 容器化開發（本機零安裝 Node.js）

```bash
cp .env.example .env.local
# 填入 VITE_GOOGLE_CLIENT_ID
docker compose up
# 開啟 http://localhost:5173
```

## Cloudflare Pages 部署設定

- **Repository**：`azurlanebob/vue-web`
- **Build command**：`npm run build`
- **Build output directory**：`dist`
- **Environment variables**：設定 `VITE_GOOGLE_CLIENT_ID`、`VITE_API_BASE_URL`、`VITE_WS_BASE_URL`
- **Custom domains**：`app-uat.azurlane.uk`（預發）/ `app.azurlane.uk`（正式）
