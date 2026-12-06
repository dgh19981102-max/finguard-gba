import React, { Suspense, lazy, useEffect, useMemo, useState } from 'react';
import {
  Activity,
  ArrowRightLeft,
  BookOpen,
  CloudLightning,
  Cpu,
  Globe,
  LayoutDashboard,
  Link2,
  ScanLine,
  ShieldCheck,
} from 'lucide-react';
import type {
  ArbitrationResult,
  ChangeRequestInput,
  CustomRule,
  LedgerEntry,
  LedgerIntegrityResult,
  Locale,
  MaasConfig,
  PolicyProfileId,
} from './types.ts';
import { DEMO_CASES } from './data/demoCases.ts';
import { REGULATORY_SOPS } from './data/regulatorySops.ts';
import { auditFinancialChange } from './engine/complianceEngine.ts';
import { detectConflict, fuseDualEngineResults } from './engine/arbitrationEngine.ts';
import {
  DEFAULT_MAAS_CONFIG,
  runCrossExaminationRound2,
  runSemanticAuditRound1,
} from './engine/maasClient.ts';
import { sanitizePiiForEgress } from './engine/piiFirewall.ts';
import {
  appendLedgerEntry,
  createSeedLedger,
  verifyLedgerIntegrity,
} from './engine/auditLedger.ts';
import { LOCALE_LABELS, t } from './i18n.ts';
import { ExecutiveHub } from './components/ExecutiveHub.tsx';

const DualEngineCockpit = lazy(() =>
  import('./components/DualEngineCockpit.tsx').then((m) => ({ default: m.DualEngineCockpit }))
);
const PolicyCompilerStudio = lazy(() =>
  import('./components/PolicyCompilerStudio.tsx').then((m) => ({ default: m.PolicyCompilerStudio }))
);
const LedgerView = lazy(() =>
  import('./components/LedgerView.tsx').then((m) => ({ default: m.LedgerView }))
);
const IntegrationsView = lazy(() =>
  import('./components/IntegrationsView.tsx').then((m) => ({ default: m.IntegrationsView }))
);
const LiveGuardrailView = lazy(() =>
  import('./components/LiveGuardrailView.tsx').then((m) => ({ default: m.LiveGuardrailView }))
);
const OmniDocStudio = lazy(() =>
  import('./components/OmniDocStudio.tsx').then((m) => ({ default: m.OmniDocStudio }))
);

type NavTab = 'hub' | 'cockpit' | 'omnidoc' | 'policy' | 'guardrail' | 'ledger' | 'integrate';

export function App() {
  const [locale, setLocale] = useState<Locale>('zh-HK');
  const [activeNav, setActiveNav] = useState<NavTab>('hub');
  const [cases, setCases] = useState<ChangeRequestInput[]>(DEMO_CASES);
  const [selectedKey, setSelectedKey] = useState<string>('HKB-2026-004');
  const [policyProfile, setPolicyProfile] = useState<PolicyProfileId>('standard');
  const [customRules, setCustomRules] = useState<CustomRule[]>([]);
  const [maasConfig, setMaasConfig] = useState<MaasConfig>(DEFAULT_MAAS_CONFIG);
  const [arbitrationsByKey, setArbitrationsByKey] = useState<Record<string, ArbitrationResult>>({});
  const [isRunningAudit, setIsRunningAudit] = useState(false);
  const [isBatchRunning, setIsBatchRunning] = useState(false);

  const [ledgerEntries, setLedgerEntries] = useState<LedgerEntry[]>([]);
  const [ledgerIntegrity, setLedgerIntegrity] = useState<LedgerIntegrityResult>({
    verified: true,
    totalRecords: 0,
    brokenIndex: null,
    latestHash: 'GENESIS',
    merkleRoot: 'GENESIS_MERKLE',
  });

  // Deterministic 8-domain audit computed live whenever cases, strictness profile, or compiled rules change
  const reportsByKey = useMemo(() => {
    const map: Record<string, ReturnType<typeof auditFinancialChange>> = {};
    for (const c of cases) {
      map[c.key] = auditFinancialChange(c, REGULATORY_SOPS, {
        policyProfile,
        customRules,
      });
    }
    return map;
  }, [cases, policyProfile, customRules]);

  // Initialize seed Web Crypto SHA-256 ledger on mount
  useEffect(() => {
    createSeedLedger().then(async (seed) => {
      setLedgerEntries(seed);
      setLedgerIntegrity(await verifyLedgerIntegrity(seed));
    });
  }, []);

  // Re-verify SHA-256 ledger integrity whenever entries mutate
  useEffect(() => {
    if (ledgerEntries.length === 0) return;
    verifyLedgerIntegrity(ledgerEntries).then(setLedgerIntegrity);
  }, [ledgerEntries]);

  const executeDualAuditForCase = async (target: ChangeRequestInput): Promise<ArbitrationResult> => {
    const ruleReport = auditFinancialChange(target, REGULATORY_SOPS, {
      policyProfile,
      customRules,
    });
    const piiGuard = sanitizePiiForEgress(`${target.summary}\n${target.description}`);
    const { round1 } = await runSemanticAuditRound1(target, REGULATORY_SOPS, customRules, maasConfig);
    const conflict = detectConflict(ruleReport, round1);
    const round2 = conflict.hasConflict
      ? await runCrossExaminationRound2(target, ruleReport, round1, conflict, maasConfig)
      : null;
    return fuseDualEngineResults(ruleReport, round1, round2, piiGuard, { policyProfile });
  };

  const handleRunSingleDualAudit = async (target: ChangeRequestInput) => {
    setIsRunningAudit(true);
    try {
      const result = await executeDualAuditForCase(target);
      setArbitrationsByKey((prev) => ({ ...prev, [target.key]: result }));
    } finally {
      setIsRunningAudit(false);
    }
  };

  const handleRunAllDual = async () => {
    setIsBatchRunning(true);
    try {
      const entries = await Promise.all(
        cases.map(async (c) => [c.key, await executeDualAuditForCase(c)] as const)
      );
      const nextMap: Record<string, ArbitrationResult> = {};
      for (const [k, res] of entries) nextMap[k] = res;
      setArbitrationsByKey(nextMap);
    } finally {
      setIsBatchRunning(false);
    }
  };

  const handleRecordDecision = async (payload: {
    issueKey: string;
    decision: 'APPROVED' | 'REJECTED';
    actor: string;
    rationale: string;
  }) => {
    const rep = reportsByKey[payload.issueKey];
    const arb = arbitrationsByKey[payload.issueKey];
    const updated = await appendLedgerEntry(ledgerEntries, {
      issueKey: payload.issueKey,
      decision: payload.decision,
      riskScore: arb ? arb.fusedScore : rep?.riskScore ?? null,
      complianceStatus: payload.decision === 'APPROVED' ? 'PASS' : 'BLOCKED',
      actor: payload.actor,
      rationale: payload.rationale,
      source: 'four-eyes-gate',
    });
    setLedgerEntries(updated);
  };

  const handleSimulateTamper = () => {
    if (ledgerEntries.length === 0) return;
    const targetIdx = Math.min(1, ledgerEntries.length - 1);
    setLedgerEntries((prev) =>
      prev.map((item, idx) =>
        idx === targetIdx
          ? {
              ...item,
              rationale: '[TAMPERED BY ATTACKER] Bypassed MLRO sign-off silently',
            }
          : item
      )
    );
  };

  const handleRestoreLedger = async () => {
    const fresh = await createSeedLedger();
    setLedgerEntries(fresh);
  };

  const handleApplyRemediation = async (issueKey: string, appendedPatch: string) => {
    const existing = cases.find((c) => c.key === issueKey);
    if (!existing) return;
    const updatedCase: ChangeRequestInput = {
      ...existing,
      description: `${existing.description}\n\n${appendedPatch}`,
      descriptionEn: `${existing.descriptionEn || existing.description}\n\n${appendedPatch}`,
    };
    setCases((prev) => prev.map((c) => (c.key === issueKey ? updatedCase : c)));
    setIsRunningAudit(true);
    try {
      const result = await executeDualAuditForCase(updatedCase);
      setArbitrationsByKey((prev) => ({ ...prev, [issueKey]: result }));
    } finally {
      setIsRunningAudit(false);
    }
  };

  const handleSendOmniDocToCockpit = async (created: ChangeRequestInput) => {
    setCases((prev) => [created, ...prev]);
    setSelectedKey(created.key);
    setActiveNav('cockpit');
    await handleRunSingleDualAudit(created);
  };

  const navItems: Array<{ id: NavTab; label: string; icon: React.ReactNode }> = [
    { id: 'hub', label: t(locale, 'navHub'), icon: <LayoutDashboard className="w-4 h-4" /> },
    { id: 'cockpit', label: t(locale, 'navCockpit'), icon: <Cpu className="w-4 h-4" /> },
    { id: 'omnidoc', label: t(locale, 'navOmniDoc'), icon: <ScanLine className="w-4 h-4" /> },
    { id: 'policy', label: t(locale, 'navPolicy'), icon: <BookOpen className="w-4 h-4" /> },
    { id: 'guardrail', label: t(locale, 'navGuardrail'), icon: <ArrowRightLeft className="w-4 h-4" /> },
    { id: 'ledger', label: t(locale, 'navLedger'), icon: <Link2 className="w-4 h-4" /> },
    { id: 'integrate', label: t(locale, 'navIntegrate'), icon: <CloudLightning className="w-4 h-4" /> },
  ];

  return (
    <div className="min-h-screen flex bg-slate-50 text-slate-900">
      {/* Left Institutional Navy Sidebar */}
      <aside className="hidden lg:flex lg:w-72 lg:flex-col bg-navy-950 text-white border-r border-navy-800 shrink-0">
        <div className="p-6 border-b border-navy-800">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-gold-500/20 border border-gold-500/50 flex items-center justify-center">
              <ShieldCheck className="w-6 h-6 text-gold-500" />
            </div>
            <div>
              <div className="text-base font-bold tracking-tight">港盾智審 FinGuard</div>
              <div className="text-[11px] text-slate-400 font-mono">GBA RegTech Multi-Agent SaaS</div>
            </div>
          </div>
          <div className="mt-4 inline-flex items-center gap-2 px-2.5 py-1 rounded-lg bg-navy-900 border border-navy-700 text-[11px] text-emerald-300 font-mono">
            <Activity className="w-3.5 h-3.5" />
            HK Cyberport · OC-CS-1039
          </div>
        </div>

        <nav className="flex-1 p-4 space-y-1.5">
          {navItems.map((item) => {
            const active = activeNav === item.id;
            return (
              <button
                key={item.id}
                onClick={() => setActiveNav(item.id)}
                className={`w-full flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-xs font-semibold transition ${
                  active
                    ? 'bg-gold-500 text-navy-950 shadow-sm'
                    : 'text-slate-300 hover:bg-navy-900 hover:text-white'
                }`}
              >
                {item.icon}
                <span className="truncate">{item.label}</span>
              </button>
            );
          })}
        </nav>

        <div className="p-4 m-4 rounded-xl bg-navy-900 border border-navy-800 text-[11px] space-y-1.5 text-slate-300">
          <div className="font-bold text-gold-500">4-Agent Neuro-Symbolic Architecture</div>
          <div>• Agent 0: Zero-Egress PII Firewall</div>
          <div>• Agent 1: 8-Domain Symbolic (45%)</div>
          <div>• Agent 2: SCNet / Neural Auditor (55%)</div>
          <div>• Agent 3: Round-2 Judge & SHA-256</div>
        </div>
      </aside>

      {/* Main Workspace */}
      <div className="flex-1 flex flex-col min-w-0">
        {/* Top Bar */}
        <header className="sticky top-0 z-30 bg-white/95 backdrop-blur border-b border-slate-200 px-4 sm:px-6 py-3.5 flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="text-base sm:text-lg font-bold text-navy-900">{t(locale, 'brandTitle')}</h1>
            <p className="text-xs text-slate-500">{t(locale, 'brandSub')}</p>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <span
              className={`px-3 py-1 rounded-full text-xs font-semibold border ${
                maasConfig.mode === 'offline-sandbox'
                  ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                  : 'bg-blue-50 text-blue-700 border-blue-200'
              }`}
            >
              {maasConfig.mode === 'offline-sandbox'
                ? t(locale, 'modeBadgeSandbox')
                : t(locale, 'modeBadgeLive')}
            </span>

            <div className="inline-flex items-center gap-1 bg-slate-100 rounded-xl p-1">
              <Globe className="w-3.5 h-3.5 text-slate-500 ml-1.5" />
              {(['zh-HK', 'zh-CN', 'en'] as Locale[]).map((loc) => (
                <button
                  key={loc}
                  onClick={() => setLocale(loc)}
                  className={`px-2.5 py-1 rounded-lg text-xs font-semibold transition ${
                    locale === loc
                      ? 'bg-white text-navy-900 shadow-sm'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {LOCALE_LABELS[loc]}
                </button>
              ))}
            </div>
          </div>
        </header>

        {/* Mobile Nav Strip */}
        <div className="lg:hidden flex overflow-x-auto gap-2 px-4 py-2.5 bg-white border-b border-slate-200">
          {navItems.map((item) => (
            <button
              key={item.id}
              onClick={() => setActiveNav(item.id)}
              className={`shrink-0 inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold ${
                activeNav === item.id ? 'bg-navy-900 text-white' : 'bg-slate-100 text-slate-700'
              }`}
            >
              {item.icon}
              {item.label}
            </button>
          ))}
        </div>

        {/* Dynamic Page Content */}
        <main className="flex-1 p-4 sm:p-6 max-w-7xl w-full mx-auto">
          <Suspense
            fallback={
              <div className="bg-white border border-slate-200 rounded-2xl p-8 text-center text-sm font-semibold text-slate-500">
                Loading FinGuard GBA Workspace...
              </div>
            }
          >
            {activeNav === 'hub' && (
              <ExecutiveHub
                locale={locale}
                cases={cases}
                reportsByKey={reportsByKey}
                arbitrationsByKey={arbitrationsByKey}
                policyProfile={policyProfile}
                onChangeProfile={setPolicyProfile}
                ledgerIntegrity={ledgerIntegrity}
                onSelectCase={(key) => {
                  setSelectedKey(key);
                  setActiveNav('cockpit');
                }}
                onRunAllDual={handleRunAllDual}
                isBatchRunning={isBatchRunning}
                onAddCase={(newCase) => setCases((prev) => [newCase, ...prev])}
              />
            )}

            {activeNav === 'cockpit' && (
              <DualEngineCockpit
                locale={locale}
                cases={cases}
                selectedKey={selectedKey}
                onSelectKey={setSelectedKey}
                reportsByKey={reportsByKey}
                arbitrationsByKey={arbitrationsByKey}
                customRules={customRules}
                sopDocs={REGULATORY_SOPS}
                policyProfile={policyProfile}
                ledgerEntries={ledgerEntries}
                isRunningAudit={isRunningAudit}
                onRunDualAudit={handleRunSingleDualAudit}
                onApplyRemediation={handleApplyRemediation}
                onRecordDecision={handleRecordDecision}
              />
            )}

            {activeNav === 'omnidoc' && (
              <OmniDocStudio
                locale={locale}
                maasConfig={maasConfig}
                onSendToCockpit={handleSendOmniDocToCockpit}
              />
            )}

            {activeNav === 'policy' && (
              <PolicyCompilerStudio
                locale={locale}
                sopDocs={REGULATORY_SOPS}
                cases={cases}
                customRules={customRules}
                policyProfile={policyProfile}
                maasConfig={maasConfig}
                onPublishRules={(newRules) => setCustomRules((prev) => [...newRules, ...prev])}
                onDeleteRule={(id) => setCustomRules((prev) => prev.filter((r) => r.id !== id))}
              />
            )}

            {activeNav === 'guardrail' && <LiveGuardrailView locale={locale} />}

            {activeNav === 'ledger' && (
              <LedgerView
                locale={locale}
                entries={ledgerEntries}
                integrity={ledgerIntegrity}
                onSimulateTamper={handleSimulateTamper}
                onRestoreLedger={handleRestoreLedger}
              />
            )}

            {activeNav === 'integrate' && (
              <IntegrationsView
                locale={locale}
                config={maasConfig}
                ledgerEntries={ledgerEntries}
                onChangeConfig={setMaasConfig}
              />
            )}
          </Suspense>
        </main>
      </div>
    </div>
  );
}

export default App;
