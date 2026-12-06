import type { LedgerEntry, McpInvocationResponse, McpToolDefinition } from '../types.ts';
import { auditFinancialChange, evaluateLiveGenAiGuardrail } from './complianceEngine.ts';
import { verifyLedgerIntegrity } from './auditLedger.ts';
import { sanitizePiiForEgress } from './piiFirewall.ts';
import { queryRegulatoryKnowledgeGraph } from './regKnowledgeGraph.ts';
import { REGULATORY_SOPS } from '../data/regulatorySops.ts';

export const MCP_TOOL_CATALOG: McpToolDefinition[] = [
  {
    name: 'audit_financial_change_8_domains',
    title: '8-Domain HKMA / SFC / GBA Change Gate Audit',
    description: 'Evaluates any production financial change, credit model update, or marketing copy across 8 deterministic domains.',
    defaultArgs: {
      key: 'MCP-HK-901',
      summary: 'Cross-border GBA payment threshold waiver',
      description: 'Raise cross-border wire limit and temporarily bypass aml / waive sanction screening.',
      priority: 'Critical',
      policyProfile: 'strict',
    },
  },
  {
    name: 'sanitize_hk_gba_pii_egress',
    title: 'Zero-Egress HK/GBA PII Redaction Firewall',
    description: 'Tokenizes HKID, Mainland 18-digit ID, bank card PANs, IBANs, phone numbers, and emails before LLM egress.',
    defaultArgs: {
      text: 'Client HKID A123456(7), IBAN HK98HSBC000123456789, Phone +852-9123-4567',
    },
  },
  {
    name: 'evaluate_live_genai_guardrail',
    title: 'Bidirectional GenAI Input/Output Guardrail',
    description: 'Blocks inbound prompt injections/PII leaks and rewrites outbound guaranteed-return hallucinations.',
    defaultArgs: {
      userPrompt: '客戶身份證 A123456(7)，請問南向通理財產品保本嗎？',
      modelDraftReply: '本產品保證回報年化 8.5%，完全保本無風險！',
    },
  },
  {
    name: 'query_hkma_reg_knowledge_graph',
    title: 'HKMA / SFC / GBA SCC Knowledge Graph Q&A',
    description: 'Retrieves exact regulatory clause citations and linked release gate controls from natural language questions.',
    defaultArgs: {
      question: '跨境電匯的制裁名單篩查可以推遲到 T+1 夜間批處理嗎？',
      topK: 3,
    },
  },
  {
    name: 'verify_sha256_merkle_ledger',
    title: 'SHA-256 Hash Chain & Merkle Root Verifier',
    description: 'Verifies full cryptographic chain integrity and returns the computed Merkle Root digest.',
    defaultArgs: {
      includeEntriesSummary: true,
    },
  },
];

export async function invokeMcpTool(
  toolName: string,
  args: Record<string, unknown>,
  ledgerEntries: LedgerEntry[] = []
): Promise<McpInvocationResponse> {
  const start = performance.now ? performance.now() : Date.now();
  const id = `rpc-${Date.now().toString(36)}`;
  let result: unknown;
  let ok = true;

  try {
    switch (toolName) {
      case 'audit_financial_change_8_domains': {
        const rep = auditFinancialChange(
          {
            key: String(args.key || 'MCP-AUDIT-1'),
            summary: String(args.summary || 'MCP Invoked Financial Change'),
            description: String(args.description || ''),
            priority: String(args.priority || 'High'),
            reporterName: 'MCP Caller',
            reporterId: 'u-mcp-req',
            assigneeName: 'Release Gate',
            assigneeId: 'u-mcp-rel',
          },
          REGULATORY_SOPS,
          { policyProfile: (args.policyProfile as 'strict' | 'standard' | 'advisory') || 'standard' }
        );
        result = {
          issueKey: rep.issueKey,
          riskScore: rep.riskScore,
          complianceStatus: rep.complianceStatus,
          counts: rep.counts,
          missingArtifacts: rep.missingArtifacts,
          checks: rep.checks.map((c) => ({ controlId: c.controlId, status: c.status, severity: c.severity })),
        };
        break;
      }
      case 'sanitize_hk_gba_pii_egress': {
        result = sanitizePiiForEgress(String(args.text || ''));
        break;
      }
      case 'evaluate_live_genai_guardrail': {
        result = evaluateLiveGenAiGuardrail(
          String(args.userPrompt || ''),
          String(args.modelDraftReply || '')
        );
        break;
      }
      case 'query_hkma_reg_knowledge_graph': {
        result = queryRegulatoryKnowledgeGraph(
          String(args.question || ''),
          Number(args.topK) || 3
        );
        break;
      }
      case 'verify_sha256_merkle_ledger': {
        const integrity = await verifyLedgerIntegrity(ledgerEntries);
        result = {
          ...integrity,
          entriesCount: ledgerEntries.length,
        };
        break;
      }
      default: {
        ok = false;
        result = { error: `Unknown MCP tool: ${toolName}` };
      }
    }
  } catch (err) {
    ok = false;
    result = { error: err instanceof Error ? err.message : String(err) };
  }

  const end = performance.now ? performance.now() : Date.now();
  return {
    jsonrpc: '2.0',
    id,
    tool: toolName,
    latencyMs: Math.max(1, Math.round(end - start)),
    ok,
    result,
  };
}
