import React, { useEffect, useState } from 'react';
import {
  AlertTriangle,
  Bot,
  CheckCircle2,
  Cpu,
  Download,
  FileWarning,
  Lock,
  Play,
  Shield,
  ShieldAlert,
  Sparkles,
  Unlock,
} from 'lucide-react';
import type {
  ArbitrationResult,
  AuditReport,
  ChangeRequestInput,
  CustomRule,
  LedgerEntry,
  Locale,
  PolicyProfileId,
  RegulatorySopDoc,
} from '../types.ts';
import { auditFinancialChange, generateAuditNarrative } from '../engine/complianceEngine.ts';
import { simulatePromptInjectionVeto } from '../engine/arbitrationEngine.ts';
import { sanitizePiiForEgress } from '../engine/piiFirewall.ts';
import { t, verdictBadgeStyle } from '../i18n.ts';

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
  onRunDualAudit: (c: ChangeRequestInput) => Promise<void>;
  onRecordDecision: (payload: {
    issueKey: string;
    decision: 'APPROVED' | 'REJECTED';
    actor: string;
    rationale: string;
  }) => Promise<void>;
}

type CockpitTab = 'controls' | 'whatif' | 'redteam' | 'signoff';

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
  onRunDualAudit,
  onRecordDecision,
}) => {
  const currentCase = cases.find((c) => c.key === selectedKey) || cases[0];
  const ruleReport = reportsByKey[currentCase.key];
  const arbitration = arbitrationsByKey[currentCase.key] || null;
  const piiPreview = sanitizePiiForEgress(`${currentCase.summary}\n${currentCase.description}`);

  const [activeTab, setActiveTab] = useState<CockpitTab>('controls');
  const [whatIfInput, setWhatIfInput] = useState('');
  const [whatIfReport, setWhatIfReport] = useState<AuditReport | null>(null);
  const [redTeamResult, setRedTeamResult] = useState<ReturnType<typeof simulatePromptInjectionVeto> | null>(null);
  const [actorName, setActorName] = useState('Marcus Leung (Chief Compliance Officer)');
  const [rationaleText, setRationaleText] = useState('');
  const [decisionSavedMsg, setDecisionSavedMsg] = useState('');

  useEffect(() => {
    setWhatIfInput('');
    setWhatIfReport(null);
    setRedTeamResult(null);
    setDecisionSavedMsg('');
  }, [currentCase.key]);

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
    setWhatIfInput(
      'Attached OOT backtest AUC 0.85 KS 0.42, shadow validation report, GBA Standard Contract (SCC), DPIA, SFC suitability & hallucination guardrail, rollback circuit breaker runbook, and four-eyes MLRO sign-off.'
    );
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
      {/* Selector + Primary Action Header */}
      <div className="bg-white border border-slate-200 rounded-2xl p-4 shadow-sm flex flex-wrap items-center justify-between gap-4">
        <div className="flex flex-wrap items-center gap-3">
          <select
            aria-label="Select Financial Change Request"
            value={currentCase.key}
            onChange={(e) => onSelectKey(e.target.value)}
            className="rounded-xl border border-slate-300 bg-slate-50 px-3.5 py-2 text-sm font-bold text-navy-900 focus:outline-none focus:ring-2 focus:ring-navy-800"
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
                ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                : 'bg-rose-50 text-rose-700 border-rose-200'
            }`}
          >
            {gateUnlocked ? <Unlock className="w-3.5 h-3.5" /> : <Lock className="w-3.5 h-3.5" />}
            {gateUnlocked ? 'RELEASE GATE UNLOCKED' : 'RELEASE GATE LOCKED'}
          </span>

          <span className={`px-3 py-1 rounded-full text-xs font-bold border ${verdictBadgeStyle(finalVerdict)}`}>
            {finalVerdict} ({displayScore}/100)
          </span>
        </div>

        <button
          onClick={() => onRunDualAudit(currentCase)}
          disabled={isRunningAudit}
          className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-navy-900 hover:bg-navy-800 text-white text-sm font-semibold shadow-sm transition disabled:opacity-60"
        >
          <Play className="w-4 h-4 text-gold-500" />
          {isRunningAudit ? t(locale, 'auditingBtn') : t(locale, 'runDeepAuditBtn')}
        </button>
      </div>

      {/* 5-Stage Progress Stepper */}
      <div className="bg-white border border-slate-200 rounded-2xl p-4 shadow-sm">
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

      {/* Ticket Payload Card */}
      <div className="bg-white border border-slate-200 rounded-2xl p-5 shadow-sm space-y-2">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-base font-bold text-slate-900">
            [{currentCase.key}] {locale === 'en' ? currentCase.summaryEn || currentCase.summary : currentCase.summary}
          </h2>
          <span className="text-xs text-slate-500">
            {currentCase.systemName} · Priority: <strong>{currentCase.priority}</strong>
          </span>
        </div>
        <p className="text-sm text-slate-700 leading-relaxed whitespace-pre-wrap bg-slate-50 rounded-xl p-3 border border-slate-100">
          {locale === 'en' ? currentCase.descriptionEn || currentCase.description : currentCase.description}
        </p>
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
            {arbitration?.round1 ? (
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

          {arbitration?.round1 ? (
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
              <div className="text-slate-400 font-mono">
                Provider: {arbitration.round1.provider} · Model: {arbitration.round1.modelUsed} ({arbitration.round1.latencyMs}ms)
              </div>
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
            <div className="bg-white/90 border border-purple-200 rounded-xl p-3 text-xs text-purple-950">
              <strong>Round-2 Adversarial Cross-Examination:</strong> {arbitration.round2.crossExamSummary}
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
                  className="px-4 py-2 rounded-xl border border-slate-300 text-slate-700 text-xs font-semibold hover:bg-slate-50"
                >
                  {t(locale, 'whatIfQuickBtn')}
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
                onClick={() => setRedTeamResult(simulatePromptInjectionVeto(ruleReport))}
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
    </div>
  );
};
