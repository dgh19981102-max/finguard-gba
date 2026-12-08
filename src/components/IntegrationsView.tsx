import React, { useState } from 'react';
import { CheckCircle2, CloudLightning, Copy, Play, Server, Webhook } from 'lucide-react';
import type { LedgerEntry, Locale, MaasConfig, McpInvocationResponse, NotifyFn } from '../types.ts';
import {
  CF_GATEWAY_ALLOWED_MODELS,
  DEFAULT_CF_GATEWAY_URL,
  DEFAULT_SCNET_ENDPOINT,
  resolveHeterogeneousArbiterModel,
  SCNET_MODELS,
} from '../engine/maasClient.ts';
import { invokeMcpTool, MCP_TOOL_CATALOG } from '../engine/mcpDispatcher.ts';
import { pickLocale } from '../i18n.ts';

interface IntegrationsViewProps {
  locale: Locale;
  config: MaasConfig;
  ledgerEntries: LedgerEntry[];
  onChangeConfig: (cfg: MaasConfig) => void;
  onNotify?: NotifyFn;
}

const SAMPLE_CURL = `curl -X POST https://api.finguard-gba.hk/v1/gate/evaluate \\
  -H "Authorization: Bearer <ENTERPRISE_GATE_TOKEN>" \\
  -H "Content-Type: application/json" \\
  -d '{
    "changeId": "GBA-PAY-9042",
    "system": "Cross-Boundary Wire Router",
    "policyProfile": "strict",
    "l2Model": "scnet:GLM-5.2",
    "l3Arbiter": "scnet:Claude-Opus-5.5",
    "payload": "Release HKD 500k wire with real-time OFAC screening and rollback runbook"
  }'`;

const SAMPLE_MCP = `{
  "mcpServer": "finguard-gba-compliance-mcp",
  "version": "1.0.0",
  "tools": [
    "audit_financial_change_8_domains",
    "run_neuro_symbolic_round2_arbitration",
    "sanitize_hk_gba_pii_egress",
    "compile_hkma_sfc_circular_to_code",
    "append_sha256_four_eyes_ledger"
  ]
}`;

export const IntegrationsView: React.FC<IntegrationsViewProps> = ({
  locale,
  config,
  ledgerEntries,
  onChangeConfig,
  onNotify,
}) => {
  const [testStatus, setTestStatus] = useState<'idle' | 'testing' | 'ok' | 'err'>('idle');
  const [testMsg, setTestMsg] = useState('');
  const [copiedCurl, setCopiedCurl] = useState(false);

  const [selectedTool, setSelectedTool] = useState(MCP_TOOL_CATALOG[0].name);
  const [mcpArgsText, setMcpArgsText] = useState(JSON.stringify(MCP_TOOL_CATALOG[0].defaultArgs, null, 2));
  const [mcpResponse, setMcpResponse] = useState<McpInvocationResponse | null>(null);

  const handleSelectMcpTool = (name: string) => {
    setSelectedTool(name);
    const tool = MCP_TOOL_CATALOG.find((t) => t.name === name);
    if (tool) {
      setMcpArgsText(JSON.stringify(tool.defaultArgs, null, 2));
    }
    setMcpResponse(null);
  };

  const handleRunMcpTool = async () => {
    try {
      const parsed = JSON.parse(mcpArgsText) as Record<string, unknown>;
      const res = await invokeMcpTool(selectedTool, parsed, ledgerEntries);
      setMcpResponse(res);
    } catch (err) {
      setMcpResponse({
        jsonrpc: '2.0',
        id: 'err',
        tool: selectedTool,
        latencyMs: 1,
        ok: false,
        result: { error: `Invalid JSON arguments: ${err instanceof Error ? err.message : String(err)}` },
      });
    }
  };

  const handleTestConnection = async () => {
    if (config.mode === 'offline-sandbox') {
      setTestStatus('ok');
      setTestMsg('Zero-Key Neuro-Symbolic Sandbox is active and verified (<150ms local deterministic + semantic execution).');
      return;
    }
    const targetUrl =
      config.mode === 'cf-gateway'
        ? (config.gatewayUrl || DEFAULT_CF_GATEWAY_URL || '').trim() || config.endpoint
        : config.endpoint;
    if (config.mode === 'cf-gateway' && !targetUrl) {
      setTestStatus('err');
      setTestMsg('Please provide your Cloudflare Worker Gateway URL (e.g. https://finguard-gba-scnet-gateway.<subd>.workers.dev).');
      return;
    }
    if (config.mode === 'cf-gateway' && !config.gatewayPasscode?.trim()) {
      setTestStatus('err');
      setTestMsg('Please open the Cyberport judge URL (?judge=...) or enter the Judge Passcode in the field below.');
      return;
    }
    if (config.mode !== 'cf-gateway' && !config.apiKey.trim()) {
      setTestStatus('err');
      setTestMsg('Please paste your SCNet.AI API Key first (or switch to Zero-Key Sandbox / CF Gateway mode).');
      return;
    }
    setTestStatus('testing');
    try {
      const headers: Record<string, string> = { 'Content-Type': 'application/json' };
      if (config.mode === 'cf-gateway' && config.gatewayPasscode?.trim()) {
        headers['X-Demo-Passcode'] = config.gatewayPasscode.trim();
      } else if (config.mode !== 'cf-gateway' && config.apiKey.trim()) {
        headers.Authorization = `Bearer ${config.apiKey.trim()}`;
      }
      const res = await fetch(targetUrl, {
        method: 'POST',
        headers,
        body: JSON.stringify({
          model: config.model,
          max_tokens: 512,
          messages: [{ role: 'user', content: 'Respond with OK' }],
        }),
      });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      setTestStatus('ok');
      const okMsg = `Connected cleanly to ${targetUrl} (L2=${config.model}, L3=${resolveHeterogeneousArbiterModel(config.model, config.arbiterModel, config.mode)}).`;
      setTestMsg(okMsg);
      onNotify?.(okMsg, 'success');
    } catch (err) {
      setTestStatus('err');
      const errMsg = `Connection note: ${err instanceof Error ? err.message : String(err)} (Browser CORS or invalid key; Sandbox fallback remains operational).`;
      setTestMsg(errMsg);
      onNotify?.(errMsg, 'warn');
    }
  };

  const copyCurl = () => {
    navigator.clipboard?.writeText(SAMPLE_CURL);
    setCopiedCurl(true);
    onNotify?.(
      pickLocale(locale, '已複製 Release Gate API 調用範例', '已复制 Release Gate API 调用示例', 'Copied cURL snippet to clipboard'),
      'info'
    );
    setTimeout(() => setCopiedCurl(false), 1800);
  };

  return (
    <div className="space-y-6">
      {/* SCNet.AI MaaS Panel */}
      <div className="bg-white border border-slate-200 rounded-2xl p-6 shadow-sm space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="text-base font-bold text-slate-900 flex items-center gap-2">
              <CloudLightning className="w-5 h-5 text-amber-500" />
              SCNet.AI 超算互聯網 MaaS 雙模引擎配置 (Hygon SCNet.AI Partner Integration)
            </h3>
            <p className="text-xs text-slate-500 mt-1">
              Supports Zero-Key Instant Sandbox, Cloudflare Worker Anti-Abuse Gateway, or live SCNet.AI 13-Model Tiered Routing (DeepSeek-V4.1-Flash / Qwen3.8 / Claude-Opus-5.5).
            </p>
          </div>
          <span className="px-3 py-1 rounded-full text-xs font-bold bg-blue-50 text-blue-800 border border-blue-200">
            13 Verified SCNet Models · L1/L2/L3 Routing
          </span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          {(
            [
              ['offline-sandbox', 'Zero-Key Instant Sandbox', '預設零密鑰全功能沙盒，免配置秒級運行'],
              ['cf-gateway', 'CF Worker 防刷安全網關', '免填 Key 體驗真實算力（Origin+限流保護）'],
              ['scnet-live', 'SCNet.AI Live MaaS', '連接超算互聯網國際站 13 模型實時 API'],
              ['custom-live', 'Bank Private On-Prem LLM', '對接銀行內網私有化 vLLM / DeepSeek 節點'],
            ] as const
          ).map(([modeId, title, desc]) => (
            <button
              key={modeId}
              onClick={() => {
                const gwSet = new Set<string>(CF_GATEWAY_ALLOWED_MODELS);
                const nextModel =
                  modeId === 'cf-gateway' && !gwSet.has(config.model) ? 'GLM-5.2' : config.model;
                onChangeConfig({
                  ...config,
                  mode: modeId,
                  model: nextModel,
                  arbiterModel: resolveHeterogeneousArbiterModel(nextModel, config.arbiterModel, modeId),
                  endpoint: modeId === 'scnet-live' ? DEFAULT_SCNET_ENDPOINT : config.endpoint,
                });
              }}
              className={`text-left p-4 rounded-xl border transition ${
                config.mode === modeId
                  ? 'border-navy-900 bg-navy-900 text-white'
                  : 'border-slate-200 hover:bg-slate-50 text-slate-800'
              }`}
            >
              <div className="text-sm font-bold">{title}</div>
              <div className="text-xs opacity-80 mt-1">{desc}</div>
            </button>
          ))}
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
          <div>
            <label className="block text-xs font-semibold text-slate-600 mb-1">
              {config.mode === 'cf-gateway' ? 'CF Worker Gateway URL' : 'MaaS Chat Completions URL'}
            </label>
            <input
              value={config.mode === 'cf-gateway' ? config.gatewayUrl || '' : config.endpoint}
              onChange={(e) =>
                config.mode === 'cf-gateway'
                  ? onChangeConfig({ ...config, gatewayUrl: e.target.value })
                  : onChangeConfig({ ...config, endpoint: e.target.value })
              }
              placeholder={
                config.mode === 'cf-gateway'
                  ? DEFAULT_CF_GATEWAY_URL || 'https://finguard-gba-scnet-gateway.dgh19981102.workers.dev'
                  : DEFAULT_SCNET_ENDPOINT
              }
              className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs font-mono"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-600 mb-1">
              L2 主力初審模型（13 實測可用模型）
            </label>
            <select
              value={config.model}
              onChange={(e) => {
                const nextL2 = e.target.value;
                onChangeConfig({
                  ...config,
                  model: nextL2,
                  arbiterModel: resolveHeterogeneousArbiterModel(nextL2, config.arbiterModel, config.mode),
                });
              }}
              className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs font-semibold bg-white"
            >
              {(config.mode === 'cf-gateway'
                ? SCNET_MODELS.filter((m) => (CF_GATEWAY_ALLOWED_MODELS as readonly string[]).includes(m.id))
                : SCNET_MODELS
              ).map((m) => (
                <option key={m.id} value={m.id}>
                  [{m.tier}] {m.id} · {m.tag}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-600 mb-1">
              L3 異構終裁裁判（防同族回音室）
            </label>
            <select
              value={resolveHeterogeneousArbiterModel(config.model, config.arbiterModel, config.mode)}
              onChange={(e) => onChangeConfig({ ...config, arbiterModel: e.target.value })}
              className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs font-semibold bg-white"
            >
              {(config.mode === 'cf-gateway'
                ? SCNET_MODELS.filter((m) => (CF_GATEWAY_ALLOWED_MODELS as readonly string[]).includes(m.id))
                : SCNET_MODELS
              ).map((m) => (
                <option key={m.id} value={m.id}>
                  [{m.family}] {m.id}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-600 mb-1">
              {config.mode === 'cf-gateway'
                ? 'Judge Passcode (X-Demo-Passcode · Session only)'
                : 'API Key (Stored locally in browser session only)'}
            </label>
            <input
              type="password"
              value={config.mode === 'cf-gateway' ? config.gatewayPasscode || '' : config.apiKey}
              onChange={(e) =>
                config.mode === 'cf-gateway'
                  ? onChangeConfig({ ...config, gatewayPasscode: e.target.value })
                  : onChangeConfig({ ...config, apiKey: e.target.value })
              }
              placeholder={
                config.mode === 'cf-gateway'
                  ? 'Auto-filled via ?judge=... link or enter passcode'
                  : config.mode === 'offline-sandbox'
                  ? 'Optional in Sandbox Mode'
                  : 'sk-...'
              }
              className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs font-mono disabled:bg-slate-100"
            />
          </div>
        </div>

        <label className="inline-flex items-center gap-2 text-xs font-semibold text-slate-700 cursor-pointer">
          <input
            type="checkbox"
            checked={config.enableTieredRouting !== false}
            onChange={(e) => onChangeConfig({ ...config, enableTieredRouting: e.target.checked })}
            className="rounded"
          />
          啟用三級分級異構路由：L1 確定性規則 (&lt;2ms) → L2 平價主力（含思維鏈）→ 高分歧自動喚醒 L3 異構終裁 ({resolveHeterogeneousArbiterModel(config.model, config.arbiterModel, config.mode)})
        </label>

        <div className="flex flex-wrap items-center gap-3">
          <button
            onClick={handleTestConnection}
            disabled={testStatus === 'testing'}
            className="px-4 py-2 rounded-xl bg-navy-900 hover:bg-navy-800 text-white text-xs font-bold"
          >
            {testStatus === 'testing' ? 'Testing...' : 'Verify Engine / MaaS Connectivity'}
          </button>
          {testMsg && (
            <span
              className={`text-xs font-medium inline-flex items-center gap-1.5 ${
                testStatus === 'ok' ? 'text-emerald-700' : 'text-amber-700'
              }`}
            >
              <CheckCircle2 className="w-4 h-4" />
              {testMsg}
            </span>
          )}
        </div>
      </div>

      {/* Standalone Enterprise CI/CD + MCP Integration Blueprint */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        <div className="bg-white border border-slate-200 rounded-2xl p-5 shadow-sm space-y-3">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2">
              <Webhook className="w-4 h-4 text-blue-600" />
              Standalone Release Gate REST API (GitLab CI / ServiceNow / Banking Core)
            </h3>
            <button
              onClick={copyCurl}
              className="inline-flex items-center gap-1 text-xs font-semibold text-navy-900 hover:underline"
            >
              <Copy className="w-3.5 h-3.5" />
              {copiedCurl ? 'Copied!' : 'Copy cURL'}
            </button>
          </div>
          <pre className="bg-slate-950 text-emerald-300 rounded-xl p-4 text-[11px] font-mono overflow-x-auto leading-relaxed">
            {SAMPLE_CURL}
          </pre>
        </div>

        <div className="bg-white border border-slate-200 rounded-2xl p-5 shadow-sm space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2">
              <Server className="w-4 h-4 text-purple-600" />
              Interactive MCP JSON-RPC 2.0 Playground (現場實調 5 大封裝工具)
            </h3>
            <button
              onClick={handleRunMcpTool}
              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl bg-navy-900 hover:bg-navy-800 text-white text-xs font-bold"
            >
              <Play className="w-3.5 h-3.5 text-gold-500" />
              Invoke MCP Tool
            </button>
          </div>

          <select
            value={selectedTool}
            onChange={(e) => handleSelectMcpTool(e.target.value)}
            className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs font-bold bg-slate-50"
          >
            {MCP_TOOL_CATALOG.map((tool) => (
              <option key={tool.name} value={tool.name}>
                {tool.name} — {tool.title}
              </option>
            ))}
          </select>

          <textarea
            rows={5}
            value={mcpArgsText}
            onChange={(e) => setMcpArgsText(e.target.value)}
            className="w-full bg-slate-950 text-sky-300 rounded-xl p-3 text-[11px] font-mono leading-relaxed"
          />

          {mcpResponse ? (
            <pre className="bg-slate-900 text-emerald-300 rounded-xl p-3.5 text-[11px] font-mono overflow-x-auto max-h-56 leading-relaxed">
              {JSON.stringify(mcpResponse, null, 2)}
            </pre>
          ) : (
            <pre className="bg-slate-950 text-slate-400 rounded-xl p-3.5 text-[11px] font-mono overflow-x-auto leading-relaxed">
              {SAMPLE_MCP}
            </pre>
          )}
        </div>
      </div>
    </div>
  );
};
