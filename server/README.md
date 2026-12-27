# FinGuard GBA Enterprise Sidecar (REST Release Gate + Real MCP Server)

1-Week Zero-Invasion Bank / FinTech POC Sidecar reusing the exact deterministic 8-domain rule engine, HK/GBA PII Firewall, RegKG Knowledge Graph, and SHA-256 Merkle verifier from `src/engine/`.

## Quick Start (Local Node.js)

```powershell
# Build zero-dependency single-file sidecar bundle
npm run build:sidecar

# 1) Start HTTP Sidecar (REST Release Gate + HTTP MCP JSON-RPC 2.0 on :8787)
npm run start:sidecar

# 2) Or attach directly as a Stdio MCP Server (Claude Desktop / Cursor / IDE Agents)
node server/dist/sidecar.mjs --stdio
```

## Quick Start (Docker Compose)

```bash
docker compose -f server/docker-compose.yml up -d --build
curl http://127.0.0.1:8787/health
```

## Endpoints

- `GET /health` — Readiness & liveness check
- `POST /v1/gate/evaluate` — Evaluates a change request and returns `ALLOW_RELEASE | REQUIRE_FOUR_EYES_REVIEW | LOCK_RELEASE_GATE` + PII redaction report
- `POST /v1/pii/sanitize` — Zero-egress HKID / Bank Acct / HMT Permit / BRN / IBAN masking
- `POST /mcp` — Standard MCP JSON-RPC 2.0 (`initialize`, `tools/list`, `tools/call`) exposing all 5 FinGuard compliance tools
