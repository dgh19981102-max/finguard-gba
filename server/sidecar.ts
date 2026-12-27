/**
 * FinGuard GBA Enterprise Sidecar — Standalone Release Gate REST API + Real MCP JSON-RPC 2.0 Server
 *
 * Usage:
 *   1. HTTP Sidecar mode (GitLab CI / GitHub Actions / ServiceNow / Banking Core):
 *        node server/dist/sidecar.mjs
 *        (PORT=8787: GET /health, POST /v1/gate/evaluate, POST /v1/pii/sanitize, POST /mcp)
 *   2. Stdio MCP Server mode (Claude Desktop / Cursor / Windsurf / IDE Agents):
 *        node server/dist/sidecar.mjs --stdio
 */
import http from 'node:http';
import path from 'node:path';
import readline from 'node:readline';
import { fileURLToPath } from 'node:url';
import { sanitizePiiForEgress } from '../src/engine/piiFirewall.ts';
import { MCP_TOOL_CATALOG } from '../src/engine/mcpDispatcher.ts';
import {
  evaluateReleaseGatePayload,
  handleMcpJsonRpc,
  SIDECAR_SERVER_INFO,
} from '../src/engine/sidecarCore.ts';

export { evaluateReleaseGatePayload, handleMcpJsonRpc, SIDECAR_SERVER_INFO };

function sendJson(res: http.ServerResponse, status: number, body: unknown) {
  const json = JSON.stringify(body, null, 2);
  res.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'X-FinGuard-Service': `${SIDECAR_SERVER_INFO.name}/${SIDECAR_SERVER_INFO.version}`,
  });
  res.end(json);
}

async function readJsonBody(req: http.IncomingMessage): Promise<Record<string, unknown>> {
  const chunks: Buffer[] = [];
  let total = 0;
  for await (const chunk of req) {
    const buf = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk);
    total += buf.length;
    if (total > 256 * 1024) {
      throw new Error('Payload exceeds 256 KB limit');
    }
    chunks.push(buf);
  }
  const text = Buffer.concat(chunks).toString('utf8').trim();
  return text ? (JSON.parse(text) as Record<string, unknown>) : {};
}

function startStdioMcpServer() {
  const rl = readline.createInterface({ input: process.stdin, crlfDelay: Infinity });
  rl.on('line', async (line: string) => {
    const trimmed = line.trim();
    if (!trimmed) return;
    try {
      const reqObj = JSON.parse(trimmed) as Record<string, unknown>;
      const resp = await handleMcpJsonRpc(reqObj);
      if (resp) {
        process.stdout.write(`${JSON.stringify(resp)}\n`);
      }
    } catch (err) {
      process.stdout.write(
        `${JSON.stringify({
          jsonrpc: '2.0',
          id: null,
          error: { code: -32700, message: err instanceof Error ? err.message : 'Parse error' },
        })}\n`
      );
    }
  });
}

function startHttpSidecarServer() {
  const host = process.env.HOST || '127.0.0.1';
  const port = Number(process.env.PORT || 8787);
  const authToken = (process.env.FINGUARD_GATE_TOKEN || '').trim();

  const server = http.createServer(async (req, res) => {
    const urlPath = (req.url || '/').split('?')[0];
    if (req.method === 'GET' && urlPath === '/health') {
      return sendJson(res, 200, {
        ok: true,
        service: SIDECAR_SERVER_INFO.name,
        version: SIDECAR_SERVER_INFO.version,
        mode: 'zero-egress-sidecar',
        toolsCount: MCP_TOOL_CATALOG.length,
        timestamp: new Date().toISOString(),
      });
    }

    if (authToken) {
      const incoming = (req.headers.authorization || '').replace(/^Bearer\s+/i, '').trim();
      if (incoming !== authToken) {
        return sendJson(res, 401, { error: 'Unauthorized: invalid FINGUARD_GATE_TOKEN' });
      }
    }

    if (req.method === 'POST' && urlPath === '/v1/gate/evaluate') {
      try {
        const body = await readJsonBody(req);
        const result = evaluateReleaseGatePayload(body);
        return sendJson(res, 200, result);
      } catch (err) {
        return sendJson(res, 400, { error: err instanceof Error ? err.message : 'Invalid request' });
      }
    }

    if (req.method === 'POST' && urlPath === '/v1/pii/sanitize') {
      try {
        const body = await readJsonBody(req);
        const sanitized = sanitizePiiForEgress(String(body.text || ''));
        return sendJson(res, 200, sanitized);
      } catch (err) {
        return sendJson(res, 400, { error: err instanceof Error ? err.message : 'Invalid request' });
      }
    }

    if (req.method === 'POST' && urlPath === '/mcp') {
      try {
        const body = await readJsonBody(req);
        const resp = await handleMcpJsonRpc(body);
        return sendJson(res, 200, resp ?? { jsonrpc: '2.0', result: 'accepted' });
      } catch (err) {
        return sendJson(res, 400, {
          jsonrpc: '2.0',
          id: null,
          error: { code: -32700, message: err instanceof Error ? err.message : 'Invalid JSON-RPC body' },
        });
      }
    }

    return sendJson(res, 404, {
      error: 'Not found',
      endpoints: ['GET /health', 'POST /v1/gate/evaluate', 'POST /v1/pii/sanitize', 'POST /mcp'],
    });
  });

  server.listen(port, host, () => {
    console.log(
      `[FinGuard Sidecar v${SIDECAR_SERVER_INFO.version}] Listening on http://${host}:${port} (REST Gate + MCP JSON-RPC 2.0)`
    );
  });
}

function isDirectMainExecution(): boolean {
  if (process.env.VITEST || process.argv.includes('--library-only')) return false;
  const entry = process.argv[1];
  if (!entry) return false;
  try {
    return path.resolve(entry) === path.resolve(fileURLToPath(import.meta.url));
  } catch {
    return false;
  }
}

if (isDirectMainExecution()) {
  if (process.argv.includes('--stdio')) {
    startStdioMcpServer();
  } else {
    startHttpSidecarServer();
  }
}
