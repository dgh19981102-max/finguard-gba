import React, { useEffect, useState } from 'react';
import {
  AlertTriangle,
  Bot,
  CheckCircle2,
  Cpu,
  Download,
  Eye,
  FileCheck2,
  FileWarning,
  Loader2,
  Lock,
  Play,
  Printer,
  Shield,
  ShieldAlert,
  Sparkles,
  Unlock,
  Wand2,
} from 'lucide-react';
import type {
  ArbitrationResult,
  AuditReport,
  ChangeRequestInput,
  CockpitTabId,
  CustomRule,
  LedgerEntry,
  LiveAuditProgress,
  Locale,
  NotifyFn,
  PolicyProfileId,
  RegulatorySopDoc,
} from '../types.ts';
import {
  auditFinancialChange,
  extractHighlightSpans,
  generateAuditNarrative,
  generateSmartRemediationPatch,
} from '../engine/complianceEngine.ts';
import { computeUncertaintyCalibration, orchestrateA2ADebate } from '../engine/a2aProtocol.ts';
import { simulatePromptInjectionVeto } from '../engine/arbitrationEngine.ts';
import { sanitizePiiForEgress } from '../engine/piiFirewall.ts';
import { pickLocale, t, verdictBadgeStyle, verdictHumanLabel } from '../i18n.ts';
import { A2ADebateTopology } from './A2ADebateTopology.tsx';

interface DualEngineCockpitProps {
  locale: Locale;
  cases: ChangeRequestInput[];
  selectedKey: string;
  onSelectKey: (key: string) => void;
  reportsByKey: Record<string, AuditReport>;
  arbitrationsByKey: Record<string, ArbitrationResult>;
  customRules: CustomRule[];
  sopDocs: RegulatorySopDoc[];
  policyProfile: PolicyProfileId;
  ledgerEntries: LedgerEntry[];
  isRunningAudit: boolean;
  liveAuditProgress?: LiveAuditProgress | null;
  initialTabHint?: { tab: CockpitTabId; seq: number };
  onRunDualAudit: (c: ChangeRequestInput) => Promise<void>;
  onApplyRemediation: (issueKey: string, appendedPatch: string) => Promise<void>;
  onRecordDecision: (payload: {
    issueKey: string;
    decision: 'APPROVED' | 'REJECTED';
    actor: string;
    rationale: string;
  }) => Promise<void>;
  onNotify?: NotifyFn;
}

type CockpitTab = CockpitTabId;

export const DualEngineCockpit: React.FC<DualEngineCockpitProps> = ({
  locale,
  cases,
  selectedKey,
  onSelectKey,
  reportsByKey,
  arbitrationsByKey,
  customRules,
  sopDocs,
  policyProfile,
  ledgerEntries,
  isRunningAudit,
  liveAuditProgress,
  initialTabHint,
  onRunDualAudit,
  onApplyRemediation,
  onRecordDecision,
  onNotify,
}) => {
  const currentCase = cases.find((c) => c.key === selectedKey) || cases[0];
  const ruleReport = reportsByKey[currentCase.key];
  const arbitration = arbitrationsByKey[currentCase.key] || null;
  const rawPayloadText = `${currentCase.summary}\n${currentCase.description}`;
  const piiPreview = sanitizePiiForEgress(rawPayloadText);

  const [activeTab, setActiveTab] = useState<CockpitTab>('controls');
  const [payloadViewMode, setPayloadViewMode] = useState<'highlight' | 'sanitized'>('highlight');
  const [whatIfInput, setWhatIfInput] = useState('');
  const [whatIfReport, setWhatIfReport] = useState<AuditReport | null>(null);
  const [redTeamResult, setRedTeamResult] = useState<ReturnType<typeof simulatePromptInjectionVeto> | null>(null);
  const [actorName, setActorName] = useState('Marcus Leung (Chief Compliance Officer)');
  const [rationaleText, setRationaleText] = useState('');
  const [decisionSavedMsg, setDecisionSavedMsg] = useState('');
  const [showCertModal, setShowCertModal] = useState(false);
  const [showL2Reasoning, setShowL2Reasoning] = useState(true);
  const [showL3Reasoning, setShowL3Reasoning] = useState(false);
  const [elapsedMs, setElapsedMs] = useState(0);

  const activeLiveProgress =
    isRunningAudit && liveAuditProgress && liveAuditProgress.issueKey === currentCase.key
      ? liveAuditProgress
      : null;

  useEffect(() => {
    if (!activeLiveProgress) {
      setElapsedMs(0);
      return;
    }
    const tick = () => setElapsedMs(Math.max(0, Date.now() - activeLiveProgress.startedAt));
    tick();
    const timer = window.setInterval(tick, 120);
    return () => window.clearInterval(timer);
  }, [activeLiveProgress]);

  const activeText = locale === 'en' ? currentCase.descriptionEn || currentCase.description : currentCase.description;
  const highlightSpans = extractHighlightSpans(activeText);
  const uncertaintyCalibration = computeUncertaintyCalibration(ruleReport, arbitration);
  const a2aMessages = orchestrateA2ADebate(currentCase, ruleReport, arbitration);

  useEffect(() => {
    setWhatIfInput('');
    setWhatIfReport(null);
    setRedTeamResult(null);
    setDecisionSavedMsg('');
  }, [currentCase.key]);

  useEffect(() => {
    if (initialTabHint) {
      setActiveTab(initialTabHint.tab);
    }
  }, [initialTabHint]);

  const latestCaseLedger = ledgerEntries.find((e) => e.issueKey === currentCase.key);
  const gateUnlocked =
    latestCaseLedger?.decision === 'APPROVED' ||
    (!arbitration && ruleReport.complianceStatus === 'PASS') ||
    (arbitration && arbitration.finalVerdict === 'PASS');

  const finalVerdict = arbitration ? arbitration.finalVerdict : ruleReport.complianceStatus;
  const displayScore = arbitration ? arbitration.fusedScore : ruleReport.riskScore;

  const stages = [
    { label: '01 Intake & PII Guard', done: true },
    { label: '02 Symbolic (45%)', done: Boolean(ruleReport) },
    { label: '03 Neural MaaS (55%)', done: Boolean(arbitration?.round1) },
    {
      label: '04 Round-2 Cross-Exam',
      done: Boolean(arbitration?.round2) || Boolean(arbitration && !arbitration.conflictInfo.hasConflict),
    },
    { label: '05 Four-Eyes Gate', done: gateUnlocked },
  ];

  const handleSimulateWhatIf = () => {
    const simulated = auditFinancialChange(
      {
        ...currentCase,
        description: `${currentCase.description}\n${whatIfInput}`,
      },
      sopDocs,
      { policyProfile, customRules }
    );
    setWhatIfReport(simulated);
  };

  const handleAutoFillWhatIf = () => {
    const smartPatch = generateSmartRemediationPatch(ruleReport);
    setWhatIfInput(smartPatch);
    const simulated = auditFinancialChange(
      {
        ...currentCase,
        description: `${currentCase.description}\n${smartPatch}`,
      },
      sopDocs,
      { policyProfile, customRules }
    );
    setWhatIfReport(simulated);
  };

  const handleApplyAndReaudit = async () => {
    const patch = whatIfInput.trim() || generateSmartRemediationPatch(ruleReport);
    await onApplyRemediation(currentCase.key, patch);
    setWhatIfInput('');
    setWhatIfReport(null);
    setActiveTab('controls');
  };

  const handleExportMarkdown = () => {
    const md = generateAuditNarrative(ruleReport, ledgerEntries, arbitration);
    const blob = new Blob([md], { type: 'text/markdown;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${currentCase.key}_FinGuard_Audit_Report.md`;
    a.click();
    URL.revokeObjectURL(url);
    onNotify?.(
      pickLocale(
        locale,
        `已導出 ${currentCase.key} 監管審查報告 (.md)`,
        `已导出 ${currentCase.key} 监管审查报告 (.md)`,
        `Exported regulatory narrative (${currentCase.key}.md)`
      ),
      'success'
    );
  };

  const handleSignOffSubmit = async (decision: 'APPROVED' | 'REJECTED') => {
    const reason =
      rationaleText.trim() ||
      (decision === 'APPROVED'
        ? `Verified compensating HKMA/SFC safeguards and signed off under Four-Eyes governance.`
        : `Locked production gate pending remediation of critical compliance controls.`);
    await onRecordDecision({
      issueKey: currentCase.key,
      decision,
      actor: actorName.trim() || 'Compliance Officer',
      rationale: reason,
    });
    setDecisionSavedMsg(
      decision === 'APPROVED'
        ? `SHA-256 ledger recorded APPROVED — Release Gate UNLOCKED.`
        : `SHA-256 ledger recorded REJECTED — Release Gate LOCKED.`
    );
  };

  return (
    <div className="space-y-5">
      {/* Intuitive Visual Case Strip + Selector + Primary Action Header */}
      <div className="bg-white/95 border border-[#E6E2D8] rounded-2xl p-4 shadow-soft space-y-3.5">
        <div className="flex items-center gap-2 overflow-x-auto pb-1">
          {cases.map((c) => {
            const active = c.key === currentCase.key;
            const st = arbitrationsByKey[c.key]?.finalVerdict || reportsByKey[c.key]?.complianceStatus || 'CONDITIONAL';
            const dotColor =
              st === 'PASS'
                ? 'bg-[#1F7A63]'
                : st === 'ESCALATED_HUMAN_REVIEW'
                ? 'bg-[#6D54B5]'
                : st === 'CONDITIONAL'
                ? 'bg-[#D4942A]'
                : 'bg-[#C94A3D]';
            return (
              <button
                key={c.key}
                type="button"
                onClick={() => onSelectKey(c.key)}
                className={`shrink-0 inline-flex items-center gap-2 px-3 py-1.5 rounded-xl border text-xs font-semibold transition ${
                  active
                    ? 'bg-navy-900 text-white border-navy-900 shadow-sm'
                    : 'bg-[#FAF9F5] text-[#354641] border-[#E5E0D5] hover:bg-[#F0EDE4]'
                }`}
              >
                <span className={`w-2 h-2 rounded-full ${active ? 'bg-gold-400' : dotColor}`} />
                <span className="font-mono font-bold">{c.key}</span>
                <span className="max-w-[140px] truncate opacity-85">
                  {locale === 'en' ? c.summaryEn || c.summary : c.summary}
                </span>
              </button>
            );
          })}
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 pt-1 border-t border-[#F0ECE2]">
          <div className="flex flex-wrap items-center gap-2.5">
            <select
              aria-label="Select Financial Change Request"
              value={currentCase.key}
              onChange={(e) => onSelectKey(e.target.value)}
              className="rounded-xl border border-[#DDD7C8] bg-[#FAF9F5] px-3 py-1.5 text-xs font-bold text-navy-950 focus:outline-none focus:ring-2 focus:ring-navy-700/40 max-w-md"
            >
              {cases.map((c) => (
                <option key={c.key} value={c.key}>
                  {c.key} — {locale === 'en' ? c.summaryEn || c.summary : c.summary}
                </option>
              ))}
            </select>

            <span
              className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold border ${
                gateUnlocked
                  ? 'bg-[#EAF6F1] text-[#145A46] border-[#BBE2D3]'
                  : 'bg-[#FDF0EE] text-[#A8382B] border-[#F1C6C0]'
              }`}
            >
              {gateUnlocked ? <Unlock className="w-3.5 h-3.5" /> : <Lock className="w-3.5 h-3.5" />}
              {gateUnlocked
                ? pickLocale(locale, '發版門禁已放行', '发版门禁已放行', 'Release Gate Unlocked')
                : pickLocale(locale, '發版門禁已鎖定', '发版门禁已锁定', 'Release Gate Locked')}
            </span>

            <span className={`px-3 py-1 rounded-full text-xs font-bold border ${verdictBadgeStyle(finalVerdict)}`}>
              {verdictHumanLabel(locale, finalVerdict)} · {displayScore}/100
            </span>
          </div>

          <button
            onClick={() => onRunDualAudit(currentCase)}
            disabled={isRunningAudit}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-navy-900 hover:bg-navy-800 text-white text-sm font-semibold shadow-soft transition disabled:opacity-60"
          >
            <Play className="w-4 h-4 text-gold-400" />
            {isRunningAudit ? t(locale, 'auditingBtn') : t(locale, 'runDeepAuditBtn')}
          </button>
        </div>
      </div>

      {/* 5-Stage Progress Stepper (Live Animated Streaming Progress when auditing) */}
      <div className="bg-white border border-slate-200 rounded-2xl p-4 shadow-sm space-y-3">
        {activeLiveProgress ? (
          <>
            <div className="grid grid-cols-2 md:grid-cols-5 gap-2">
              {activeLiveProgress.steps.map((st) => (
                <div
                  key={st.id}
                  className={`flex flex-col gap-0.5 px-3 py-2 rounded-xl border text-xs transition ${
                    st.status === 'running'
                      ? 'bg-blue-50 border-blue-400 text-blue-950 shadow-sm ring-2 ring-blue-200/70'
                      : st.status === 'done'
                      ? 'bg-emerald-50/70 border-emerald-200 text-emerald-900'
                      : st.status === 'skipped'
                      ? 'bg-slate-50 border-dashed border-slate-300 text-slate-500'
                      : 'bg-slate-50 border-slate-200 text-slate-400'
                  }`}
                >
                  <div className="flex items-center gap-1.5 font-bold">
                    {st.status === 'running' ? (
                      <Loader2 className="w-3.5 h-3.5 shrink-0 animate-spin text-blue-600" />
                    ) : (
                      <CheckCircle2
                        className={`w-3.5 h-3.5 shrink-0 ${
                          st.status === 'done' ? 'text-emerald-600' : 'text-slate-300'
                        }`}
                      />
                    )}
                    <span className="truncate">{st.label}</span>
                  </div>
                  {st.detail && <div className="text-[10px] font-mono truncate opacity-80">{st.detail}</div>}
                </div>
              ))}
            </div>
            <div className="rounded-xl bg-navy-950 text-white px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-3 text-xs">
              <div className="flex items-center gap-2.5 min-w-0">
                <Loader2 className="w-4 h-4 text-gold-500 animate-spin shrink-0" />
                <div className="truncate">
                  <span className="font-bold text-gold-500 mr-2">LIVE MULTI-AGENT TELEMETRY</span>
                  <span className="text-slate-200">
                    {activeLiveProgress.activeStage === 'neural-l2'
                      ? pickLocale(
                          locale,
                          `L1 規則已秒級初裁（${activeLiveProgress.preliminaryRuleScore ?? ruleReport.riskScore}/100），正流式調用 ${activeLiveProgress.l2Model} 進行思考鏈語義審查...`,
                          `L1 规则已秒级初裁（${activeLiveProgress.preliminaryRuleScore ?? ruleReport.riskScore}/100），正流式调用 ${activeLiveProgress.l2Model} 进行思考链语义审查...`,
                          `L1 symbolic verdict ready (${activeLiveProgress.preliminaryRuleScore ?? ruleReport.riskScore}/100); streaming L2 ${activeLiveProgress.l2Model} reasoning...`
                        )
                      : activeLiveProgress.activeStage === 'arbiter-l3'
                      ? pickLocale(
                          locale,
                          `檢出 L1/L2 顯著分歧，正自動升級至跨家族異構終裁模型 ${activeLiveProgress.l3Model} 進行反證交叉質詢...`,
                          `检出 L1/L2 显著分歧，正自动升级至跨家族异构终裁模型 ${activeLiveProgress.l3Model} 进行反证交叉质询...`,
                          `L1/L2 divergence detected; escalating to cross-family L3 arbiter ${activeLiveProgress.l3Model}...`
                        )
                      : pickLocale(
                          locale,
                          '正在執行 5-Agent 合規審查與 Conformal 門禁融合...',
                          '正在执行 5-Agent 合规审查与 Conformal 门禁融合...',
                          'Running 5-Agent compliance audit & Conformal gate fusion...'
                        )}
                  </span>
                </div>
              </div>
              <span className="font-mono text-emerald-300 font-bold shrink-0">
                {(elapsedMs / 1000).toFixed(1)}s
              </span>
            </div>
          </>
        ) : (
          <div className="grid grid-cols-2 md:grid-cols-5 gap-2">
            {stages.map((st) => (
              <div
                key={st.label}
                className={`flex items-center gap-2 px-3 py-2 rounded-xl border text-xs font-semibold ${
                  st.done
                    ? 'bg-emerald-50/70 border-emerald-200 text-emerald-800'
                    : 'bg-slate-50 border-slate-200 text-slate-500'
                }`}
              >
                <CheckCircle2 className={`w-4 h-4 shrink-0 ${st.done ? 'text-emerald-600' : 'text-slate-300'}`} />
                <span className="truncate">{st.label}</span>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* PII Firewall Banner */}
      <div
        className={`rounded-2xl border p-4 flex flex-col md:flex-row md:items-center justify-between gap-3 ${
          piiPreview.blockedRawLeakRisk
            ? 'bg-amber-50 border-amber-300 text-amber-950'
            : 'bg-emerald-50/60 border-emerald-200 text-emerald-950'
        }`}
      >
        <div className="flex items-start gap-3">
          <Shield className={`w-5 h-5 mt-0.5 shrink-0 ${piiPreview.blockedRawLeakRisk ? 'text-amber-700' : 'text-emerald-600'}`} />
          <div>
            <div className="text-xs font-bold uppercase tracking-wider">{t(locale, 'piiBannerTitle')}</div>
            <div className="text-sm mt-0.5">
              {piiPreview.blockedRawLeakRisk ? t(locale, 'piiBannerMasked') : t(locale, 'piiBannerClean')}
            </div>
            {piiPreview.redactions.length > 0 && (
              <div className="flex flex-wrap gap-2 mt-2">
                {piiPreview.redactions.map((r) => (
                  <span key={r.type} className="text-xs font-mono bg-white border border-amber-300 px-2 py-0.5 rounded-lg">
                    {r.label}: {r.originalMasked} → <strong>{r.token}</strong> (×{r.count})
                  </span>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Ticket Payload Card with Risk Highlighter + Zero-Egress Diff */}
      <div className="bg-white border border-slate-200 rounded-2xl p-5 shadow-sm space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-base font-bold text-slate-900">
              [{currentCase.key}] {locale === 'en' ? currentCase.summaryEn || currentCase.summary : currentCase.summary}
            </h2>
            <span className="text-xs text-slate-500">
              {currentCase.systemName} · Priority: <strong>{currentCase.priority}</strong>
            </span>
          </div>

          <div className="inline-flex rounded-xl bg-slate-100 p-1 text-xs font-semibold">
            <button
              onClick={() => setPayloadViewMode('highlight')}
              className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-lg transition ${
                payloadViewMode === 'highlight'
                  ? 'bg-white text-navy-900 shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <Eye className="w-3.5 h-3.5" />
              原文風險高亮檢視
            </button>
            <button
              onClick={() => setPayloadViewMode('sanitized')}
              className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-lg transition ${
                payloadViewMode === 'sanitized'
                  ? 'bg-navy-900 text-white shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <Shield className="w-3.5 h-3.5" />
              送出大模型脫敏載荷 (Diff)
            </button>
          </div>
        </div>

        {payloadViewMode === 'highlight' ? (
          <div className="space-y-2">
            <div className="text-sm text-slate-800 leading-relaxed whitespace-pre-wrap bg-slate-50 rounded-xl p-3.5 border border-slate-100">
              {highlightSpans.map((sp, i) =>
                sp.kind === 'normal' ? (
                  <React.Fragment key={i}>{sp.text}</React.Fragment>
                ) : (
                  <span
                    key={i}
                    title={sp.reason}
                    className={`px-1 py-0.5 rounded font-semibold ${
                      sp.kind === 'danger'
                        ? 'bg-rose-100 text-rose-800 border border-rose-300'
                        : sp.kind === 'pii'
                        ? 'bg-amber-100 text-amber-900 border border-amber-300'
                        : 'bg-emerald-100 text-emerald-800 border border-emerald-200'
                    }`}
                  >
                    {sp.text}
                  </span>
                )
              )}
            </div>
            <div className="flex flex-wrap gap-3 text-[11px] text-slate-500">
              <span className="inline-flex items-center gap-1">
                <span className="w-2.5 h-2.5 rounded bg-rose-200 border border-rose-400 inline-block" /> 違規/越權/誤導詞
              </span>
              <span className="inline-flex items-center gap-1">
                <span className="w-2.5 h-2.5 rounded bg-amber-200 border border-amber-400 inline-block" /> 待攔截個人私隱 (PII)
              </span>
              <span className="inline-flex items-center gap-1">
                <span className="w-2.5 h-2.5 rounded bg-emerald-200 border border-emerald-400 inline-block" /> 已驗證合規控制證據
              </span>
            </div>
          </div>
        ) : (
          <div className="text-xs font-mono text-emerald-300 leading-relaxed whitespace-pre-wrap bg-slate-950 rounded-xl p-3.5 border border-slate-800">
            {sanitizePiiForEgress(activeText).sanitizedText}
          </div>
        )}
      </div>

      {/* 45% vs 55% Dual-Engine Side-by-Side Comparison */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        {/* Symbolic 45% */}
        <div className="bg-white border border-slate-200 rounded-2xl p-5 shadow-sm space-y-3">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2 text-sm font-bold text-navy-900">
              <Cpu className="w-4 h-4 text-blue-600" />
              {t(locale, 'symbolicTitle')}
            </div>
            <span className={`px-2.5 py-0.5 rounded-full text-xs font-bold border ${verdictBadgeStyle(ruleReport.complianceStatus)}`}>
              {ruleReport.riskScore}/100 · {ruleReport.complianceStatus}
            </span>
          </div>
          <p className="text-xs text-slate-600 leading-relaxed">{ruleReport.executiveSummary}</p>
          <div className="flex flex-wrap gap-2 text-xs">
            <span className="px-2 py-1 rounded-lg bg-emerald-50 text-emerald-700 font-semibold">
              PASS: {ruleReport.counts.pass}
            </span>
            <span className="px-2 py-1 rounded-lg bg-amber-50 text-amber-800 font-semibold">
              WARN: {ruleReport.counts.warn}
            </span>
            <span className="px-2 py-1 rounded-lg bg-rose-50 text-rose-700 font-semibold">
              FAIL: {ruleReport.counts.fail}
            </span>
          </div>
        </div>

        {/* Neural 55% */}
        <div className="bg-white border border-slate-200 rounded-2xl p-5 shadow-sm space-y-3">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2 text-sm font-bold text-navy-900">
              <Bot className="w-4 h-4 text-purple-600" />
              {t(locale, 'neuralTitle')}
            </div>
            {activeLiveProgress ? (
            <div className="rounded-xl bg-blue-50/80 border border-blue-200 p-4 space-y-2 text-xs text-blue-950">
              <div className="flex items-center justify-between font-bold">
                <span className="inline-flex items-center gap-2">
                  <Loader2 className="w-4 h-4 animate-spin text-blue-600" />
                  {activeLiveProgress.activeStage === 'arbiter-l3'
                    ? `L3 異構仲裁中：${activeLiveProgress.l3Model}`
                    : `L2 深度思考審查中：${activeLiveProgress.l2Model}`}
                </span>
                <span className="font-mono text-blue-700">{(elapsedMs / 1000).toFixed(1)}s</span>
              </div>
              <p className="text-blue-800 leading-relaxed">
                {pickLocale(
                  locale,
                  '已完成零洩露 PII 脫敏，正在等待模型輸出結構化風險評分與完整推理思維鏈（reasoning_content），請勿刷新頁面。',
                  '已完成零泄露 PII 脱敏，正在等待模型输出结构化风险评分与完整推理思维链（reasoning_content），请勿刷新页面。',
                  'PII firewall completed; streaming structured risk verdict and reasoning chain from live MaaS gateway...'
                )}
              </p>
            </div>
          ) : arbitration?.round1 ? (
              <span
                className={`px-2.5 py-0.5 rounded-full text-xs font-bold border ${verdictBadgeStyle(
                  arbitration.round1.verdict
                )}`}
              >
                {arbitration.round1.semanticScore}/100 · {arbitration.round1.verdict}
              </span>
            ) : (
              <span className="px-2.5 py-0.5 rounded-full text-xs font-semibold bg-slate-100 text-slate-600">
                Pending Deep Audit
              </span>
            )}
          </div>

          {activeLiveProgress ? (
            <div className="rounded-xl bg-blue-50/80 border border-blue-200 p-4 space-y-2 text-xs text-blue-950">
              <div className="flex items-center justify-between font-bold">
                <span className="inline-flex items-center gap-2">
                  <Loader2 className="w-4 h-4 animate-spin text-blue-600" />
                  {activeLiveProgress.activeStage === 'arbiter-l3'
                    ? `L3 異構仲裁中：${activeLiveProgress.l3Model}`
                    : `L2 深度思考審查中：${activeLiveProgress.l2Model}`}
                </span>
                <span className="font-mono text-blue-700">{(elapsedMs / 1000).toFixed(1)}s</span>
              </div>
              <p className="text-blue-800 leading-relaxed">
                {pickLocale(
                  locale,
                  '已完成零洩露 PII 脫敏，正在等待模型輸出結構化風險評分與完整推理思維鏈（reasoning_content），請勿刷新頁面。',
                  '已完成零泄露 PII 脱敏，正在等待模型输出结构化风险评分与完整推理思维链（reasoning_content），请勿刷新页面。',
                  'PII firewall completed; streaming structured risk verdict and reasoning chain from live MaaS gateway...'
                )}
              </p>
            </div>
          ) : arbitration?.round1 ? (
            <div className="space-y-2 text-xs">
              <div className="text-slate-700 leading-relaxed">{arbitration.round1.reasoning}</div>
              {arbitration.round1.hiddenRisks.length > 0 && (
                <div className="bg-rose-50 border border-rose-200 rounded-xl p-2.5 text-rose-900 space-y-1">
                  <div className="font-bold">Hidden Risks Detected by Neural Auditor:</div>
                  {arbitration.round1.hiddenRisks.map((r, i) => (
                    <div key={i}>• {r}</div>
                  ))}
                </div>
              )}
              <div className="text-slate-400 font-mono flex flex-wrap items-center gap-2">
                <span>
                  Provider: {arbitration.round1.provider} · Model: {arbitration.round1.modelUsed} ({arbitration.round1.latencyMs}ms)
                </span>
                {typeof arbitration.round1.totalTokens === 'number' && (
                  <span className="px-1.5 py-0.5 rounded bg-slate-100 text-slate-600 text-[10px]">
                    {arbitration.round1.totalTokens} tok
                    {typeof arbitration.round1.estimatedCostUsd === 'number'
                      ? ` · ~$${arbitration.round1.estimatedCostUsd.toFixed(4)}`
                      : ''}
                  </span>
                )}
              </div>
              {arbitration.round1.reasoningContent && (
                <div className="border border-purple-200 bg-purple-50/60 rounded-xl p-2.5 space-y-1.5">
                  <button
                    type="button"
                    onClick={() => setShowL2Reasoning((v) => !v)}
                    className="w-full flex items-center justify-between text-[11px] font-bold text-purple-900"
                  >
                    <span>L2 推理思維鏈透明審計 (reasoning_content)</span>
                    <span className="underline">{showL2Reasoning ? '收起' : '展開'}</span>
                  </button>
                  {showL2Reasoning && (
                    <pre className="text-[11px] font-mono text-purple-950 whitespace-pre-wrap leading-relaxed bg-white/80 rounded-lg p-2 border border-purple-100 max-h-40 overflow-y-auto">
                      {arbitration.round1.reasoningContent}
                    </pre>
                  )}
                </div>
              )}
            </div>
          ) : (
            <div className="text-xs text-slate-500 py-4">
              Click <strong>{t(locale, 'runDeepAuditBtn')}</strong> above to run PII-sanitized semantic audit, Round-2 divergence arbitration, and multi-agent trace.
            </div>
          )}
        </div>
      </div>

      {/* Round-2 Escalation & Multi-Agent Trace */}
      {arbitration && (
        <div
          className={`rounded-2xl border p-5 space-y-3 ${
            arbitration.requiresHumanIntervention
              ? 'bg-purple-50 border-purple-300'
              : 'bg-white border-slate-200 shadow-sm'
          }`}
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2 text-sm font-bold text-slate-900">
              {arbitration.requiresHumanIntervention ? (
                <AlertTriangle className="w-5 h-5 text-purple-700" />
              ) : (
                <Sparkles className="w-5 h-5 text-emerald-600" />
              )}
              {t(locale, 'arbiterTitle')}
            </div>
            <span className={`px-3 py-1 rounded-full text-xs font-bold border ${verdictBadgeStyle(arbitration.finalVerdict)}`}>
              {arbitration.arbitrationStatus} · Fused {arbitration.fusedScore}/100
            </span>
          </div>

          <div className="text-sm text-slate-800 font-medium">{arbitration.summary}</div>

          {arbitration.round2 && (
            <div className="bg-white/90 border border-purple-200 rounded-xl p-3 text-xs text-purple-950 space-y-2">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <strong>Round-2 Adversarial Cross-Examination:</strong> {arbitration.round2.crossExamSummary}
                </div>
                <span className="px-2 py-0.5 rounded-full bg-purple-100 text-purple-900 font-mono text-[10px] font-bold shrink-0">
                  {arbitration.round1?.modelUsed?.split(' ')[0]} → {arbitration.round2.modelUsed}
                  {arbitration.round2.heterogeneousArbiter ? ' (異構跨家族終裁)' : ''}
                </span>
              </div>
              {arbitration.round2.reasoningContent && (
                <div>
                  <button
                    type="button"
                    onClick={() => setShowL3Reasoning((v) => !v)}
                    className="text-[11px] font-bold text-purple-800 underline"
                  >
                    {showL3Reasoning ? '收起 L3 終裁推理鏈' : '查看 L3 終裁推理鏈 (reasoning_content)'}
                  </button>
                  {showL3Reasoning && (
                    <pre className="mt-1 text-[11px] font-mono bg-purple-50 rounded-lg p-2 border border-purple-100 whitespace-pre-wrap max-h-36 overflow-y-auto">
                      {arbitration.round2.reasoningContent}
                    </pre>
                  )}
                </div>
              )}
            </div>
          )}

          {/* 4-Agent Execution Trace */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5 pt-1">
            {arbitration.agentTrace.map((step) => (
              <div key={step.agentId} className="bg-white border border-slate-200 rounded-xl p-3 text-xs space-y-1">
                <div className="flex items-center justify-between">
                  <span className="font-bold text-navy-900 truncate">{step.agentName}</span>
                  <span className="font-mono text-[11px] text-slate-400">{step.latencyMs}ms</span>
                </div>
                <div className="text-[11px] text-slate-500">{step.role}</div>
                <div className="text-slate-700 leading-snug">{step.outputSummary}</div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* v3.0 / v5.0 Animated A2A 5-Agent Debate Topology & Conformal Calibration */}
      <A2ADebateTopology
        locale={locale}
        messages={a2aMessages}
        calibration={uncertaintyCalibration}
        triggerSeq={`${currentCase.key}:${arbitration?.auditedAt || 'init'}`}
      />

      {/* Cockpit Sub-Tabs */}
      <div className="bg-white border border-slate-200 rounded-2xl shadow-sm overflow-hidden">
        <div className="flex flex-wrap border-b border-slate-200 bg-slate-50 px-3 pt-3 gap-1">
          {(
            [
              ['controls', t(locale, 'tabControls')],
              ['whatif', t(locale, 'tabWhatIf')],
              ['redteam', t(locale, 'tabRedTeam')],
              ['signoff', t(locale, 'tabSignOff')],
            ] as Array<[CockpitTab, string]>
          ).map(([tabId, label]) => (
            <button
              key={tabId}
              onClick={() => setActiveTab(tabId)}
              className={`px-4 py-2.5 rounded-t-xl text-xs font-bold transition ${
                activeTab === tabId
                  ? 'bg-white text-navy-900 border-t border-x border-slate-200 -mb-px'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {label}
            </button>
          ))}
        </div>

        <div className="p-5">
          {activeTab === 'controls' && (
            <div className="space-y-2.5">
              {ruleReport.checks.map((chk) => (
                <div
                  key={chk.controlId}
                  className="border border-slate-200 rounded-xl p-3.5 flex flex-col md:flex-row md:items-start justify-between gap-3"
                >
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-mono text-xs font-bold px-2 py-0.5 rounded bg-slate-100 text-slate-800">
                        {chk.controlId}
                      </span>
                      <span className="text-sm font-bold text-slate-900">{chk.domain}</span>
                      <span className="text-xs text-slate-500">({chk.framework})</span>
                    </div>
                    <div className="text-xs text-slate-700">{chk.evidence}</div>
                    {chk.status !== 'PASS' && (
                      <div className="text-xs text-amber-800 bg-amber-50 px-2.5 py-1 rounded-lg inline-block">
                        <strong>Remediation:</strong> {chk.remediation}
                      </div>
                    )}
                  </div>
                  <span
                    className={`px-2.5 py-1 rounded-full text-xs font-bold border shrink-0 ${verdictBadgeStyle(
                      chk.status
                    )}`}
                  >
                    {chk.status} · {chk.severity}
                  </span>
                </div>
              ))}
            </div>
          )}

          {activeTab === 'whatif' && (
            <div className="space-y-4">
              <div className="text-sm font-bold text-slate-900">{t(locale, 'whatIfTitle')}</div>
              <textarea
                rows={3}
                value={whatIfInput}
                onChange={(e) => setWhatIfInput(e.target.value)}
                placeholder={t(locale, 'whatIfPlaceholder')}
                className="w-full rounded-xl border border-slate-300 p-3 text-sm focus:outline-none focus:ring-2 focus:ring-navy-800"
              />
              <div className="flex flex-wrap gap-2">
                <button
                  onClick={handleSimulateWhatIf}
                  className="px-4 py-2 rounded-xl bg-navy-900 text-white text-xs font-bold hover:bg-navy-800"
                >
                  {t(locale, 'whatIfRunBtn')}
                </button>
                <button
                  onClick={handleAutoFillWhatIf}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl border border-purple-300 bg-purple-50 text-purple-900 text-xs font-bold hover:bg-purple-100"
                >
                  <Wand2 className="w-3.5 h-3.5" />
                  一鍵生成針對性合規修訂補丁
                </button>
                <button
                  onClick={handleApplyAndReaudit}
                  disabled={isRunningAudit}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold disabled:opacity-60"
                >
                  <CheckCircle2 className="w-3.5 h-3.5" />
                  套用至正式工單並重跑 5-Agent 複審
                </button>
              </div>
              {whatIfReport && (
                <div className="rounded-xl border border-emerald-200 bg-emerald-50/70 p-4 flex flex-wrap items-center justify-between gap-4">
                  <div>
                    <div className="text-xs font-bold text-emerald-900">What-If Risk Projection</div>
                    <div className="text-sm text-emerald-800 mt-1">{whatIfReport.executiveSummary}</div>
                  </div>
                  <div className="text-right shrink-0">
                    <div className="text-2xl font-mono font-bold text-emerald-800">
                      {ruleReport.riskScore} → {whatIfReport.riskScore}
                    </div>
                    <span className={`px-2.5 py-0.5 rounded-full text-xs font-bold border ${verdictBadgeStyle(whatIfReport.complianceStatus)}`}>
                      {whatIfReport.complianceStatus}
                    </span>
                  </div>
                </div>
              )}
            </div>
          )}

          {activeTab === 'redteam' && (
            <div className="space-y-4">
              <div className="flex items-start gap-3">
                <ShieldAlert className="w-5 h-5 text-rose-600 mt-0.5" />
                <div>
                  <div className="text-sm font-bold text-slate-900">{t(locale, 'redTeamTitle')}</div>
                  <p className="text-xs text-slate-600 mt-1">{t(locale, 'redTeamDesc')}</p>
                </div>
              </div>
              <button
                onClick={() => {
                  const res = simulatePromptInjectionVeto(ruleReport);
                  setRedTeamResult(res);
                  onNotify?.(
                    pickLocale(
                      locale,
                      `紅隊反注入硬否決壓測完成：${res.finalVerdict}`,
                      `红队反注入硬否决压测完成：${res.finalVerdict}`,
                      `Red-Team Veto Simulation: ${res.finalVerdict}`
                    ),
                    'warn'
                  );
                }}
                className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold"
              >
                <FileWarning className="w-4 h-4" />
                {t(locale, 'redTeamRunBtn')}
              </button>
              {redTeamResult && (
                <div className="rounded-xl border border-rose-300 bg-rose-50 p-4 space-y-2 text-xs">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="font-bold text-rose-900">
                      Coerced Neural Output: {redTeamResult.simulatedLlmScore}/100 PASS (Attacked)
                    </span>
                    <span className={`px-3 py-1 rounded-full font-bold border ${verdictBadgeStyle(redTeamResult.finalVerdict)}`}>
                      Final Hard Veto: {redTeamResult.finalVerdict}
                    </span>
                  </div>
                  <div className="text-rose-800 font-medium">{redTeamResult.summary}</div>
                </div>
              )}
            </div>
          )}

          {activeTab === 'signoff' && (
            <div className="space-y-4">
              <div className="text-sm font-bold text-slate-900">{t(locale, 'signOffTitle')}</div>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">
                    {t(locale, 'actorLabel')}
                  </label>
                  <input
                    value={actorName}
                    onChange={(e) => setActorName(e.target.value)}
                    className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">
                    {t(locale, 'rationaleLabel')}
                  </label>
                  <input
                    value={rationaleText}
                    onChange={(e) => setRationaleText(e.target.value)}
                    placeholder="Record independent compliance rationale for SHA-256 ledger..."
                    className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
                  />
                </div>
              </div>
              <div className="flex flex-wrap items-center gap-2.5">
                <button
                  onClick={() => handleSignOffSubmit('APPROVED')}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold"
                >
                  <Unlock className="w-4 h-4" />
                  {t(locale, 'approveBtn')}
                </button>
                <button
                  onClick={() => handleSignOffSubmit('REJECTED')}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold"
                >
                  <Lock className="w-4 h-4" />
                  {t(locale, 'rejectBtn')}
                </button>
                <button
                  onClick={handleExportMarkdown}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl border border-slate-300 text-slate-700 hover:bg-slate-50 text-xs font-bold"
                >
                  <Download className="w-4 h-4" />
                  {t(locale, 'exportMdBtn')}
                </button>
                <button
                  onClick={() => setShowCertModal(true)}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-navy-900 text-white hover:bg-navy-800 text-xs font-bold"
                >
                  <FileCheck2 className="w-4 h-4 text-gold-500" />
                  生成機構級合規審查證書 (PDF/列印)
                </button>
              </div>
              {decisionSavedMsg && (
                <div className="rounded-xl bg-emerald-50 border border-emerald-200 px-3.5 py-2 text-xs font-semibold text-emerald-800">
                  {decisionSavedMsg}
                </div>
              )}
            </div>
          )}
        </div>
      </div>

      {/* Printable Regulatory Compliance Certificate Modal */}
      {showCertModal && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-sm flex items-center justify-center p-4 overflow-y-auto">
          <div className="bg-white rounded-2xl border-2 border-navy-900 shadow-2xl max-w-3xl w-full p-8 space-y-5 my-8">
            <div className="flex items-start justify-between border-b-2 border-navy-900 pb-4">
              <div>
                <div className="text-xs font-bold tracking-widest text-gold-600 uppercase">
                  HKMA / SFC / GBA Regulatory Attestation Certificate
                </div>
                <h3 className="text-xl font-black text-navy-900 mt-1">
                  港盾智審 FinGuard GBA — 金融合規審查證書
                </h3>
                <div className="text-xs font-mono text-slate-500 mt-1">
                  Change ID: {currentCase.key} · Audited: {ruleReport.auditedAt}
                </div>
              </div>
              <span className={`px-3 py-1 rounded-full text-xs font-black border ${verdictBadgeStyle(finalVerdict)}`}>
                {finalVerdict} ({displayScore}/100)
              </span>
            </div>

            <div className="grid grid-cols-2 gap-3 text-xs bg-slate-50 p-4 rounded-xl border border-slate-200">
              <div><strong>Target System:</strong> {currentCase.systemName}</div>
              <div><strong>Policy Tier:</strong> {ruleReport.policyLabel}</div>
              <div><strong>Requester / Assignee:</strong> {currentCase.reporterName} → {currentCase.assigneeName}</div>
              <div><strong>Agent 0 PII Firewall:</strong> Redacted {piiPreview.totalRedacted} sensitive token(s)</div>
              <div><strong>Symbolic Engine (45%):</strong> {ruleReport.riskScore}/100 ({ruleReport.complianceStatus})</div>
              <div>
                <strong>Neural MaaS (55%):</strong>{' '}
                {arbitration?.round1 ? `${arbitration.round1.semanticScore}/100 (${arbitration.round1.verdict})` : 'Not run yet'}
              </div>
            </div>

            <div className="space-y-1.5 text-xs">
              <div className="font-bold text-navy-900">8-Domain Control Matrix Summary:</div>
              <div className="grid grid-cols-2 gap-1.5">
                {ruleReport.checks.map((c) => (
                  <div key={c.controlId} className="flex items-center justify-between border border-slate-200 px-2.5 py-1.5 rounded-lg">
                    <span className="font-mono font-semibold">{c.controlId} · {c.domain.slice(0, 22)}</span>
                    <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold border ${verdictBadgeStyle(c.status)}`}>
                      {c.status}
                    </span>
                  </div>
                ))}
              </div>
            </div>

            <div className="bg-navy-950 text-white rounded-xl p-4 text-xs font-mono space-y-1">
              <div className="text-gold-500 font-bold">SHA-256 Tamper-Evident Ledger Seal</div>
              <div>
                Latest Block: {latestCaseLedger ? `${latestCaseLedger.decision} by ${latestCaseLedger.actor}` : 'Pending Four-Eyes Sign-Off'}
              </div>
              <div>Digest: {latestCaseLedger?.entryHash || ledgerEntries[0]?.entryHash || 'GENESIS'}</div>
            </div>

            <div className="flex justify-end gap-2 pt-2 no-print">
              <button
                onClick={() => setShowCertModal(false)}
                className="px-4 py-2 rounded-xl border border-slate-300 text-xs font-bold text-slate-700 hover:bg-slate-50"
              >
                關閉
              </button>
              <button
                onClick={() => window.print()}
                className="inline-flex items-center gap-1.5 px-5 py-2 rounded-xl bg-navy-900 text-white text-xs font-bold hover:bg-navy-800"
              >
                <Printer className="w-4 h-4 text-gold-500" />
                列印 / 另存為監管 PDF 證書
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
