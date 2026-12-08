# FinGuard GBA — Cloudflare Worker Anti-Abuse SCNet Gateway

为让香港数码港评审在**无需自备 API Key** 的情况下直接体验真实 SCNet.AI 多智能体推理（含 `GLM-5.2` `reasoning_content` 思考链），本网关部署在 Cloudflare Workers 免费额度上，提供五重防盗刷护栏：
1. **Origin 锁定**：仅允许 `https://dgh19981102-max.github.io` 与本地 `localhost:5173` / `127.0.0.1:4173` 调用；
2. **评审隐藏口令门禁（`X-Demo-Passcode`）**：必须与 Worker Secret `DEMO_PASSCODE` 匹配；公开页面默认走零 Key 沙盒，唯有通过评审专属链接 `?judge=<PASSCODE>` 自动激活（且立刻从浏览器地址栏洗掉口令）；
3. **赛后自动关停时间锁**：UTC `2027-03-31T23:59:59Z` 后自动返回 `410 Gone`，杜绝长期公网暴露；
4. **预算封顶 + 模型白名单 + KV 全局日限流**：搭配 SCNet 后台 **仅授权 `GLM-5.2`、`DeepSeek-V4.1-Flash-1017`、`Qwen3.8-Flash` 3 个高性价比模型**的独立可撤销子 Key，叠加 Workers KV **每日全局硬熔断 ≤ 120 次**、`max_tokens` ≤ 3600、请求体 ≤ 24 KB、单 IP 每小时 ≤ 30 次；
5. **密钥零落地**：前端源码、文档与 Git 仓库完全不包含 `SCNET_API_KEY` 与 `DEMO_PASSCODE`。

## 四步极速部署

```powershell
cd D:\Downloads\competitions_202612\china_agent_tianchi\finguard-gba\cloudflare-worker

# 1. 登录 Cloudflare（免费账号即可）
npx wrangler login

# 2. 写入 SCNet 演示专用 US$5 限额子 Key 与评委专属口令
npx wrangler secret put SCNET_API_KEY
npx wrangler secret put DEMO_PASSCODE

# 3. 发布上线，复制返回的 *.workers.dev 地址填入 maasClient.ts 中的 DEFAULT_CF_GATEWAY_URL
npx wrangler deploy

# 4. 评审使用专属链接即可零配置激活实时网关（不会泄露口令到 localStorage 或截屏地址栏）：
#    https://dgh19981102-max.github.io/finguard-gba/?judge=<PASSCODE>
```
