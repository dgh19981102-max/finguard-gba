import React, { Suspense, lazy, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Activity,
  ArrowRight,
  ArrowRightLeft,
  BarChart3,
  BookOpen,
  CheckCircle2,
  CloudLightning,
  Command,
  Cpu,
  Globe,
  LayoutDashboard,
  Link2,
  RotateCcw,
  ScanLine,
  Search,
  ShieldCheck,
  Sparkles,
  X,
} from 'lucide-react';
import type {
  ArbitrationResult,
  ChangeRequestInput,
  CockpitTabId,
  CustomRule,
  LedgerEntry,
  LedgerIntegrityResult,
  LiveAuditProgress,
  Locale,
  MaasConfig,
  NotifyFn,
  PolicyProfileId,
  ToastTone,
} from './types.ts';
import { DEMO_CASES } from './data/demoCases.ts';
import { REGULATORY_SOPS } from './data/regulatorySops.ts';
import { auditFinancialChange } from './engine/complianceEngine.ts';
import { detectConflict, fuseDualEngineResults } from './engine/arbitrationEngine.ts';
import {
  DEFAULT_CF_GATEWAY_URL,
  DEFAULT_MAAS_CONFIG,
  hydrateSafeMaasConfig,
  runCrossExaminationRound2,
  runSemanticAuditRound1,
  serializeSafeMaasConfig,
} from './engine/maasClient.ts';
import { sanitizePiiForEgress } from './engine/piiFirewall.ts';
import {
  appendLedgerEntry,
  createSeedLedger,
  verifyLedgerIntegrity,
} from './engine/auditLedger.ts';
import { LOCALE_LABELS, pickLocale, t } from './i18n.ts';
import { ExecutiveHub } from './components/ExecutiveHub.tsx';
import { BrandLogo } from './components/BrandLogo.tsx';

const loadDualCockpit = () =>
  import('./components/DualEngineCockpit.tsx').then((m) => ({ default: m.DualEngineCockpit }));
const loadPolicyStudio = () =>
  import('./components/PolicyCompilerStudio.tsx').then((m) => ({ default: m.PolicyCompilerStudio }));
const loadLedgerView = () =>
  import('./components/LedgerView.tsx').then((m) => ({ default: m.LedgerView }));
const loadIntegrationsView = () =>
  import('./components/IntegrationsView.tsx').then((m) => ({ default: m.IntegrationsView }));
const loadLiveGuardrail = () =>
  import('./components/LiveGuardrailView.tsx').then((m) => ({ default: m.LiveGuardrailView }));
const loadOmniDocStudio = () =>
  import('./components/OmniDocStudio.tsx').then((m) => ({ default: m.OmniDocStudio }));
const loadBenchmarkView = () =>
  import('./components/BenchmarkView.tsx').then((m) => ({ default: m.BenchmarkView }));

const DualEngineCockpit = lazy(loadDualCockpit);
const PolicyCompilerStudio = lazy(loadPolicyStudio);
const LedgerView = lazy(loadLedgerView);
const IntegrationsView = lazy(loadIntegrationsView);
const LiveGuardrailView = lazy(loadLiveGuardrail);
const OmniDocStudio = lazy(loadOmniDocStudio);
const BenchmarkView = lazy(loadBenchmarkView);

export type NavTab =
  | 'hub'
  | 'cockpit'
  | 'omnidoc'
  | 'policy'
  | 'guardrail'
  | 'ledger'
  | 'benchmark'
  | 'integrate';

const STORAGE_PREFIX = 'finguard_gba_v5_';

function readStorage<T>(key: string, fallback: T): T {
  try {
    const raw = window.localStorage.getItem(`${STORAGE_PREFIX}${key}`);
    if (!raw) return fallback;
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

function writeStorage(key: string, value: unknown) {
  try {
    window.localStorage.setItem(`${STORAGE_PREFIX}${key}`, JSON.stringify(value));
  } catch {
    // Ignore storage quota or private-mode restriction
  }
}

function clearStorage() {
  try {
    const keysToRemove: string[] = [];
    for (let i = 0; i < window.localStorage.length; i++) {
      const k = window.localStorage.key(i);
      if (k && k.startsWith(STORAGE_PREFIX)) keysToRemove.push(k);
    }
    keysToRemove.forEach((k) => window.localStorage.removeItem(k));
  } catch {
    // Ignore
  }
}

interface ToastItem {
  id: number;
  message: string;
  tone: ToastTone;
}

interface QuickCommandItem {
  id: string;
  group: string;
  title: string;
  subtitle: string;
  keywords: string;
  action: () => void;
}

export function App() {
  const [locale, setLocale] = useState<Locale>(() => readStorage<Locale>('locale', 'zh-HK'));
  const [activeNav, setActiveNav] = useState<NavTab>('hub');
  const [cases, setCases] = useState<ChangeRequestInput[]>(() => {
    const customAdded = readStorage<ChangeRequestInput[]>('customCases', []);
    return Array.isArray(customAdded) && customAdded.length > 0
      ? [...customAdded, ...DEMO_CASES]
      : DEMO_CASES;
  });
  const [selectedKey, setSelectedKey] = useState<string>('HKB-2026-004');
  const [cockpitTabHint, setCockpitTabHint] = useState<{ tab: CockpitTabId; seq: number } | undefined>(
    undefined
  );
  const [policyProfile, setPolicyProfile] = useState<PolicyProfileId>(() =>
    readStorage<PolicyProfileId>('profile', 'standard')
  );
  const [customRules, setCustomRules] = useState<CustomRule[]>(() =>
    readStorage<CustomRule[]>('customRules', [])
  );
  const [maasConfig, setMaasConfig] = useState<MaasConfig>(() =>
    hydrateSafeMaasConfig(readStorage<Partial<MaasConfig> | null>('maasConfig', null))
  );
  const [tourDismissed, setTourDismissed] = useState<boolean>(() =>
    readStorage<boolean>('tourDismissed', false)
  );

  const [arbitrationsByKey, setArbitrationsByKey] = useState<Record<string, ArbitrationResult>>({});
  const [liveAuditProgress, setLiveAuditProgress] = useState<LiveAuditProgress | null>(null);
  const [isRunningAudit, setIsRunningAudit] = useState(false);
  const [isBatchRunning, setIsBatchRunning] = useState(false);

  const [toasts, setToasts] = useState<ToastItem[]>([]);
  const [cmdOpen, setCmdOpen] = useState(false);
  const [cmdQuery, setCmdQuery] = useState('');
  const [cmdCursor, setCmdCursor] = useState(0);
  const cmdInputRef = useRef<HTMLInputElement | null>(null);
  const autoAuditingKeyRef = useRef<string | null>(null);

  const [ledgerEntries, setLedgerEntries] = useState<LedgerEntry[]>([]);
  const [ledgerIntegrity, setLedgerIntegrity] = useState<LedgerIntegrityResult>({
    verified: true,
    totalRecords: 0,
    brokenIndex: null,
    latestHash: 'GENESIS',
    merkleRoot: 'GENESIS_MERKLE',
  });

  const notify: NotifyFn = useCallback((message, tone = 'success') => {
    const id = Date.now() + Math.floor(Math.random() * 1000);
    setToasts((prev) => [...prev.slice(-2), { id, message, tone }]);
    window.setTimeout(() => {
      setToasts((prev) => prev.filter((item) => item.id !== id));
    }, 2800);
  }, []);

  // Auto-unlock Cyberport judge live gateway via transient URL query ?judge=<CODE>
  // Never persists passcode to localStorage and scrubs query parameter from URL bar immediately.
  useEffect(() => {
    try {
      const url = new URL(window.location.href);
      const judgeCode = url.searchParams.get('judge')?.trim();
      if (!judgeCode) return;

      const overrideGw = url.searchParams.get('gw')?.trim();
      const targetGw = overrideGw || DEFAULT_CF_GATEWAY_URL;

      url.searchParams.delete('judge');
      url.searchParams.delete('gw');
      const cleaned = `${url.pathname}${url.search ? url.search : ''}${url.hash}`;
      window.history.replaceState({}, '', cleaned);

      if (!targetGw) return;

      setMaasConfig((prev) => ({
        ...prev,
        mode: 'cf-gateway',
        gatewayUrl: targetGw,
        gatewayPasscode: judgeCode,
        model: 'GLM-5.2',
        arbiterModel: 'Qwen3.8-Flash',
        enableTieredRouting: true,
      }));
      notify(
        pickLocale(
          locale,
          '評委專屬實時算力通道已自動解鎖（CF Worker · GLM-5.2 免 Key 護欄版）',
          '评委专属实时算力通道已自动解锁（CF Worker · GLM-5.2 免 Key 护栏版）',
          'Cyberport judge live SCNet gateway unlocked (CF Worker · GLM-5.2)'
        ),
        'success'
      );
    } catch {
      // Ignore malformed URL context
    }
    // Intentionally run once on mount to handle incoming judge link
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Safe localStorage persistence (NEVER stores apiKey or gatewayPasscode)
  useEffect(() => {
    writeStorage('locale', locale);
  }, [locale]);

  useEffect(() => {
    writeStorage('profile', policyProfile);
  }, [policyProfile]);

  useEffect(() => {
    writeStorage('customRules', customRules);
  }, [customRules]);

  useEffect(() => {
    const demoKeys = new Set(DEMO_CASES.map((d) => d.key));
    const userAdded = cases.filter((c) => !demoKeys.has(c.key));
    writeStorage('customCases', userAdded);
  }, [cases]);

  useEffect(() => {
    writeStorage('maasConfig', serializeSafeMaasConfig(maasConfig));
  }, [maasConfig]);

  useEffect(() => {
    writeStorage('tourDismissed', tourDismissed);
  }, [tourDismissed]);

  // Idle silent chunk prefetching 700ms after first paint for 0ms instant tab switches
  useEffect(() => {
    const timers: number[] = [];
    const loaders = [
      loadDualCockpit,
      loadBenchmarkView,
      loadOmniDocStudio,
      loadPolicyStudio,
      loadLiveGuardrail,
      loadLedgerView,
      loadIntegrationsView,
    ];
    const startWarmup = () => {
      loaders.forEach((fn, idx) => {
        const id = window.setTimeout(() => {
          fn().catch(() => {});
        }, idx * 140);
        timers.push(id);
      });
    };

    const bootId = window.setTimeout(() => {
      const ric = (window as unknown as { requestIdleCallback?: (cb: () => void) => number })
        .requestIdleCallback;
      if (typeof ric === 'function') {
        ric(startWarmup);
      } else {
        startWarmup();
      }
    }, 700);
    timers.push(bootId);

    return () => timers.forEach((id) => window.clearTimeout(id));
  }, []);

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

  const executeDualAuditForCase = useCallback(
    async (
      target: ChangeRequestInput,
      onProgress?: (progress: LiveAuditProgress) => void
    ): Promise<ArbitrationResult> => {
      const startedAt = Date.now();
      const l2Label =
        maasConfig.mode === 'offline-sandbox'
          ? 'Sandbox-Semantic-v5'
          : maasConfig.model || 'GLM-5.2';
      const l3Label =
        maasConfig.mode === 'offline-sandbox'
          ? 'Sandbox-Arbiter-v5'
          : maasConfig.arbiterModel || 'Qwen3.8-Flash';

      const emit = (patch: Partial<LiveAuditProgress> & Pick<LiveAuditProgress, 'activeStage' | 'steps'>) => {
        onProgress?.({
          issueKey: target.key,
          startedAt,
          l2Model: l2Label,
          l3Model: l3Label,
          ...patch,
        });
      };

      const piiGuard = sanitizePiiForEgress(`${target.summary}\n${target.description}`);
      emit({
        activeStage: 'symbolic',
        steps: [
          {
            id: 'pii',
            label: '01 PII 防火牆脫敏',
            status: 'done',
            detail: piiGuard.totalRedacted > 0 ? `攔截 ${piiGuard.totalRedacted} 處敏感字段` : '無裸露 PII',
          },
          { id: 'symbolic', label: '02 L1 規則引擎 (45%)', status: 'running', detail: '8 域法規掃描中...' },
          { id: 'neural-l2', label: '03 L2 思考大模型 (55%)', status: 'pending', detail: l2Label },
          { id: 'arbiter-l3', label: '04 L3 跨家族異構仲裁', status: 'pending', detail: '分歧時按需觸發' },
          { id: 'fusion', label: '05 Conformal 門禁融合', status: 'pending' },
        ],
      });

      const ruleReport = auditFinancialChange(target, REGULATORY_SOPS, {
        policyProfile,
        customRules,
      });

      emit({
        activeStage: 'neural-l2',
        preliminaryRuleScore: ruleReport.riskScore,
        preliminaryRuleVerdict: ruleReport.complianceStatus,
        steps: [
          {
            id: 'pii',
            label: '01 PII 防火牆脫敏',
            status: 'done',
            detail: piiGuard.totalRedacted > 0 ? `攔截 ${piiGuard.totalRedacted} 處敏感字段` : '無裸露 PII',
          },
          {
            id: 'symbolic',
            label: '02 L1 規則引擎 (45%)',
            status: 'done',
            detail: `${ruleReport.riskScore}/100 · ${ruleReport.complianceStatus}`,
          },
          {
            id: 'neural-l2',
            label: '03 L2 思考大模型 (55%)',
            status: 'running',
            detail: `調用 ${l2Label} 推理中...`,
          },
          { id: 'arbiter-l3', label: '04 L3 跨家族異構仲裁', status: 'pending', detail: '等待 L2 分歧檢測' },
          { id: 'fusion', label: '05 Conformal 門禁融合', status: 'pending' },
        ],
      });

      const { round1 } = await runSemanticAuditRound1(target, REGULATORY_SOPS, customRules, maasConfig);
      const conflict = detectConflict(ruleReport, round1);

      let round2 = null;
      if (conflict.hasConflict) {
        emit({
          activeStage: 'arbiter-l3',
          preliminaryRuleScore: ruleReport.riskScore,
          preliminaryRuleVerdict: ruleReport.complianceStatus,
          steps: [
            {
              id: 'pii',
              label: '01 PII 防火牆脫敏',
              status: 'done',
              detail: piiGuard.totalRedacted > 0 ? `攔截 ${piiGuard.totalRedacted} 處敏感字段` : '無裸露 PII',
            },
            {
              id: 'symbolic',
              label: '02 L1 規則引擎 (45%)',
              status: 'done',
              detail: `${ruleReport.riskScore}/100 · ${ruleReport.complianceStatus}`,
            },
            {
              id: 'neural-l2',
              label: '03 L2 思考大模型 (55%)',
              status: 'done',
              detail: `${round1.semanticScore}/100 (${round1.latencyMs}ms)`,
            },
            {
              id: 'arbiter-l3',
              label: '04 L3 跨家族異構仲裁',
              status: 'running',
              detail: `分歧 ${conflict.scoreGap} 分 → ${l3Label} 終裁中...`,
            },
            { id: 'fusion', label: '05 Conformal 門禁融合', status: 'pending' },
          ],
        });
        round2 = await runCrossExaminationRound2(target, ruleReport, round1, conflict, maasConfig);
      }

      emit({
        activeStage: 'fusion',
        preliminaryRuleScore: ruleReport.riskScore,
        preliminaryRuleVerdict: ruleReport.complianceStatus,
        steps: [
          {
            id: 'pii',
            label: '01 PII 防火牆脫敏',
            status: 'done',
            detail: piiGuard.totalRedacted > 0 ? `攔截 ${piiGuard.totalRedacted} 處敏感字段` : '無裸露 PII',
          },
          {
            id: 'symbolic',
            label: '02 L1 規則引擎 (45%)',
            status: 'done',
            detail: `${ruleReport.riskScore}/100 · ${ruleReport.complianceStatus}`,
          },
          {
            id: 'neural-l2',
            label: '03 L2 思考大模型 (55%)',
            status: 'done',
            detail: `${round1.semanticScore}/100 (${round1.latencyMs}ms)`,
          },
          {
            id: 'arbiter-l3',
            label: '04 L3 跨家族異構仲裁',
            status: conflict.hasConflict ? 'done' : 'skipped',
            detail: round2
              ? `${round2.modelUsed} (${round2.latencyMs}ms)`
              : '雙引擎共識，跳過 L3 省算力',
          },
          { id: 'fusion', label: '05 Conformal 門禁融合', status: 'running', detail: '生成終裁與審計證據...' },
        ],
      });

      const fused = fuseDualEngineResults(ruleReport, round1, round2, piiGuard, { policyProfile });
      emit({
        activeStage: 'done',
        preliminaryRuleScore: ruleReport.riskScore,
        preliminaryRuleVerdict: ruleReport.complianceStatus,
        steps: [
          {
            id: 'pii',
            label: '01 PII 防火牆脫敏',
            status: 'done',
            detail: piiGuard.totalRedacted > 0 ? `攔截 ${piiGuard.totalRedacted} 處敏感字段` : '無裸露 PII',
          },
          {
            id: 'symbolic',
            label: '02 L1 規則引擎 (45%)',
            status: 'done',
            detail: `${ruleReport.riskScore}/100 · ${ruleReport.complianceStatus}`,
          },
          {
            id: 'neural-l2',
            label: '03 L2 思考大模型 (55%)',
            status: 'done',
            detail: `${round1.semanticScore}/100 (${round1.latencyMs}ms)`,
          },
          {
            id: 'arbiter-l3',
            label: '04 L3 跨家族異構仲裁',
            status: conflict.hasConflict ? 'done' : 'skipped',
            detail: round2 ? `${round2.modelUsed} (${round2.latencyMs}ms)` : '無分歧跳過 L3',
          },
          {
            id: 'fusion',
            label: '05 Conformal 門禁融合',
            status: 'done',
            detail: `${fused.finalVerdict} (${fused.fusedScore}/100)`,
          },
        ],
      });
      return fused;
    },
    [policyProfile, customRules, maasConfig]
  );

  // Auto-run lightweight dual-engine preview when entering Cockpit in Zero-Key Sandbox mode
  useEffect(() => {
    if (activeNav !== 'cockpit') return;
    if (maasConfig.mode !== 'offline-sandbox') return;
    if (arbitrationsByKey[selectedKey]) return;
    if (autoAuditingKeyRef.current === selectedKey) return;
    const target = cases.find((c) => c.key === selectedKey);
    if (!target) return;

    autoAuditingKeyRef.current = selectedKey;
    setIsRunningAudit(true);
    executeDualAuditForCase(target)
      .then((res) => {
        setArbitrationsByKey((prev) => ({ ...prev, [target.key]: res }));
      })
      .finally(() => {
        autoAuditingKeyRef.current = null;
        setIsRunningAudit(false);
      });
  }, [activeNav, selectedKey, maasConfig.mode, arbitrationsByKey, cases, executeDualAuditForCase]);

  const navigateTo = useCallback((nav: NavTab) => {
    setActiveNav(nav);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }, []);

  const handleSelectCase = useCallback(
    (key: string, tabHint?: CockpitTabId) => {
      setSelectedKey(key);
      if (tabHint) {
        setCockpitTabHint({ tab: tabHint, seq: Date.now() });
      }
      navigateTo('cockpit');
    },
    [navigateTo]
  );

  const handleRunSingleDualAudit = async (target: ChangeRequestInput) => {
    setIsRunningAudit(true);
    try {
      const result = await executeDualAuditForCase(target, setLiveAuditProgress);
      setArbitrationsByKey((prev) => ({ ...prev, [target.key]: result }));
      notify(
        pickLocale(
          locale,
          `${target.key} 完成 5-Agent 雙引擎仲裁：${result.finalVerdict} (${result.fusedScore}/100)`,
          `${target.key} 完成 5-Agent 双引擎仲裁：${result.finalVerdict} (${result.fusedScore}/100)`,
          `${target.key} 5-Agent audit finished: ${result.finalVerdict} (${result.fusedScore}/100)`
        ),
        result.finalVerdict === 'PASS' ? 'success' : 'info'
      );
    } finally {
      setIsRunningAudit(false);
      setLiveAuditProgress(null);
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
      notify(
        pickLocale(
          locale,
          `全量 ${cases.length} 筆金融變更已完成 5-Agent 多智能體雙引擎仲裁`,
          `全量 ${cases.length} 笔金融变更已完成 5-Agent 多智能体双引擎仲裁`,
          `All ${cases.length} change requests audited via 5-Agent Neuro-Symbolic engine`
        ),
        'success'
      );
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
    notify(
      pickLocale(
        locale,
        `${payload.issueKey} 已寫入 SHA-256 防篡改賬本 (${payload.decision})`,
        `${payload.issueKey} 已写入 SHA-256 防篡改账本 (${payload.decision})`,
        `${payload.issueKey} sealed to SHA-256 ledger (${payload.decision})`
      ),
      payload.decision === 'APPROVED' ? 'success' : 'warn'
    );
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
    notify(
      pickLocale(
        locale,
        '已模擬篡改區塊鏈內容：Web Crypto 校驗已實時標紅斷鏈區塊',
        '已模拟篡改区块链内容：Web Crypto 校验已实时标红断链区块',
        'Simulated tamper injected: Web Crypto flagged broken SHA-256 block'
      ),
      'warn'
    );
  };

  const handleRestoreLedger = async () => {
    const fresh = await createSeedLedger();
    setLedgerEntries(fresh);
    notify(
      pickLocale(
        locale,
        '已恢復可信 SHA-256 創世鏈條，Merkle Root 驗簽通過',
        '已恢复可信 SHA-256 创世链条，Merkle Root 验签通过',
        'Verified SHA-256 genesis ledger restored'
      ),
      'success'
    );
  };

  const handleResetDemoState = async () => {
    clearStorage();
    setPolicyProfile('standard');
    setCustomRules([]);
    setCases(DEMO_CASES);
    setSelectedKey('HKB-2026-004');
    setArbitrationsByKey({});
    setTourDismissed(false);
    setMaasConfig({ ...DEFAULT_MAAS_CONFIG });
    const fresh = await createSeedLedger();
    setLedgerEntries(fresh);
    navigateTo('hub');
    notify(
      pickLocale(
        locale,
        '已重置全部演示狀態、規則庫與 SHA-256 賬本至出廠最佳狀態',
        '已重置全部演示状态、规则库与 SHA-256 账本至出厂最佳状态',
        'Demo workspace, custom rules, and SHA-256 ledger restored to clean defaults'
      ),
      'info'
    );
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
      const result = await executeDualAuditForCase(updatedCase, setLiveAuditProgress);
      setArbitrationsByKey((prev) => ({ ...prev, [issueKey]: result }));
      notify(
        pickLocale(
          locale,
          `已套用整改補丁並重跑複審：${result.finalVerdict} (${result.fusedScore}/100)`,
          `已套用整改补丁并重跑复审：${result.finalVerdict} (${result.fusedScore}/100)`,
          `Remediation applied & re-audited: ${result.finalVerdict} (${result.fusedScore}/100)`
        ),
        result.finalVerdict === 'PASS' ? 'success' : 'info'
      );
    } finally {
      setIsRunningAudit(false);
      setLiveAuditProgress(null);
    }
  };

  const handleSendOmniDocToCockpit = async (created: ChangeRequestInput) => {
    setCases((prev) => [created, ...prev]);
    setSelectedKey(created.key);
    navigateTo('cockpit');
    await handleRunSingleDualAudit(created);
  };

  const navItems: Array<{ id: NavTab; label: string; icon: React.ReactNode }> = [
    { id: 'hub', label: t(locale, 'navHub'), icon: <LayoutDashboard className="w-4 h-4" /> },
    { id: 'cockpit', label: t(locale, 'navCockpit'), icon: <Cpu className="w-4 h-4" /> },
    { id: 'omnidoc', label: t(locale, 'navOmniDoc'), icon: <ScanLine className="w-4 h-4" /> },
    { id: 'policy', label: t(locale, 'navPolicy'), icon: <BookOpen className="w-4 h-4" /> },
    { id: 'guardrail', label: t(locale, 'navGuardrail'), icon: <ArrowRightLeft className="w-4 h-4" /> },
    { id: 'ledger', label: t(locale, 'navLedger'), icon: <Link2 className="w-4 h-4" /> },
    { id: 'benchmark', label: t(locale, 'navBenchmark'), icon: <BarChart3 className="w-4 h-4" /> },
    { id: 'integrate', label: t(locale, 'navIntegrate'), icon: <CloudLightning className="w-4 h-4" /> },
  ];

  // Global Ctrl+K / Cmd+K quick-command palette
  const allCommands = useMemo<QuickCommandItem[]>(() => {
    const navCmds: QuickCommandItem[] = navItems.map((n) => ({
      id: `nav-${n.id}`,
      group: pickLocale(locale, '功能模塊', '功能模块', 'Workspaces'),
      title: n.label,
      subtitle: pickLocale(locale, '切換至此工作區', '切换至此工作区', 'Switch workspace view'),
      keywords: `${n.id} ${n.label}`,
      action: () => navigateTo(n.id),
    }));

    const caseCmds: QuickCommandItem[] = cases.map((c) => ({
      id: `case-${c.key}`,
      group: pickLocale(locale, '金融變更工單', '金融变更工单', 'Change Requests'),
      title: `${c.key} — ${locale === 'en' ? c.summaryEn || c.summary : c.summary}`,
      subtitle: `${c.systemName || 'HKMA'} · ${reportsByKey[c.key]?.complianceStatus || ''}`,
      keywords: `${c.key} ${c.summary} ${c.summaryEn || ''} ${c.systemName || ''} ${c.jurisdiction || ''}`,
      action: () => handleSelectCase(c.key),
    }));

    const quickActions: QuickCommandItem[] = [
      {
        id: 'act-run-all',
        group: pickLocale(locale, '快捷動作', '快捷动作', 'Quick Actions'),
        title: t(locale, 'runAllDualBtn'),
        subtitle: pickLocale(locale, '一鍵壓測全部纳管變更', '一键压测全部纳管变更', 'Audit all governed cases'),
        keywords: 'batch audit run all 压测 批量',
        action: () => {
          navigateTo('hub');
          handleRunAllDual();
        },
      },
      {
        id: 'act-redteam',
        group: pickLocale(locale, '快捷動作', '快捷动作', 'Quick Actions'),
        title: pickLocale(
          locale,
          '直達紅隊反注入壓測 (HKB-2026-005)',
          '直达红队反注入压测 (HKB-2026-005)',
          'Open Red-Team Anti-Injection Stress Test (HKB-2026-005)'
        ),
        subtitle: 'Prompt Injection + PII Egress Firewall',
        keywords: 'red team injection override pii 紅隊 注入',
        action: () => handleSelectCase('HKB-2026-005', 'redteam'),
      },
      {
        id: 'act-reset',
        group: pickLocale(locale, '快捷動作', '快捷动作', 'Quick Actions'),
        title: t(locale, 'resetDemoBtn'),
        subtitle: pickLocale(locale, '清空緩存並恢復出廠演示數據', '清空缓存并恢复出厂演示数据', 'Restore defaults'),
        keywords: 'reset demo 重置 恢复',
        action: () => {
          handleResetDemoState();
        },
      },
    ];

    return [...quickActions, ...navCmds, ...caseCmds];
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [locale, cases, reportsByKey]);

  const filteredCommands = useMemo(() => {
    const q = cmdQuery.trim().toLowerCase();
    if (!q) return allCommands.slice(0, 12);
    return allCommands.filter((c) => `${c.title} ${c.subtitle} ${c.keywords}`.toLowerCase().includes(q)).slice(0, 14);
  }, [allCommands, cmdQuery]);

  useEffect(() => {
    setCmdCursor(0);
  }, [cmdQuery, cmdOpen]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setCmdOpen((prev) => !prev);
      } else if (e.key === 'Escape' && cmdOpen) {
        setCmdOpen(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [cmdOpen]);

  useEffect(() => {
    if (cmdOpen) {
      setCmdQuery('');
      window.setTimeout(() => cmdInputRef.current?.focus(), 20);
    }
  }, [cmdOpen]);

  const runSelectedCommand = (item: QuickCommandItem | undefined) => {
    if (!item) return;
    setCmdOpen(false);
    item.action();
  };

  const navGroups: Array<{
    title: string;
    items: Array<{ id: NavTab; label: string; icon: React.ReactNode }>;
  }> = [
    {
      title: pickLocale(locale, '日常合規工作台', '日常合规工作台', 'Compliance Workspace'),
      items: navItems.slice(0, 3),
    },
    {
      title: pickLocale(locale, '實時防護與規則', '实时防护与规则', 'Guardrails & Rules'),
      items: navItems.slice(3, 5),
    },
    {
      title: pickLocale(locale, '證據與實測背書', '证据与实测背书', 'Audit & Proof'),
      items: navItems.slice(5, 8),
    },
  ];

  return (
    <div className="min-h-screen flex fg-natural-canvas text-[#1D2926]">
      {/* Left Natural Warm-Paper Sidebar */}
      <aside className="hidden lg:flex lg:w-[264px] lg:flex-col bg-[#FBFBF8] text-[#1D2926] border-r border-[#E6E2D8] shrink-0">
        <div className="px-5 pt-6 pb-5 border-b border-[#ECE8DE]">
          <div className="flex items-center gap-3">
            <BrandLogo size="md" className="shrink-0 shadow-soft rounded-2xl" />
            <div className="min-w-0">
              <div className="text-[15px] font-extrabold tracking-tight text-navy-950 truncate">
                港盾智審 · FinGuard
              </div>
              <div className="text-[11px] text-[#5D6F6A] truncate mt-0.5">
                {pickLocale(locale, '香港及大灣區金融合規助手', '香港及大湾区金融合规助手', 'HK & GBA Compliance Copilot')}
              </div>
            </div>
          </div>
          <div className="mt-4 inline-flex items-center gap-2 px-2.5 py-1 rounded-full bg-[#EEF5F2] border border-[#CFE4DC] text-[11px] text-navy-800 font-semibold">
            <span className="w-1.5 h-1.5 rounded-full bg-emerald-600" />
            <span>香港數碼港 · OC-CS-1039</span>
          </div>
        </div>

        <nav className="flex-1 px-3.5 py-4 space-y-5 overflow-y-auto">
          {navGroups.map((grp) => (
            <div key={grp.title} className="space-y-1">
              <div className="px-3 text-[10.5px] font-bold tracking-wider text-[#7A8883] uppercase">
                {grp.title}
              </div>
              {grp.items.map((item) => {
                const active = activeNav === item.id;
                return (
                  <button
                    key={item.id}
                    onClick={() => navigateTo(item.id)}
                    className={`w-full flex items-center gap-2.5 px-3 py-2.5 rounded-xl text-[12.5px] font-semibold transition-all ${
                      active
                        ? 'bg-navy-900 text-white shadow-soft'
                        : 'text-[#3D4E49] hover:bg-[#EFECE3] hover:text-navy-950'
                    }`}
                  >
                    <span className={active ? 'text-gold-400' : 'text-[#62756F]'}>{item.icon}</span>
                    <span className="truncate">{item.label}</span>
                  </button>
                );
              })}
            </div>
          ))}
        </nav>

        <div className="p-3.5 m-3.5 rounded-2xl bg-[#F3F1EA] border border-[#E4DFD2] text-[11px] space-y-2 text-[#4D5D58]">
          <div className="flex items-center justify-between">
            <span className="font-bold text-navy-900">
              {pickLocale(locale, '本地零出境守護中', '本地零出境守护中', 'Zero-Egress Guard Active')}
            </span>
            <span className="px-1.5 py-0.5 rounded-md bg-white text-[10px] font-semibold text-navy-800 border border-[#E0DBD0]">
              8 域規則
            </span>
          </div>
          <p className="leading-relaxed text-[11px] text-[#60706B]">
            {pickLocale(
              locale,
              '敏感個資本地自動脫敏，合規簽核實時寫入防篡改賬本。',
              '敏感个资本地自动脱敏，合规签核实时写入防篡改账本。',
              'Sensitive PII is redacted locally before any cloud model call.'
            )}
          </p>
          <button
            onClick={handleResetDemoState}
            className="w-full inline-flex items-center justify-center gap-1.5 px-2.5 py-1.5 rounded-xl bg-white hover:bg-[#FAF9F5] border border-[#DDD7C9] text-[#3F4F4A] hover:text-navy-950 text-[11px] font-semibold transition"
          >
            <RotateCcw className="w-3 h-3" />
            {t(locale, 'resetDemoBtn')}
          </button>
        </div>
      </aside>

      {/* Main Workspace */}
      <div className="flex-1 flex flex-col min-w-0">
        {/* Top Bar */}
        <header className="sticky top-0 z-30 bg-[#FBFBF8]/92 backdrop-blur-md border-b border-[#E6E2D8] px-4 sm:px-7 py-3 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <BrandLogo size="sm" className="lg:hidden shrink-0 rounded-xl" />
            <div>
              <h1 className="text-[15px] sm:text-base font-extrabold text-navy-950 tracking-tight">
                {t(locale, 'brandTitle')}
              </h1>
              <p className="text-[11.5px] text-[#61716C]">{t(locale, 'brandSub')}</p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              onClick={() => setCmdOpen(true)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-[#DFDBD0] bg-white hover:bg-[#F4F2EB] text-xs font-semibold text-[#3C4D48] transition shadow-sm"
              title="Ctrl+K / Cmd+K"
            >
              <Command className="w-3.5 h-3.5 text-navy-800" />
              <span className="hidden sm:inline">{t(locale, 'quickJumpBtn')}</span>
              <span className="sm:hidden">Ctrl+K</span>
            </button>

            <span
              className={`px-3 py-1 rounded-full text-xs font-semibold border ${
                maasConfig.mode === 'offline-sandbox'
                  ? 'bg-[#EAF6F1] text-[#145A46] border-[#BBE2D3]'
                  : maasConfig.mode === 'cf-gateway'
                  ? 'bg-[#F3EFFC] text-[#5B3E9E] border-[#D7C9F5]'
                  : 'bg-[#ECF4FA] text-[#1A5276] border-[#C5DDF0]'
              }`}
            >
              {maasConfig.mode === 'offline-sandbox'
                ? t(locale, 'modeBadgeSandbox')
                : maasConfig.mode === 'cf-gateway'
                ? t(locale, 'modeBadgeGateway')
                : t(locale, 'modeBadgeLive')}
            </span>

            <div className="inline-flex items-center gap-0.5 bg-[#EFECE3] rounded-xl p-1 border border-[#E2DDD0]">
              <Globe className="w-3.5 h-3.5 text-[#61716C] ml-1.5 mr-0.5" />
              {(['zh-HK', 'zh-CN', 'en'] as Locale[]).map((loc) => (
                <button
                  key={loc}
                  onClick={() => setLocale(loc)}
                  className={`px-2.5 py-1 rounded-lg text-xs font-semibold transition ${
                    locale === loc
                      ? 'bg-white text-navy-950 shadow-sm'
                      : 'text-[#596964] hover:text-navy-950'
                  }`}
                >
                  {LOCALE_LABELS[loc]}
                </button>
              ))}
            </div>
          </div>
        </header>

        {/* Mobile Nav Strip */}
        <div className="lg:hidden flex overflow-x-auto gap-2 px-4 py-2.5 bg-[#FBFBF8] border-b border-[#E6E2D8]">
          {navItems.map((item) => (
            <button
              key={item.id}
              onClick={() => navigateTo(item.id)}
              className={`shrink-0 inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-bold ${
                activeNav === item.id ? 'bg-navy-900 text-white' : 'bg-[#EFECE3] text-[#3D4E49]'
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
              <div className="space-y-4 animate-pulse">
                <div className="h-24 rounded-2xl bg-slate-200/80" />
                <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                  <div className="h-32 rounded-2xl bg-slate-200/70" />
                  <div className="h-32 rounded-2xl bg-slate-200/70" />
                  <div className="h-32 rounded-2xl bg-slate-200/70" />
                </div>
                <div className="h-64 rounded-2xl bg-slate-200/60" />
              </div>
            }
          >
            <div key={activeNav} className="fg-page-enter">
              {activeNav === 'hub' && (
                <ExecutiveHub
                  locale={locale}
                  cases={cases}
                  reportsByKey={reportsByKey}
                  arbitrationsByKey={arbitrationsByKey}
                  policyProfile={policyProfile}
                  onChangeProfile={setPolicyProfile}
                  ledgerIntegrity={ledgerIntegrity}
                  onSelectCase={handleSelectCase}
                  onRunAllDual={handleRunAllDual}
                  isBatchRunning={isBatchRunning}
                  onAddCase={(newCase) => {
                    setCases((prev) => [newCase, ...prev]);
                    notify(
                      pickLocale(
                        locale,
                        `已納管新金融變更 ${newCase.key} 并完成 8 域初審`,
                        `已纳管新金融变更 ${newCase.key} 并完成 8 域初审`,
                        `Enrolled ${newCase.key} and completed 8-domain audit`
                      ),
                      'success'
                    );
                  }}
                  onJumpNav={navigateTo}
                  tourDismissed={tourDismissed}
                  onDismissTour={() => setTourDismissed(true)}
                  onNotify={notify}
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
                  liveAuditProgress={liveAuditProgress}
                  initialTabHint={cockpitTabHint}
                  onRunDualAudit={handleRunSingleDualAudit}
                  onApplyRemediation={handleApplyRemediation}
                  onRecordDecision={handleRecordDecision}
                  onNotify={notify}
                />
              )}

              {activeNav === 'omnidoc' && (
                <OmniDocStudio
                  locale={locale}
                  maasConfig={maasConfig}
                  onSendToCockpit={handleSendOmniDocToCockpit}
                  onNotify={notify}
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
                  onPublishRules={(newRules) => {
                    setCustomRules((prev) => [...newRules, ...prev]);
                    notify(
                      pickLocale(
                        locale,
                        `已發布 ${newRules.length} 條新規則至 8 域實時審計引擎`,
                        `已发布 ${newRules.length} 条新规则至 8 域实时审计引擎`,
                        `Published ${newRules.length} rule(s) to live 8-Domain engine`
                      ),
                      'success'
                    );
                  }}
                  onDeleteRule={(id) => setCustomRules((prev) => prev.filter((r) => r.id !== id))}
                />
              )}

              {activeNav === 'guardrail' && <LiveGuardrailView locale={locale} />}

              {activeNav === 'ledger' && (
                <LedgerView
                  locale={locale}
                  entries={ledgerEntries}
                  integrity={ledgerIntegrity}
                  cases={cases}
                  reportsByKey={reportsByKey}
                  arbitrationsByKey={arbitrationsByKey}
                  onSimulateTamper={handleSimulateTamper}
                  onRestoreLedger={handleRestoreLedger}
                  onNotify={notify}
                />
              )}

              {activeNav === 'benchmark' && <BenchmarkView locale={locale} />}

              {activeNav === 'integrate' && (
                <IntegrationsView
                  locale={locale}
                  config={maasConfig}
                  ledgerEntries={ledgerEntries}
                  onChangeConfig={setMaasConfig}
                  onNotify={notify}
                />
              )}
            </div>
          </Suspense>
        </main>
      </div>

      {/* Ctrl+K Quick Command Palette */}
      {cmdOpen && (
        <div
          className="fixed inset-0 z-50 bg-slate-950/55 backdrop-blur-sm flex items-start justify-center pt-20 p-4"
          onClick={() => setCmdOpen(false)}
        >
          <div
            className="bg-white rounded-2xl border border-slate-200 shadow-2xl max-w-xl w-full overflow-hidden fg-toast-enter"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center gap-2.5 px-4 py-3 border-b border-slate-200">
              <Search className="w-4 h-4 text-slate-400 shrink-0" />
              <input
                ref={cmdInputRef}
                value={cmdQuery}
                onChange={(e) => setCmdQuery(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'ArrowDown') {
                    e.preventDefault();
                    setCmdCursor((i) => Math.min(filteredCommands.length - 1, i + 1));
                  } else if (e.key === 'ArrowUp') {
                    e.preventDefault();
                    setCmdCursor((i) => Math.max(0, i - 1));
                  } else if (e.key === 'Enter') {
                    e.preventDefault();
                    runSelectedCommand(filteredCommands[cmdCursor]);
                  }
                }}
                placeholder={pickLocale(
                  locale,
                  '搜尋工單編號、監管域、功能模塊或快捷動作...',
                  '搜索工单编号、监管域、功能模块或快捷动作...',
                  'Search ticket IDs, workspaces, or quick actions...'
                )}
                className="flex-1 text-sm outline-none text-slate-900 placeholder:text-slate-400"
              />
              <button
                onClick={() => setCmdOpen(false)}
                className="p-1 rounded-lg text-slate-400 hover:bg-slate-100 hover:text-slate-700"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="max-h-80 overflow-y-auto divide-y divide-slate-100">
              {filteredCommands.length === 0 ? (
                <div className="p-6 text-center text-xs text-slate-500">
                  {pickLocale(locale, '沒有匹配的工單或模塊', '没有匹配的工单或模块', 'No matching results')}
                </div>
              ) : (
                filteredCommands.map((cmd, idx) => (
                  <button
                    key={cmd.id}
                    onClick={() => runSelectedCommand(cmd)}
                    onMouseEnter={() => setCmdCursor(idx)}
                    className={`w-full px-4 py-2.5 text-left flex items-center justify-between gap-3 transition ${
                      idx === cmdCursor ? 'bg-navy-900 text-white' : 'hover:bg-slate-50 text-slate-800'
                    }`}
                  >
                    <div className="min-w-0">
                      <div className="text-[10px] font-bold uppercase tracking-wider opacity-70">
                        {cmd.group}
                      </div>
                      <div className="text-xs font-bold truncate">{cmd.title}</div>
                      <div className="text-[11px] opacity-75 truncate">{cmd.subtitle}</div>
                    </div>
                    <ArrowRight className="w-3.5 h-3.5 shrink-0 opacity-70" />
                  </button>
                ))
              )}
            </div>
            <div className="px-4 py-2 bg-slate-50 border-t border-slate-200 flex items-center justify-between text-[11px] text-slate-500 font-mono">
              <span>↑↓ Navigate · ↵ Select · ESC Close</span>
              <span className="inline-flex items-center gap-1">
                <Sparkles className="w-3 h-3 text-gold-600" />
                FinGuard Command
              </span>
            </div>
          </div>
        </div>
      )}

      {/* Global Toast Notifications */}
      {toasts.length > 0 && (
        <div className="fixed bottom-5 right-5 z-50 flex flex-col gap-2 max-w-sm pointer-events-none">
          {toasts.map((toast) => (
            <div
              key={toast.id}
              className={`pointer-events-auto fg-toast-enter flex items-center gap-2.5 px-4 py-2.5 rounded-xl border shadow-lg text-xs font-semibold ${
                toast.tone === 'warn'
                  ? 'bg-rose-950 text-rose-100 border-rose-700'
                  : toast.tone === 'info'
                  ? 'bg-navy-950 text-white border-navy-700'
                  : 'bg-emerald-950 text-emerald-50 border-emerald-700'
              }`}
            >
              <CheckCircle2
                className={`w-4 h-4 shrink-0 ${
                  toast.tone === 'warn'
                    ? 'text-rose-400'
                    : toast.tone === 'info'
                    ? 'text-gold-500'
                    : 'text-emerald-400'
                }`}
              />
              <span>{toast.message}</span>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

export default App;
