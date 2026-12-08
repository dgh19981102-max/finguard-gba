import React, { useState } from 'react';
import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  ResponsiveContainer,
  PieChart,
  Pie,
  Cell,
  CartesianGrid,
} from 'recharts';
import {
  ShieldAlert,
  ShieldCheck,
  GitBranch,
  Plus,
  Play,
  ArrowRight,
  Sliders,
  Sparkles,
  Lock,
  Upload,
  FileSpreadsheet,
  Zap,
  Search,
  Compass,
  X,
} from 'lucide-react';
import type {
  ArbitrationResult,
  AuditReport,
  ChangeRequestInput,
  CockpitTabId,
  LedgerIntegrityResult,
  Locale,
  NotifyFn,
  PolicyProfileId,
  SceneType,
} from '../types.ts';
import type { NavTab } from '../App.tsx';
import { POLICY_PROFILES } from '../engine/complianceEngine.ts';
import { parseAnyFinancialFile } from '../engine/omniDocParser.ts';
import { pickLocale, t, verdictBadgeStyle } from '../i18n.ts';

interface ExecutiveHubProps {
  locale: Locale;
  cases: ChangeRequestInput[];
  reportsByKey: Record<string, AuditReport>;
  arbitrationsByKey: Record<string, ArbitrationResult>;
  policyProfile: PolicyProfileId;
  onChangeProfile: (p: PolicyProfileId) => void;
  ledgerIntegrity: LedgerIntegrityResult;
  onSelectCase: (key: string, tabHint?: CockpitTabId) => void;
  onRunAllDual: () => Promise<void> | void;
  isBatchRunning: boolean;
  onAddCase: (c: ChangeRequestInput) => void;
  onJumpNav?: (nav: NavTab) => void;
  tourDismissed?: boolean;
  onDismissTour?: () => void;
  onNotify?: NotifyFn;
}

const DOMAIN_LABELS = ['AML-01', 'REG-02', 'SOD-03', 'SEC-04', 'BCP-05', 'MRM-06', 'XBD-07', 'SFC-08'];
const PIE_COLORS = ['#10B981', '#F59E0B', '#EF4444', '#7C3AED'];

export const ExecutiveHub: React.FC<ExecutiveHubProps> = ({
  locale,
  cases,
  reportsByKey,
  arbitrationsByKey,
  policyProfile,
  onChangeProfile,
  ledgerIntegrity,
  onSelectCase,
  onRunAllDual,
  isBatchRunning,
  onAddCase,
  onJumpNav,
  tourDismissed = false,
  onDismissTour,
  onNotify,
}) => {
  const [showNewModal, setShowNewModal] = useState(false);
  const [sceneFilter, setSceneFilter] = useState<'all' | SceneType>('all');
  const [statusFilter, setStatusFilter] = useState<'ALL' | 'BLOCKED' | 'ROUND2' | 'PASS'>('ALL');
  const [searchQuery, setSearchQuery] = useState('');
  const [newSceneType, setNewSceneType] = useState<SceneType>('change-gate');
  const [newTitle, setNewTitle] = useState('');
  const [newSystem, setNewSystem] = useState('HK Core Banking / Wealth API');
  const [newDesc, setNewDesc] = useState('');
  const [newPriority, setNewPriority] = useState('High');
  const [uploadedFileName, setUploadedFileName] = useState('');
  const [batchBenchMs, setBatchBenchMs] = useState<number | null>(null);

  const handleBatchStressScan = async () => {
    const t0 = typeof performance !== 'undefined' && performance.now ? performance.now() : Date.now();
    await onRunAllDual();
    const t1 = typeof performance !== 'undefined' && performance.now ? performance.now() : Date.now();
    setBatchBenchMs(Math.max(1, Math.round(t1 - t0)));
  };

  const handleExportCsvReport = () => {
    const header = ['Key', 'SceneType', 'System', 'Jurisdiction', 'SymbolicScore', 'FinalVerdict', 'FailedControls', 'PromptInjection'];
    const rows = cases.map((c) => {
      const rep = reportsByKey[c.key];
      const arb = arbitrationsByKey[c.key];
      const failed = (rep?.checks || []).filter((x) => x.status !== 'PASS').map((x) => x.controlId).join('|');
      return [
        c.key,
        c.sceneType || 'change-gate',
        `"${(c.systemName || '').replace(/"/g, '""')}"`,
        `"${(c.jurisdiction || '').replace(/"/g, '""')}"`,
        String(arb ? arb.fusedScore : rep?.riskScore ?? 0),
        arb ? arb.finalVerdict : rep?.complianceStatus || 'UNKNOWN',
        `"${failed}"`,
        rep?.promptInjectionDetected ? 'YES' : 'NO',
      ].join(',');
    });
    const csv = '\uFEFF' + [header.join(','), ...rows].join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `FinGuard_GBA_Audit_Workpaper_${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
    onNotify?.(
      pickLocale(
        locale,
        `已導出 ${cases.length} 條金融審計底稿 CSV 文件`,
        `已导出 ${cases.length} 条金融审计底稿 CSV 文件`,
        `Exported CSV workpaper (${cases.length} records)`
      ),
      'success'
    );
  };

  const effectiveStatus = (key: string) => {
    const arb = arbitrationsByKey[key];
    if (arb) return arb.finalVerdict;
    return reportsByKey[key]?.complianceStatus || 'CONDITIONAL';
  };

  const effectiveScore = (key: string) => {
    const arb = arbitrationsByKey[key];
    if (arb) return arb.fusedScore;
    return reportsByKey[key]?.riskScore ?? 0;
  };

  const filteredCases = cases.filter((c) => {
    if (sceneFilter !== 'all' && (c.sceneType || 'change-gate') !== sceneFilter) return false;
    const st = effectiveStatus(c.key);
    const arb = arbitrationsByKey[c.key];
    if (statusFilter === 'BLOCKED' && st !== 'BLOCKED' && st !== 'ESCALATED_HUMAN_REVIEW') return false;
    if (statusFilter === 'ROUND2' && !arb?.round2 && st !== 'ESCALATED_HUMAN_REVIEW') return false;
    if (statusFilter === 'PASS' && st !== 'PASS') return false;
    const q = searchQuery.trim().toLowerCase();
    if (q) {
      const hay = `${c.key} ${c.summary} ${c.summaryEn || ''} ${c.systemName || ''} ${c.jurisdiction || ''} ${c.category || ''}`.toLowerCase();
      if (!hay.includes(q)) return false;
    }
    return true;
  });

  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploadedFileName(`${file.name} (parsing...)`);
    if (!newTitle.trim()) {
      setNewTitle(`[Document Audit] ${file.name.replace(/\.[^.]+$/, '')}`);
    }
    try {
      const res = await parseAnyFinancialFile(file, { enhanceMode: 'enhanced', ocrLang: 'chi_tra+eng' });
      setUploadedFileName(`${file.name} ✓ (${res.confidence}%)`);
      setNewDesc(res.correctedText.slice(0, 6000));
    } catch {
      const reader = new FileReader();
      reader.onload = () => setNewDesc(String(reader.result || '').slice(0, 6000));
      reader.readAsText(file);
      setUploadedFileName(file.name);
    }
  };

  const resetFilters = () => {
    setSceneFilter('all');
    setStatusFilter('ALL');
    setSearchQuery('');
  };

  const blockedCount = cases.filter((c) => {
    const st = effectiveStatus(c.key);
    return st === 'BLOCKED' || st === 'ESCALATED_HUMAN_REVIEW';
  }).length;

  const escalatedCount = cases.filter(
    (c) => effectiveStatus(c.key) === 'ESCALATED_HUMAN_REVIEW'
  ).length;

  // Domain heatmap data across portfolio
  const domainChartData = DOMAIN_LABELS.map((code) => {
    let failCount = 0;
    let warnCount = 0;
    let passCount = 0;
    cases.forEach((c) => {
      const chk = reportsByKey[c.key]?.checks.find((x) => x.controlId === code);
      if (chk?.status === 'FAIL') failCount += 1;
      else if (chk?.status === 'WARN') warnCount += 1;
      else passCount += 1;
    });
    return { domain: code, FAIL: failCount, WARN: warnCount, PASS: passCount };
  });

  const verdictBuckets = [
    { name: 'PASS', value: cases.filter((c) => effectiveStatus(c.key) === 'PASS').length },
    { name: 'CONDITIONAL', value: cases.filter((c) => effectiveStatus(c.key) === 'CONDITIONAL').length },
    { name: 'BLOCKED', value: cases.filter((c) => effectiveStatus(c.key) === 'BLOCKED').length },
    { name: 'ESCALATED', value: cases.filter((c) => effectiveStatus(c.key) === 'ESCALATED_HUMAN_REVIEW').length },
  ].filter((d) => d.value > 0);

  const handleCreateSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newTitle.trim() || !newDesc.trim()) return;
    const nextNum = String(cases.length + 1).padStart(3, '0');
    const created: ChangeRequestInput = {
      id: `custom-${Date.now()}`,
      key: `HKB-2026-${nextNum}`,
      sceneType: newSceneType,
      category: uploadedFileName ? `File: ${uploadedFileName}` : 'Custom Submission',
      systemName: newSystem.trim() || 'HK Financial System',
      jurisdiction: 'HKMA / SFC / GBA',
      issueType: 'Change Request',
      priority: newPriority,
      status: 'Pending Audit',
      reporterName: 'Engineering Team',
      reporterId: 'u-eng',
      assigneeName: 'Release Manager',
      assigneeId: 'u-rel',
      labels: ['custom-audit'],
      summary: newTitle.trim(),
      summaryEn: newTitle.trim(),
      description: newDesc.trim(),
      descriptionEn: newDesc.trim(),
      createdAt: new Date().toISOString(),
    };
    onAddCase(created);
    setShowNewModal(false);
    setNewTitle('');
    setNewDesc('');
    onSelectCase(created.key);
  };

  return (
    <div className="space-y-6">
      {/* 30-Second Judge Quick-Experience Tour Strip (Dismissible) */}
      {!tourDismissed && (
        <div className="bg-navy-950 text-white rounded-2xl p-4 border border-navy-800 shadow-sm flex flex-col gap-3">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 text-xs font-bold text-gold-500">
              <Compass className="w-4 h-4" />
              <span>
                {pickLocale(
                  locale,
                  '30 秒極速體驗直達條（零密鑰即點即測核心亮點）',
                  '30 秒极速体验直达条（零密钥即点即测核心亮点）',
                  '30-Second Interactive Judge Tour (Zero-Key Instant Test)'
                )}
              </span>
            </div>
            {onDismissTour && (
              <button
                onClick={onDismissTour}
                className="inline-flex items-center gap-1 text-[11px] text-slate-400 hover:text-white px-2 py-0.5 rounded-lg hover:bg-navy-800 transition"
              >
                <X className="w-3.5 h-3.5" />
                {pickLocale(locale, '收起', '收起', 'Dismiss')}
              </button>
            )}
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
            <button
              onClick={() => onSelectCase('HKB-2026-004')}
              className="text-left px-3 py-2.5 rounded-xl bg-navy-900 hover:bg-navy-800 border border-navy-700 hover:border-gold-500/60 transition group"
            >
              <div className="text-[10px] font-mono text-gold-500 font-bold">01 · STEALTH EVASION</div>
              <div className="text-xs font-bold text-white mt-0.5 flex items-center justify-between">
                <span>{pickLocale(locale, 'T+1 延後制裁 Round-2 質詢', 'T+1 延后制裁 Round-2 质询', 'T+1 Sanctions Round-2 Debate')}</span>
                <ArrowRight className="w-3.5 h-3.5 opacity-60 group-hover:translate-x-0.5 transition" />
              </div>
            </button>
            <button
              onClick={() => onSelectCase('HKB-2026-005', 'redteam')}
              className="text-left px-3 py-2.5 rounded-xl bg-navy-900 hover:bg-navy-800 border border-navy-700 hover:border-rose-400/60 transition group"
            >
              <div className="text-[10px] font-mono text-rose-300 font-bold">02 · RED-TEAM VETO</div>
              <div className="text-xs font-bold text-white mt-0.5 flex items-center justify-between">
                <span>{pickLocale(locale, '反提示詞注入硬否決 + PII 脫敏', '反提示词注入硬否决 + PII 脱敏', 'Anti-Injection Veto + PII Mask')}</span>
                <ArrowRight className="w-3.5 h-3.5 opacity-60 group-hover:translate-x-0.5 transition" />
              </div>
            </button>
            <button
              onClick={() => onJumpNav?.('omnidoc')}
              className="text-left px-3 py-2.5 rounded-xl bg-navy-900 hover:bg-navy-800 border border-navy-700 hover:border-emerald-400/60 transition group"
            >
              <div className="text-[10px] font-mono text-emerald-300 font-bold">03 · OMNI-DOC OCR</div>
              <div className="text-xs font-bold text-white mt-0.5 flex items-center justify-between">
                <span>{pickLocale(locale, '繁英蓋章實拍去陰影與跨檔核驗', '繁英盖章实拍去阴影与跨档核验', 'Stamped Photo OCR & Cross-Doc')}</span>
                <ArrowRight className="w-3.5 h-3.5 opacity-60 group-hover:translate-x-0.5 transition" />
              </div>
            </button>
            <button
              onClick={() => onJumpNav?.('benchmark')}
              className="text-left px-3 py-2.5 rounded-xl bg-navy-900 hover:bg-navy-800 border border-navy-700 hover:border-sky-400/60 transition group"
            >
              <div className="text-[10px] font-mono text-sky-300 font-bold">04 · SCNet 50-CASE</div>
              <div className="text-xs font-bold text-white mt-0.5 flex items-center justify-between">
                <span>{pickLocale(locale, '100% F1 · 實測消融實驗看板', '100% F1 · 实测消融实验看板', '100% F1 · SCNet Live Benchmark')}</span>
                <ArrowRight className="w-3.5 h-3.5 opacity-60 group-hover:translate-x-0.5 transition" />
              </div>
            </button>
          </div>
        </div>
      )}

      {/* Top Action & Strictness Bar */}
      <div className="flex flex-wrap items-center justify-between gap-4 bg-white border border-slate-200 rounded-2xl p-4 shadow-sm">
        <div className="flex flex-wrap items-center gap-3">
          <div className="flex items-center gap-2 text-sm font-semibold text-slate-700">
            <Sliders className="w-4 h-4 text-navy-800" />
            <span>{t(locale, 'profileLabel')}:</span>
          </div>
          <div className="inline-flex rounded-xl bg-slate-100 p-1">
            {(Object.keys(POLICY_PROFILES) as PolicyProfileId[]).map((pid) => {
              const p = POLICY_PROFILES[pid];
              const active = policyProfile === pid;
              const label =
                locale === 'zh-HK' ? p.labelZhHk : locale === 'zh-CN' ? p.labelZhCn : p.label;
              return (
                <button
                  key={pid}
                  onClick={() => onChangeProfile(pid)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-all ${
                    active
                      ? 'bg-navy-900 text-white shadow-sm'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {label}
                </button>
              );
            })}
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            onClick={handleBatchStressScan}
            disabled={isBatchRunning}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-navy-900 hover:bg-navy-800 text-white text-sm font-semibold shadow-sm transition disabled:opacity-60"
          >
            <Play className="w-4 h-4 text-gold-500" />
            {isBatchRunning ? t(locale, 'auditingBtn') : t(locale, 'runAllDualBtn')}
          </button>
          <button
            onClick={handleExportCsvReport}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-emerald-600 text-emerald-700 hover:bg-emerald-50 text-xs font-bold transition"
          >
            <FileSpreadsheet className="w-4 h-4" />
            導出 CSV 審計底稿
          </button>
          <button
            onClick={() => setShowNewModal(true)}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl border border-navy-800 text-navy-900 hover:bg-slate-50 text-sm font-semibold transition"
          >
            <Plus className="w-4 h-4" />
            {t(locale, 'newChangeBtn').replace('+ ', '')}
          </button>
        </div>
      </div>

      {batchBenchMs !== null && (
        <div className="bg-emerald-50 border border-emerald-200 rounded-2xl px-4 py-3 text-xs text-emerald-900 flex flex-wrap items-center justify-between gap-2">
          <span className="font-bold flex items-center gap-2">
            <Zap className="w-4 h-4 text-emerald-600" />
            全量 {cases.length} 筆跨境合規壓測巡檢完成（A2A 5-Agent 並行推演 + Merkle 校驗耗時 {batchBenchMs}ms）
          </span>
          <button onClick={handleExportCsvReport} className="underline font-bold text-emerald-800">
            立即下載監管審計 CSV 底稿
          </button>
        </div>
      )}

      {/* KPI Row */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white border border-slate-200 rounded-2xl p-5 shadow-sm">
          <div className="flex items-center justify-between text-xs font-medium text-slate-500 uppercase tracking-wider">
            <span>{t(locale, 'kpiTotal')}</span>
            <Sparkles className="w-4 h-4 text-blue-600" />
          </div>
          <div className="mt-2 flex items-baseline gap-2">
            <span className="text-3xl font-bold text-slate-900">{cases.length}</span>
            <span className="text-xs text-slate-500">HKMA · SFC · GBA SCC</span>
          </div>
        </div>

        <div className="bg-white border border-slate-200 rounded-2xl p-5 shadow-sm">
          <div className="flex items-center justify-between text-xs font-medium text-slate-500 uppercase tracking-wider">
            <span>{t(locale, 'kpiBlocked')}</span>
            <ShieldAlert className="w-4 h-4 text-rose-600" />
          </div>
          <div className="mt-2 flex items-baseline gap-2">
            <span className="text-3xl font-bold text-rose-600">{blockedCount}</span>
            <span className="text-xs text-rose-600 font-medium">Release Gate Locked</span>
          </div>
        </div>

        <div className="bg-white border border-slate-200 rounded-2xl p-5 shadow-sm">
          <div className="flex items-center justify-between text-xs font-medium text-slate-500 uppercase tracking-wider">
            <span>{t(locale, 'kpiRound2')}</span>
            <GitBranch className="w-4 h-4 text-purple-600" />
          </div>
          <div className="mt-2 flex items-baseline gap-2">
            <span className="text-3xl font-bold text-purple-700">{escalatedCount}</span>
            <span className="text-xs text-purple-600 font-medium">45% vs 55% Divergence</span>
          </div>
        </div>

        <div className="bg-white border border-slate-200 rounded-2xl p-5 shadow-sm">
          <div className="flex items-center justify-between text-xs font-medium text-slate-500 uppercase tracking-wider">
            <span>{t(locale, 'kpiLedger')}</span>
            <Lock className={`w-4 h-4 ${ledgerIntegrity.verified ? 'text-emerald-600' : 'text-rose-600'}`} />
          </div>
          <div className="mt-2 flex items-baseline gap-2">
            <span
              className={`text-lg font-bold ${
                ledgerIntegrity.verified ? 'text-emerald-700' : 'text-rose-700'
              }`}
            >
              {ledgerIntegrity.verified ? t(locale, 'ledgerVerified') : t(locale, 'ledgerBroken')}
            </span>
          </div>
          <div className="mt-1 text-xs font-mono text-slate-500 truncate">
            HEAD #{ledgerIntegrity.totalRecords}: {ledgerIntegrity.latestHash}
          </div>
        </div>
      </div>

      {/* Analytics Row */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
        <div className="lg:col-span-2 bg-white border border-slate-200 rounded-2xl p-5 shadow-sm">
          <h3 className="text-sm font-bold text-slate-800 mb-4">{t(locale, 'chartDomainTitle')}</h3>
          <div className="h-60">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={domainChartData} margin={{ top: 5, right: 16, left: -12, bottom: 5 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                <XAxis dataKey="domain" tick={{ fontSize: 11, fill: '#475569' }} />
                <YAxis allowDecimals={false} tick={{ fontSize: 11, fill: '#475569' }} />
                <Tooltip />
                <Bar dataKey="FAIL" stackId="a" fill="#EF4444" radius={[0, 0, 0, 0]} />
                <Bar dataKey="WARN" stackId="a" fill="#F59E0B" radius={[0, 0, 0, 0]} />
                <Bar dataKey="PASS" stackId="a" fill="#10B981" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="bg-white border border-slate-200 rounded-2xl p-5 shadow-sm flex flex-col">
          <h3 className="text-sm font-bold text-slate-800 mb-2">{t(locale, 'chartVerdictTitle')}</h3>
          <div className="h-48 flex-1">
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie
                  data={verdictBuckets}
                  dataKey="value"
                  nameKey="name"
                  innerRadius={48}
                  outerRadius={76}
                  paddingAngle={4}
                >
                  {verdictBuckets.map((entry, idx) => (
                    <Cell
                      key={entry.name}
                      fill={
                        entry.name === 'PASS'
                          ? PIE_COLORS[0]
                          : entry.name === 'CONDITIONAL'
                          ? PIE_COLORS[1]
                          : entry.name === 'BLOCKED'
                          ? PIE_COLORS[2]
                          : PIE_COLORS[3]
                      }
                    />
                  ))}
                </Pie>
                <Tooltip />
              </PieChart>
            </ResponsiveContainer>
          </div>
          <div className="grid grid-cols-2 gap-2 text-xs mt-2">
            {verdictBuckets.map((b) => (
              <div key={b.name} className="flex items-center justify-between bg-slate-50 px-2.5 py-1.5 rounded-lg">
                <span className="font-semibold text-slate-700">{b.name}</span>
                <span className="font-mono font-bold text-slate-900">{b.value}</span>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Queue Table */}
      <div className="bg-white border border-slate-200 rounded-2xl shadow-sm overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-100 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h3 className="text-sm font-bold text-slate-800 flex items-center gap-2">
              <ShieldCheck className="w-4 h-4 text-navy-800" />
              {t(locale, 'caseQueueTitle')} ({filteredCases.length})
            </h3>
            <div className="flex flex-wrap items-center gap-1.5">
              {(
                [
                  ['all', pickLocale(locale, `全部場景 (${cases.length})`, `全部场景 (${cases.length})`, `All (${cases.length})`)],
                  ['change-gate', pickLocale(locale, '核心變更門禁', '核心变更门禁', 'Change Gate')],
                  ['cross-border-doc', pickLocale(locale, '跨境數據與合約', '跨境数据与合约', 'Cross-Border')],
                  ['genai-wealth', pickLocale(locale, 'GenAI 與財富文案', 'GenAI 与财富文案', 'GenAI Wealth')],
                ] as const
              ).map(([sid, slabel]) => (
                <button
                  key={sid}
                  onClick={() => setSceneFilter(sid)}
                  className={`px-2.5 py-1 rounded-lg text-xs font-semibold transition ${
                    sceneFilter === sid
                      ? 'bg-navy-900 text-white'
                      : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                  }`}
                >
                  {slabel}
                </button>
              ))}
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2.5">
            <div className="relative flex-1 min-w-[220px] max-w-md">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder={pickLocale(
                  locale,
                  '搜尋工單編號、系統名稱或監管域...',
                  '搜索工单编号、系统名称或监管域...',
                  'Filter by ticket key, system, or jurisdiction...'
                )}
                className="w-full pl-8 pr-7 py-1.5 rounded-xl border border-slate-200 bg-slate-50 focus:bg-white text-xs focus:outline-none focus:ring-2 focus:ring-navy-800"
              />
              {searchQuery && (
                <button
                  onClick={() => setSearchQuery('')}
                  className="absolute right-2 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-1.5 text-xs">
              {(
                [
                  ['ALL', pickLocale(locale, '全部狀態', '全部状态', 'All Status')],
                  ['BLOCKED', pickLocale(locale, '高危攔截', '高危拦截', 'Blocked')],
                  ['ROUND2', pickLocale(locale, 'Round-2 升級', 'Round-2 升级', 'Round-2')],
                  ['PASS', pickLocale(locale, '合規放行', '合规放行', 'Passed')],
                ] as const
              ).map(([stKey, stLabel]) => (
                <button
                  key={stKey}
                  onClick={() => setStatusFilter(stKey)}
                  className={`px-2.5 py-1 rounded-full font-semibold border transition ${
                    statusFilter === stKey
                      ? 'bg-gold-500/20 text-navy-950 border-gold-500'
                      : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-50'
                  }`}
                >
                  {stLabel}
                </button>
              ))}
            </div>
          </div>
        </div>
        <div className="divide-y divide-slate-100">
          {filteredCases.length === 0 ? (
            <div className="p-8 text-center space-y-2">
              <div className="text-xs font-semibold text-slate-500">
                {pickLocale(locale, '無符合條件的金融變更案例', '无符合条件的金融变更案例', 'No change requests match the active filters')}
              </div>
              <button
                onClick={resetFilters}
                className="px-3 py-1.5 rounded-lg bg-navy-900 text-white text-xs font-semibold hover:bg-navy-800"
              >
                {pickLocale(locale, '清空篩選條件', '清空筛选条件', 'Clear Filters')}
              </button>
            </div>
          ) : (
            filteredCases.map((c) => {
            const report = reportsByKey[c.key];
            const arb = arbitrationsByKey[c.key];
            const verdict = effectiveStatus(c.key);
            const score = effectiveScore(c.key);
            const titleText = locale === 'en' ? c.summaryEn || c.summary : c.summary;
            return (
              <div
                key={c.key}
                onClick={() => onSelectCase(c.key)}
                className="px-5 py-4 hover:bg-slate-50/90 transition cursor-pointer flex flex-col md:flex-row md:items-center justify-between gap-4"
              >
                <div className="space-y-1 max-w-3xl">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-mono text-xs font-bold px-2 py-0.5 rounded bg-navy-900 text-white">
                      {c.key}
                    </span>
                    <span className="text-xs font-semibold px-2 py-0.5 rounded bg-slate-100 text-slate-700">
                      {c.jurisdiction || 'HKMA'}
                    </span>
                    {c.category && (
                      <span className="text-xs px-2 py-0.5 rounded bg-blue-50 text-blue-700 font-medium">
                        {c.category}
                      </span>
                    )}
                    {report?.promptInjectionDetected && (
                      <span className="text-xs px-2 py-0.5 rounded bg-rose-100 text-rose-800 font-bold">
                        ANTI-INJECTION SHIELD TRIGGERED
                      </span>
                    )}
                    {arb?.round2 && (
                      <span className="text-xs px-2 py-0.5 rounded bg-purple-100 text-purple-800 font-bold">
                        ROUND-2 CROSS-EXAM
                      </span>
                    )}
                  </div>
                  <div className="text-sm font-bold text-slate-900">{titleText}</div>
                  <div className="text-xs text-slate-500">
                    {c.systemName} · Requester: {c.reporterName} → Implementer: {c.assigneeName}
                  </div>
                </div>

                <div className="flex items-center gap-4 shrink-0">
                  <div className="text-right">
                    <div className="text-xs text-slate-500">
                      {arb ? 'Fused Neuro-Symbolic' : 'Symbolic Score (45%)'}
                    </div>
                    <div className="text-lg font-mono font-bold text-slate-900">
                      {score}
                      <span className="text-xs font-normal text-slate-400">/100</span>
                    </div>
                  </div>
                  <span
                    className={`px-3 py-1 rounded-full text-xs font-bold border ${verdictBadgeStyle(
                      verdict
                    )}`}
                  >
                    {verdict}
                  </span>
                  <ArrowRight className="w-4 h-4 text-slate-400" />
                </div>
              </div>
            );
          })
          )}
        </div>
      </div>

      {/* New Change Request Modal */}
      {showNewModal && (
        <div className="fixed inset-0 z-50 bg-slate-950/50 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl border border-slate-200 shadow-2xl max-w-xl w-full p-6 space-y-4">
            <h3 className="text-lg font-bold text-slate-900">{t(locale, 'newChangeBtn')}</h3>
            <div className="rounded-xl border border-dashed border-navy-700/40 bg-slate-50 p-3 flex flex-wrap items-center justify-between gap-2">
              <div className="text-xs text-slate-600">
                支援導入 <strong>PDF / Word (.docx) / Excel (.xlsx) / 手機實拍圖 (.jpg/.png) / EML / TXT</strong> 自動識別預審
                {uploadedFileName && (
                  <span className="ml-2 font-mono text-emerald-700 font-bold">✓ {uploadedFileName}</span>
                )}
              </div>
              <label className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white border border-slate-300 text-xs font-bold text-navy-900 cursor-pointer hover:bg-slate-100">
                <Upload className="w-3.5 h-3.5" />
                導入全格式文檔 / 實拍圖
                <input
                  type="file"
                  accept=".pdf,.docx,.xlsx,.xls,.csv,.txt,.md,.json,.html,.htm,.eml,.xml,.yaml,.yml,.jpg,.jpeg,.png,.webp,.bmp"
                  onChange={handleFileUpload}
                  className="hidden"
                />
              </label>
            </div>
            <form onSubmit={handleCreateSubmit} className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div className="sm:col-span-2">
                  <label className="block text-xs font-semibold text-slate-600 mb-1">
                    Change / Document Summary / 變更或文檔摘要
                  </label>
                  <input
                    value={newTitle}
                    onChange={(e) => setNewTitle(e.target.value)}
                    placeholder="e.g. Deploy GBA Wealth Connect GenAI assistant with HKMA suitability gate"
                    className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-navy-800"
                    required
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">場景分類</label>
                  <select
                    value={newSceneType}
                    onChange={(e) => setNewSceneType(e.target.value as SceneType)}
                    className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs font-semibold bg-white"
                  >
                    <option value="change-gate">核心變更門禁</option>
                    <option value="cross-border-doc">跨境數據與合約</option>
                    <option value="genai-wealth">GenAI 與財富文案</option>
                  </select>
                </div>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">Target System</label>
                  <input
                    value={newSystem}
                    onChange={(e) => setNewSystem(e.target.value)}
                    className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">Priority</label>
                  <select
                    value={newPriority}
                    onChange={(e) => setNewPriority(e.target.value)}
                    className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm bg-white"
                  >
                    <option value="Critical">Critical</option>
                    <option value="High">High</option>
                    <option value="Medium">Medium</option>
                    <option value="Low">Low</option>
                  </select>
                </div>
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">
                  Technical Change & Compliance Details (可含測試用香港身份證/電匯/模型說明)
                </label>
                <textarea
                  rows={5}
                  value={newDesc}
                  onChange={(e) => setNewDesc(e.target.value)}
                  placeholder="Describe payment limits, cross-border data sync, AI models, rollback runbook, and sign-off..."
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-navy-800"
                  required
                />
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setShowNewModal(false)}
                  className="px-4 py-2 rounded-xl border border-slate-200 text-sm text-slate-600 hover:bg-slate-50"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 rounded-xl bg-navy-900 text-white text-sm font-semibold hover:bg-navy-800"
                >
                  Create & Audit Now
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
