# 电商详情图生成器 MVP

一个用于生成电商主图、详情长图、宣传海报和社媒图的本地原型。

## 启动

```bash
npm install
npm run dev:api
npm run dev
```

前端地址：http://127.0.0.1:5173

API 地址：http://127.0.0.1:8787

## 接入 OpenAI

复制 `.env.example` 为 `.env`，填入：

```bash
OPENAI_API_KEY=你的 OpenAI API Key
OPENAI_ENABLED=true
OPENAI_TEXT_MODEL=gpt-4.1-mini
PORT=8787
```

当前后端接口 `/api/generate` 会生成电商文案和图像 prompt。真实图片生成可以继续在 `server/index.mjs` 里增加 OpenAI Images 调用，前端已经预留了效果图展示位置。
