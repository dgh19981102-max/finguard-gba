/**
 * Platform-agnostic Release Gate & MCP JSON-RPC 2.0 core shared by:
 *   - Standalone Node/Docker Sidecar (server/sidecar.ts)
 *   - Browser MCP Playground & Vitest verification suite
 */
import { auditFinancialChange } from './complianceEngine.ts';
import { sanitizePiiForEgress } from './piiFirewall.ts';
import { createSeedLedger } from './auditLedger.ts';
import { invokeMcpTool, MCP_TOOL_CATALOG } from './mcpDispatcher.ts';
import { REGULATORY_SOPS } from '../data/regulatorySops.ts';
import type { LedgerEntry, PolicyProfileId } from '../types.ts';

export const SIDECAR_SERVER_INFO = {
  name: 'finguard-gba-compliance-mcp',
  version: '5.5.0',
};

let cachedLedger: LedgerEntry[] = [];

async function ensureLedger(): Promise<LedgerEntry[]> {
  if (cachedLedger.length === 0) {
    cachedLedger = await createSeedLedger();
  }
  return cachedLedger;
}

function toJsonSchema(defaultArgs: Record<string, unknown>) {
  const properties: Record<string, { type: string; description: string }> = {};
  for (const [k, v] of Object.entries(defaultArgs)) {
    const t = typeof v === 'number' ? 'number' : typeof v === 'boolean' ? 'boolean' : 'string';
    properties[k] = { type: t, description: `Parameter ${k}` };
  }
  return {
    type: 'object',
    properties,
  };
}

export async function handleMcpJsonRpc(reqBody: Record<string, unknown>) {
  const id = reqBody.id ?? null;
  const method = String(reqBody.method || '');
  const params = (reqBody.params && typeof reqBody.params === 'object' ? reqBody.params : {}) as Record<
    string,
    unknown
  >;

  if (method === 'initialize') {
    return {
      jsonrpc: '2.0',
      id,
      result: {
        protocolVersion: '2024-11-05',
        capabilities: { tools: {} },
        serverInfo: SIDECAR_SERVER_INFO,
      },
    };
  }

  if (method === 'notifications/initialized') {
    return null;
  }

  if (method === 'tools/list') {
    return {
      jsonrpc: '2.0',
      id,
      result: {
        tools: MCP_TOOL_CATALOG.map((t) => ({
          name: t.name,
          description: `${t.title}: ${t.description}`,
          inputSchema: toJsonSchema(t.defaultArgs),
        })),
      },
    };
  }

  if (method === 'tools/call') {
    const toolName = String(params.name || '');
    const toolArgs = (params.arguments && typeof params.arguments === 'object'
      ? params.arguments
      : {}) as Record<string, unknown>;
    const ledger = await ensureLedger();
    const res = await invokeMcpTool(toolName, toolArgs, ledger);
    return {
      jsonrpc: '2.0',
      id,
      result: {
        isError: !res.ok,
        content: [
          {
            type: 'text',
            text: JSON.stringify(res.result, null, 2),
          },
        ],
        structuredContent: res.result,
        _meta: {
          tool: res.tool,
          latencyMs: res.latencyMs,
        },
      },
    };
  }

  return {
    jsonrpc: '2.0',
    id,
    error: { code: -32601, message: `Unsupported MCP method: ${method}` },
  };
}

export function evaluateReleaseGatePayload(payload: Record<string, unknown>) {
  const startedAt = Date.now();
  const key = String(payload.changeId || payload.key || `GATE-${Date.now().toString(36).toUpperCase()}`);
  const summary = String(payload.summary || payload.system || 'Enterprise Release Gate Request');
  const description = String(payload.description || payload.payload || '');
  const priority = String(payload.priority || 'High');
  const profileRaw = String(payload.policyProfile || 'standard');
  const policyProfile: PolicyProfileId =
    profileRaw === 'strict' || profileRaw === 'advisory' ? profileRaw : 'standard';

  const piiGuard = sanitizePiiForEgress(`${summary}\n${description}`);
  const report = auditFinancialChange(
    {
      key,
      summary,
      description,
      priority,
      reporterId: String(payload.reporterId || 'ci-requester'),
      reporterName: String(payload.reporterName || 'CI Requester'),
      assigneeId: String(payload.assigneeId || 'ci-approver'),
      assigneeName: String(payload.assigneeName || 'Release Approver'),
    },
    REGULATORY_SOPS,
    { policyProfile }
  );

  const gateAction =
    report.complianceStatus === 'BLOCKED' || report.promptInjectionDetected
      ? 'LOCK_RELEASE_GATE'
      : report.complianceStatus === 'CONDITIONAL'
      ? 'REQUIRE_FOUR_EYES_REVIEW'
      : 'ALLOW_RELEASE';

  return {
    service: SIDECAR_SERVER_INFO.name,
    version: SIDECAR_SERVER_INFO.version,
    changeId: report.issueKey,
    policyProfile,
    gateAction,
    complianceStatus: report.complianceStatus,
    riskScore: report.riskScore,
    riskTier: report.riskTier,
    promptInjectionDetected: report.promptInjectionDetected,
    promptInjectionSignals: report.promptInjectionSignals,
    piiGuard: {
      totalRedacted: piiGuard.totalRedacted,
      blockedRawLeakRisk: piiGuard.blockedRawLeakRisk,
      sanitizedPayload: piiGuard.sanitizedText,
    },
    counts: report.counts,
    missingArtifacts: report.missingArtifacts,
    checks: report.checks.map((c) => ({
      controlId: c.controlId,
      domain: c.domain,
      status: c.status,
      severity: c.severity,
      evidence: c.evidence,
    })),
    latencyMs: Math.max(1, Date.now() - startedAt),
    evaluatedAt: new Date().toISOString(),
  };
}
