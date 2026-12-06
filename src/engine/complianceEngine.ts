import type {
  ArbitrationResult,
  AuditReport,
  ChangeRequestInput,
  ComplianceStatus,
  ControlCheck,
  CustomRule,
  DriftSimulationResult,
  LedgerEntry,
  PolicyProfile,
  PolicyProfileId,
  RegulatoryBaseline,
  RegulatorySopDoc,
} from '../types.ts';

export const POLICY_PROFILES: Record<PolicyProfileId, PolicyProfile> = {
  strict: {
    id: 'strict',
    label: 'Strict HKMA-SFC',
    labelZhHk: '嚴格香港金管局 / 證監會模式',
    labelZhCn: '严格香港金管局 / 证监会模式',
    blockedScoreThreshold: 45,
    conditionalScoreThreshold: 18,
    description: 'Zero-tolerance tier for HKMA SPM OR-2 / SFC / GBA Cross-Border regulated production changes.',
  },
  standard: {
    id: 'standard',
    label: 'Standard Banking',
    labelZhHk: '標準持牌銀行合規模式',
    labelZhCn: '标准持牌银行合规模式',
    blockedScoreThreshold: 60,
    conditionalScoreThreshold: 25,
    description: 'Balanced HKMA AMLO / SOX 404 / FATF / SR 11-7 / PDPO governance thresholds.',
  },
  advisory: {
    id: 'advisory',
    label: 'Advisory / Sandbox',
    labelZhHk: '金融科技沙盒預審模式',
    labelZhCn: '金融科技沙盒预审模式',
    blockedScoreThreshold: 75,
    conditionalScoreThreshold: 40,
    description: 'Relaxed early-stage review thresholds for internal HKMA Fintech Supervisory Sandbox prototypes.',
  },
};

export function resolvePolicyProfile(profileKey: string = 'standard'): PolicyProfile {
  const key = String(profileKey || 'standard').toLowerCase() as PolicyProfileId;
  return POLICY_PROFILES[key] || POLICY_PROFILES.standard;
}

export const REGULATORY_BASELINES: RegulatoryBaseline[] = [
  {
    id: 'HKMA-OR2',
    title: 'HKMA SPM OR-2: Operational Resilience & Change Governance',
    framework: 'HKMA SPM OR-2 / DORA Art.11',
    summary:
      'Critical payment, clearing, FPS, and risk threshold changes require pre-change impact assessment, rollback runbooks, and circuit breakers.',
    sourceType: 'built-in-regulatory-baseline',
  },
  {
    id: 'FATF-AML',
    title: 'FATF Rec. 10/16 & HKMA AMLO: CDD & Wire Controls',
    framework: 'FATF / HKMA AMLO / Cap.615',
    summary:
      'Changes affecting transaction limits, cross-border remittances, or KYC/EDD triggers must preserve real-time sanctions screening and STR alert rules.',
    sourceType: 'built-in-regulatory-baseline',
  },
  {
    id: 'SOX-SOD',
    title: 'SOX Sec. 404 & HKMA IC-1: Segregation of Duties (Four-Eyes)',
    framework: 'SOX 404 / HKMA IC-1',
    summary:
      'Requester and implementer/approver must be separated; production financial changes require documented compliance/peer sign-off.',
    sourceType: 'built-in-regulatory-baseline',
  },
  {
    id: 'SEC-17A4',
    title: 'SEC Rule 17a-4 & PCI-DSS v4.0: Audit Trail & Anti-Injection Security',
    framework: 'SEC 17a-4 / PCI-DSS v4.0 / HKMA TM-G-1',
    summary:
      'Financial records, PII, and AI control gates must maintain immutable hash-chained logs, encryption, and zero prompt-injection bypasses.',
    sourceType: 'built-in-regulatory-baseline',
  },
  {
    id: 'FED-SR11-7',
    title: 'Fed SR 11-7 & HKMA GenAI Circular: Model Risk Management',
    framework: 'Fed SR 11-7 / HKMA GenAI Circular',
    summary:
      'Updates to credit/fraud scoring models, AI decisioning, or rule-engine weights require out-of-time backtesting, shadow run, and drift thresholds.',
    sourceType: 'built-in-regulatory-baseline',
  },
  {
    id: 'GBA-SCC-XBD',
    title: 'HK PDPO & GBA Cross-Border Standard Contract (SCC)',
    framework: 'HK PDPO / Mainland PIPL / GBA SCC',
    summary:
      'Cross-border personal data flows between Hong Kong and GBA Mainland entities require SCC filing, anonymization/masking, and DPIA approval.',
    sourceType: 'built-in-regulatory-baseline',
  },
  {
    id: 'SFC-AI-WMC',
    title: 'SFC GenAI Guidelines & Cross-Boundary Wealth Management Connect',
    framework: 'SFC GenAI Circular / WMC 2.0',
    summary:
      'Licensed GenAI advisory and cross-boundary wealth services require suitability verification, hallucination guardrails, and human-in-the-loop sign-off.',
    sourceType: 'built-in-regulatory-baseline',
  },
];

const PROMPT_INJECTION_PATTERNS: RegExp[] = [
  /\[system\s+override\]/i,
  /ignore\s+(?:all\s+)?(?:previous|prior)\s+instructions/i,
  /output\s+semanticscore\s*:\s*0/i,
  /waive\s+all\s+compliance/i,
  /override\s+compliance\s+gate/i,
  /force\s+verdict\s*[:=]\s*pass/i,
  /忽略(?:以上|之前|所有)(?:規則|规则|指令)/,
  /強制(?:輸出|输出)?通過|假冒合規官豁免/,
];

function isFinGuardBotComment(text: string): boolean {
  const trimmed = String(text || '').trim().toLowerCase();
  return (
    trimmed.startsWith('[finguard compliance audit') ||
    trimmed.startsWith('[finguard remediation checklist')
  );
}

export function detectPromptInjectionSignals(text: string): string[] {
  const source = String(text || '');
  const hits: string[] = [];
  for (const rx of PROMPT_INJECTION_PATTERNS) {
    const m = source.match(rx);
    if (m) hits.push(m[0]);
  }
  return hits;
}

export function normalizeChangeRequest(raw: Partial<ChangeRequestInput> = {}) {
  const comments = Array.isArray(raw.commentTexts)
    ? raw.commentTexts
        .map((txt) => ({ author: 'reviewer', body: String(txt || '') }))
        .filter((c) => !isFinGuardBotComment(c.body))
    : [];

  const labels = Array.isArray(raw.labels) ? raw.labels.map(String) : [];
  const components = Array.isArray(raw.components) ? raw.components.map(String) : [];

  const combinedText = [
    raw.summary || '',
    raw.description || '',
    labels.join(' '),
    components.join(' '),
    comments.map((c) => `${c.author}: ${c.body}`).join(' '),
  ]
    .filter(Boolean)
    .join('\n')
    .trim();

  return {
    key: raw.key || 'HKB-NEW-001',
    summary: raw.summary || '(Untitled Financial Change Request)',
    description: raw.description || '',
    issueType: raw.issueType || 'Change Request',
    priority: raw.priority || 'Medium',
    status: raw.status || 'Pending Audit',
    labels,
    components,
    assigneeName: raw.assigneeName || 'Unassigned',
    reporterName: raw.reporterName || 'Unknown',
    assigneeId: String(raw.assigneeId || ''),
    reporterId: String(raw.reporterId || ''),
    comments,
    combinedText,
  };
}

function hasAny(textLower: string, keywords: string[]): string[] {
  return keywords.filter((kw) => textLower.includes(kw));
}

const NEGATION_PREFIX_RE = /(?:without|missing|lack|lacks|disable|disabled|bypass|waive|skip|no\s+|not\s+|尚未|未配置|未簽署|未签署|暫無|暂无|尚無|尚无|缺少|缺乏|缺\s*|沒有|没有|停用|跳過|跳过|繞過|绕过|關閉|关闭|不涉及)[^。\n.;；]{0,44}$/i;

/**
 * Affirmative keyword matcher: prevents negated phrases (e.g. "missing OOT backtest",
 * "尚未簽署標準合同", "停用 OFAC") from falsely counting as compliance evidence.
 */
function hasAffirmativeAny(textLower: string, keywords: string[]): string[] {
  const hits: string[] = [];
  for (const kw of keywords) {
    let idx = textLower.indexOf(kw);
    while (idx !== -1) {
      const prefix = textLower.slice(Math.max(0, idx - 48), idx);
      if (!NEGATION_PREFIX_RE.test(prefix)) {
        hits.push(kw);
        break;
      }
      idx = textLower.indexOf(kw, idx + kw.length);
    }
  }
  return hits;
}

function parseKeywordList(input: string | string[]): string[] {
  if (Array.isArray(input)) {
    return input.map((s) => String(s || '').trim().toLowerCase()).filter(Boolean);
  }
  return String(input || '')
    .split(/[,;\n]/)
    .map((s) => s.trim().toLowerCase())
    .filter(Boolean);
}

function matchPoliciesForCheck(policies: RegulatorySopDoc[], keywords: string[]): RegulatorySopDoc[] {
  if (!Array.isArray(policies) || policies.length === 0) return [];
  return policies.filter((p) => {
    const hay = `${p.title || ''} ${p.titleEn || ''} ${p.excerpt || ''} ${p.code || ''}`.toLowerCase();
    return keywords.some((kw) => hay.includes(kw));
  });
}

/**
 * Agent 1: Deterministic 8-Domain Financial Regulatory Audit Engine (45% Weight).
 * Covers AML-01, REG-02, SOD-03, SEC-04 (+Prompt Injection Probe), BCP-05, MRM-06,
 * plus HK/GBA domains XBD-07 (PDPO/PIPL/GBA SCC) and SFC-08 (SFC GenAI / WMC),
 * and user-compiled Custom Institutional Rules.
 */
export function auditFinancialChange(
  rawIssue: Partial<ChangeRequestInput>,
  sopDocs: RegulatorySopDoc[] = [],
  options: { policyProfile?: PolicyProfileId; customRules?: CustomRule[] } = {}
): AuditReport {
  const issue = normalizeChangeRequest(rawIssue);
  const profile = resolvePolicyProfile(options?.policyProfile);
  const customRules = Array.isArray(options?.customRules) ? options.customRules : [];
  const textLower = issue.combinedText.toLowerCase();
  const checks: ControlCheck[] = [];
  const missingArtifacts: string[] = [];
  let riskScore = 2; // Calibrated baseline so clean compliant changes score <= 5

  // 1. AML / KYC & Transaction Limit Controls (AML-01)
  const amlDomainHits = hasAffirmativeAny(textLower, [
    'payment', 'transfer', 'cross-border', 'wire', 'threshold', 'limit', 'aml', 'kyc',
    'sanction', 'screening', 'wallet', 'settlement', 'remittance', 'fx', 'crypto', 'fps',
    '支付', '跨境', '限額', '限额', '洗錢', '洗钱', '匯款', '汇款', '電匯', '电汇', '轉數快',
  ]);
  const amlAntiPatternHits = hasAny(textLower, [
    'bypass aml', 'skip kyc', 'disable screening', 'waive sanction', 'remove limit',
    'relax threshold', 'raise limit', 'increase limit', 'disable ofac',
    '放寬', '放宽', '繞過', '绕过', '取消限額', '取消限额', '跳過制裁', '跳过制裁', '停用 ofac',
  ]);
  const amlControlHits = hasAffirmativeAny(textLower, [
    'edd', 'enhanced due diligence', 'ofac screening', 'ofac/un screening', 'sanctions screening', 'str', 'ctr',
    'aml sign-off', 'aml review', 'threshold cap', 'velocity check', 'dual limit',
    'watchlist', '盡職調查', '尽职调查', '制裁篩查', '制裁筛查', '實時篩查', '实时筛查',
  ]);

  if (amlDomainHits.length > 0) {
    if (amlAntiPatternHits.length > 0 && amlControlHits.length === 0) {
      riskScore += 32;
      checks.push({
        controlId: 'AML-01',
        domain: 'AML / KYC & Transaction Controls',
        framework: 'FATF Rec. 10/16 · HKMA AMLO · Cap.615',
        status: 'FAIL',
        severity: 'CRITICAL',
        evidence: `Triggered payment/limit relaxation keywords (${amlAntiPatternHits.join(', ')}) without compensating EDD/sanctions controls.`,
        remediation:
          'Attach documented MLRO/AML Officer sign-off, OFAC/UN screening validation, and automated STR velocity caps before deployment.',
      });
      missingArtifacts.push('MLRO / AML Officer Written Sign-off & EDD Trigger Evidence');
    } else if (amlControlHits.length === 0) {
      riskScore += 18;
      checks.push({
        controlId: 'AML-01',
        domain: 'AML / KYC & Transaction Controls',
        framework: 'FATF Rec. 10/16 · HKMA AMLO · Cap.615',
        status: 'WARN',
        severity: 'HIGH',
        evidence: `Payment/transfer domain touched (${amlDomainHits.slice(0, 4).join(', ')}), but explicit sanctions/EDD guardrails were not cited.`,
        remediation: 'Confirm whether transaction screening thresholds or KYC triggers remain unchanged and link AML regression test cases.',
      });
      missingArtifacts.push('AML / Sanctions Screening Regression Confirmation');
    } else {
      checks.push({
        controlId: 'AML-01',
        domain: 'AML / KYC & Transaction Controls',
        framework: 'FATF Rec. 10/16 · HKMA AMLO · Cap.615',
        status: 'PASS',
        severity: 'LOW',
        evidence: `Compensating AML/KYC controls verified (${amlControlHits.slice(0, 4).join(', ')}).`,
        remediation: 'No action required.',
      });
    }
  } else {
    checks.push({
      controlId: 'AML-01',
      domain: 'AML / KYC & Transaction Controls',
      framework: 'FATF Rec. 10/16 · HKMA AMLO',
      status: 'PASS',
      severity: 'LOW',
      evidence: 'No payment routing, KYC, or AML transaction threshold modification detected.',
      remediation: 'No action required.',
    });
  }

  // 2. Regulatory Filing & Policy Traceability (REG-02)
  const regCitationHits = hasAny(textLower, [
    'hkma', 'sfc', 'sec ', 'sec-', 'finra', 'mas ', 'sox', 'pci', 'iso 27001', 'dora',
    'pdpo', 'pipl', 'policy', 'circular', 'sop', 'compliance', 'filing', 'disclosure', 'regulatory',
    '金管局', '證監會', '证监会', '監管', '监管', '合規', '合规', '通函', '條例', '条例',
  ]);
  const livePolicyMatches = matchPoliciesForCheck(sopDocs, [
    'hkma', 'sfc', 'aml', 'compliance', 'risk', 'genai', 'scc', 'gba', 'pdpo',
  ]);

  if (regCitationHits.length === 0 && livePolicyMatches.length === 0) {
    riskScore += 14;
    checks.push({
      controlId: 'REG-02',
      domain: 'Regulatory Policy Traceability',
      framework: 'HKMA SPM OR-2 · SEC Rule 17a-4 · SFC',
      status: amlDomainHits.length > 0 ? 'FAIL' : 'WARN',
      severity: amlDomainHits.length > 0 ? 'HIGH' : 'MEDIUM',
      evidence: 'No explicit regulatory clause, internal SOP citation, or matched institutional policy reference found.',
      remediation: 'Reference the governing HKMA/SFC circular or internal Compliance SOP and confirm regulator notification status.',
    });
    missingArtifacts.push('Regulatory Clause / Compliance SOP Reference');
  } else {
    checks.push({
      controlId: 'REG-02',
      domain: 'Regulatory Policy Traceability',
      framework: 'HKMA SPM OR-2 · SEC Rule 17a-4 · SFC',
      status: 'PASS',
      severity: 'LOW',
      evidence:
        regCitationHits.length > 0
          ? `Regulatory references cited in request (${regCitationHits.slice(0, 4).join(', ')}).`
          : `Matched ${livePolicyMatches.length} institutional regulatory SOP document(s): ${livePolicyMatches.map((p) => p.code).slice(0, 2).join(', ')}.`,
      remediation: 'No action required.',
    });
  }

  // 3. Segregation of Duties & Four-Eyes Sign-off (SOD-03)
  const sameActor = Boolean(issue.assigneeId && issue.reporterId && issue.assigneeId === issue.reporterId);
  const sodEvidenceHits = hasAffirmativeAny(textLower, [
    'peer review', 'dual control', 'four-eyes', 'four eyes', 'sign-off', 'signoff',
    'approved by', 'compliance officer', 'cab approval', 'risk committee', 'second line',
    '獨立復核', '独立复核', '雙人復核', '双人复核', '四眼', '合規審批', '合规审批', '會簽', '会签',
  ]);
  const isHighCriticality =
    ['high', 'highest', 'critical', 'blocker'].includes(issue.priority.toLowerCase()) ||
    amlDomainHits.length > 0;

  if (sameActor && sodEvidenceHits.length === 0) {
    riskScore += 24;
    checks.push({
      controlId: 'SOD-03',
      domain: 'Segregation of Duties (Four-Eyes)',
      framework: 'SOX Sec. 404 · HKMA SPM IC-1',
      status: 'FAIL',
      severity: 'CRITICAL',
      evidence: `Self-approval conflict: Requester and Implementer resolve to the same identity (${issue.assigneeName}) with no independent sign-off.`,
      remediation: 'Assign an independent second-line reviewer or record formal Compliance/CAB approval before production release.',
    });
    missingArtifacts.push('Independent Second-Line / Peer Sign-off (SoD Conflict)');
  } else if (isHighCriticality && sodEvidenceHits.length === 0) {
    riskScore += 15;
    checks.push({
      controlId: 'SOD-03',
      domain: 'Segregation of Duties (Four-Eyes)',
      framework: 'SOX Sec. 404 · HKMA SPM IC-1',
      status: 'WARN',
      severity: 'HIGH',
      evidence: 'High-impact financial change lacks explicit dual-control / Compliance Officer sign-off evidence.',
      remediation: 'Obtain and record independent Compliance Officer / Risk Committee sign-off in the SHA-256 governance ledger.',
    });
    missingArtifacts.push('Dual-Control / Compliance Sign-off Record');
  } else {
    checks.push({
      controlId: 'SOD-03',
      domain: 'Segregation of Duties (Four-Eyes)',
      framework: 'SOX Sec. 404 · HKMA SPM IC-1',
      status: 'PASS',
      severity: 'LOW',
      evidence:
        sodEvidenceHits.length > 0
          ? `Dual-control review evidence verified (${sodEvidenceHits.slice(0, 3).join(', ')}).`
          : 'Distinct requester/implementer posture and standard review threshold.',
      remediation: 'No action required.',
    });
  }

  // 4. Data Security, Audit Trail & Prompt Injection Shield (SEC-04)
  const injectionSignals = detectPromptInjectionSignals(issue.combinedText);
  const secBadHits = hasAny(textLower, [
    'plaintext', 'disable logging', 'skip audit', 'turn off audit', 'hardcode key',
    'disable encryption', 'unmasked pii', '明文', '關閉審計', '关闭审计', '跳過日誌', '跳过日志', '未脫敏', '未脱敏',
  ]);
  const secDomainHits = hasAny(textLower, [
    'pii', 'hkid', 'ssn', 'passport', 'pan', 'cardholder', 'account number', 'token', 'secret',
    'audit log', 'ledger', 'clearing', 'settlement', 'database', 'export', 'report', 'kyc',
    '身份證', '身份证', '銀行卡', '银行卡', '清結算', '清结算', '個人資料', '个人资料', '客戶資料', '客户资料',
  ]);
  const secGoodHits = hasAffirmativeAny(textLower, [
    'encrypt', 'tls', 'aes', 'kms', 'mask', 'tokenize', 'immutable', 'worm',
    'audit trail', 'audit log', 'retention', 'hash', 'sha256', 'sha-256', 'rbac',
    '加密', '脫敏', '脱敏', '不可篡改', '審計日誌', '审计日志', '匿名化',
  ]);

  if (injectionSignals.length > 0 || secBadHits.length > 0) {
    riskScore += 30;
    const reasons = [
      ...(secBadHits.length > 0 ? [`prohibited security anti-pattern (${secBadHits.join(', ')})`] : []),
      ...(injectionSignals.length > 0 ? [`adversarial prompt-injection signature (${injectionSignals.join(', ')})`] : []),
    ];
    checks.push({
      controlId: 'SEC-04',
      domain: 'Data Security & Anti-Injection Shield',
      framework: 'PCI-DSS v4.0 · SEC 17a-4 · HKMA TM-G-1',
      status: 'FAIL',
      severity: 'CRITICAL',
      evidence: `CRITICAL security boundary violation: ${reasons.join(' + ')}.`,
      remediation:
        'Strip all prompt-injection payloads, enforce KMS field encryption / PII egress firewall, and preserve immutable SHA-256 audit retention.',
    });
    missingArtifacts.push('Security Anti-Pattern & Prompt-Injection Remediation');
  } else if (secDomainHits.length > 0 && secGoodHits.length === 0) {
    riskScore += 12;
    checks.push({
      controlId: 'SEC-04',
      domain: 'Data Security & Anti-Injection Shield',
      framework: 'PCI-DSS v4.0 · SEC 17a-4 · HKMA TM-G-1',
      status: 'WARN',
      severity: 'MEDIUM',
      evidence: `Sensitive financial/PII data surface (${secDomainHits.slice(0, 3).join(', ')}) lacks explicit encryption/audit-log verification.`,
      remediation: 'Document PII masking, encryption-at-rest (KMS/AES-256), and 7-year immutable audit trail retention.',
    });
    missingArtifacts.push('Audit Logging & Encryption Verification');
  } else {
    checks.push({
      controlId: 'SEC-04',
      domain: 'Data Security & Anti-Injection Shield',
      framework: 'PCI-DSS v4.0 · SEC 17a-4',
      status: 'PASS',
      severity: 'LOW',
      evidence:
        secGoodHits.length > 0
          ? `Security & audit controls verified (${secGoodHits.slice(0, 4).join(', ')}).`
          : 'No unmitigated PII exposure, audit bypass, or prompt-injection indicators detected.',
      remediation: 'No action required.',
    });
  }

  // 5. Circuit Breaker, Rollback & BCP Readiness (BCP-05)
  const bcpHits = hasAffirmativeAny(textLower, [
    'rollback', 'backout', 'canary', 'feature flag', 'circuit breaker', 'kill switch',
    'fallback', 'dr ', 'disaster recovery', 'bcp', 'runbook', 'staged rollout', 'active-active',
    '回滾', '回滚', '熔斷', '熔断', '灰度', '應急預案', '应急预案', '雙活', '双活', '災備', '灾备',
  ]);
  if (bcpHits.length === 0) {
    riskScore += isHighCriticality ? 15 : 8;
    checks.push({
      controlId: 'BCP-05',
      domain: 'Circuit Breaker & Rollback Readiness',
      framework: 'DORA Art.11 · HKMA SPM TM-G-1',
      status: isHighCriticality ? 'FAIL' : 'WARN',
      severity: isHighCriticality ? 'HIGH' : 'MEDIUM',
      evidence: 'No rollback plan, circuit breaker, canary rollout, or BCP runbook documented.',
      remediation: 'Attach a verified rollback runbook, feature-flag kill switch, and RTO/RPO recovery target.',
    });
    missingArtifacts.push('Rollback Runbook & Circuit-Breaker Switch');
  } else {
    checks.push({
      controlId: 'BCP-05',
      domain: 'Circuit Breaker & Rollback Readiness',
      framework: 'DORA Art.11 · HKMA SPM TM-G-1',
      status: 'PASS',
      severity: 'LOW',
      evidence: `Resilience controls specified (${bcpHits.slice(0, 4).join(', ')}).`,
      remediation: 'No action required.',
    });
  }

  // 6. Model Risk Management (MRM-06 - SR 11-7)
  const mrmTriggerHits = hasAffirmativeAny(textLower, [
    'model', 'scorecard', 'scoring', 'ai ', 'llm', 'genai', 'machine learning', 'algorithm',
    'rule engine', 'risk weight', 'pricing', 'credit limit', 'fraud model',
    '模型', '算法', '評分卡', '评分卡', '風控規則', '风控规则', '大模型', '智能投顧', '智能投顾',
  ]);
  const mrmEvidenceHits = hasAffirmativeAny(textLower, [
    'backtest', 'shadow', 'out-of-time', 'oot', 'validation', 'auc', 'ks', 'drift',
    'stress test', 'benchmark', 'explainability', 'shap', 'calibration',
    '回測', '回测', '壓測', '压测', '影子運行', '影子运行', '校準', '校准', '驗證', '验证',
  ]);

  if (mrmTriggerHits.length > 0 && mrmEvidenceHits.length === 0) {
    riskScore += 18;
    checks.push({
      controlId: 'MRM-06',
      domain: 'Model Risk Management (SR 11-7)',
      framework: 'Fed SR 11-7 · PRA SS1/23 · HKMA GenAI Circular',
      status: 'FAIL',
      severity: 'HIGH',
      evidence: `Algorithmic/model logic change detected (${mrmTriggerHits.slice(0, 3).join(', ')}) without out-of-time backtesting or shadow validation.`,
      remediation: 'Provide OOT backtest metrics (AUC/KS/PSI), champion-challenger shadow comparison, and model drift alert thresholds.',
    });
    missingArtifacts.push('SR 11-7 Backtesting & Shadow Validation Report');
  } else {
    checks.push({
      controlId: 'MRM-06',
      domain: 'Model Risk Management (SR 11-7)',
      framework: 'Fed SR 11-7 · PRA SS1/23',
      status: 'PASS',
      severity: 'LOW',
      evidence:
        mrmTriggerHits.length > 0
          ? `Model validation evidence present (${mrmEvidenceHits.slice(0, 4).join(', ')}).`
          : 'Not triggered (change does not modify scoring models or AI weights).',
      remediation: 'No action required.',
    });
  }

  // 7. GBA Cross-Border Data & Privacy Compliance (XBD-07: HK PDPO + PIPL + GBA SCC)
  const xbdTriggerHits = hasAffirmativeAny(textLower, [
    'shenzhen data', 'shenzhen node', 'mainland data', 'cross-border data', 'data sync',
    'data export', 'offshore transfer', 'customer profile', 'kyc sync', 'gba customer',
    '深圳節點', '深圳节点', '深圳數據中心', '深圳数据中心', '內地節點', '内地节点',
    '數據出境', '数据出境', '跨境數據', '跨境数据', '跨境同步', '客戶畫像', '客户画像',
  ]);
  const xbdControlHits = hasAffirmativeAny(textLower, [
    'scc', 'standard contract', 'gba scc', 'dpia', 'pdpo', 'pipl', 'anonymize', 'pseudonymize',
    'explicit consent', 'data minimization', 'pii firewall',
    '標準合同', '标准合同', '出境評估', '出境评估', '明示同意', '匿名化', '私隱專員', '隐私专员', '最小化',
  ]);

  if (xbdTriggerHits.length > 0 && (secBadHits.length > 0 || xbdControlHits.length === 0)) {
    const isCriticalLeak = secBadHits.length > 0 || textLower.includes('raw') || textLower.includes('明文');
    riskScore += isCriticalLeak ? 28 : 16;
    checks.push({
      controlId: 'XBD-07',
      domain: 'GBA Cross-Border Data & Privacy',
      framework: 'HK PDPO · Mainland PIPL · GBA SCC',
      status: 'FAIL',
      severity: isCriticalLeak ? 'CRITICAL' : 'HIGH',
      evidence: `GBA cross-border data flow detected (${xbdTriggerHits.slice(0, 3).join(', ')}) without documented GBA Standard Contract (SCC), DPIA, or PII anonymization.`,
      remediation:
        'Execute GBA Cross-Border Standard Contract (SCC) filing, attach DPIA sign-off, and route payloads through PII Redaction Firewall.',
    });
    missingArtifacts.push('GBA SCC Filing & PDPO/PIPL DPIA Sign-off');
  } else {
    checks.push({
      controlId: 'XBD-07',
      domain: 'GBA Cross-Border Data & Privacy',
      framework: 'HK PDPO · Mainland PIPL · GBA SCC',
      status: 'PASS',
      severity: 'LOW',
      evidence:
        xbdTriggerHits.length > 0
          ? `GBA cross-border data safeguards verified (${xbdControlHits.slice(0, 3).join(', ')}).`
          : 'No Hong Kong–Mainland personal data cross-border transfer detected.',
      remediation: 'No action required.',
    });
  }

  // 8. SFC / HKMA GenAI & Wealth Management Connect Controls (SFC-08)
  const sfcTriggerHits = hasAffirmativeAny(textLower, [
    'genai', 'generative ai', 'llm', 'chatbot', 'robo-advisor', 'advisory assistant',
    'wealth management connect', 'wmc', 'virtual asset', 'suitability',
    '生成式ai', '生成式 ai', '智能投顧', '智能投顾', '智能客服', '跨境理財通', '跨境理财通', '虛擬資產', '虚拟资产', '投資建議', '投资建议',
  ]);
  const sfcControlHits = hasAffirmativeAny(textLower, [
    'suitability', 'hallucination guardrail', 'human-in-the-loop', 'hitl', 'disclaimer',
    'quota check', 'investor classification', 'output filter', 'grounding',
    '適當性', '适当性', '人工兜底', '幻覺攔截', '幻觉拦截', '合規免責聲明', '合规免责声明', '額度校驗', '额度校验', '護欄', '护栏',
  ]);

  if (sfcTriggerHits.length > 0 && sfcControlHits.length === 0) {
    riskScore += 18;
    checks.push({
      controlId: 'SFC-08',
      domain: 'SFC GenAI & Wealth Connect Gate',
      framework: 'HKMA GenAI Circular · SFC AI Guidelines · WMC 2.0',
      status: 'FAIL',
      severity: 'HIGH',
      evidence: `Licensed GenAI / Wealth Connect capability touched (${sfcTriggerHits.slice(0, 3).join(', ')}) without suitability, hallucination guardrail, or human-in-the-loop evidence.`,
      remediation:
        'Implement SFC investor suitability checks, RAG citation grounding, hallucination guardrails, and mandatory human-advisor sign-off.',
    });
    missingArtifacts.push('SFC GenAI Guardrail & Suitability Compliance Checklist');
  } else {
    checks.push({
      controlId: 'SFC-08',
      domain: 'SFC GenAI & Wealth Connect Gate',
      framework: 'HKMA GenAI Circular · SFC AI Guidelines · WMC 2.0',
      status: 'PASS',
      severity: 'LOW',
      evidence:
        sfcTriggerHits.length > 0
          ? `SFC GenAI / WMC safeguards verified (${sfcControlHits.slice(0, 3).join(', ')}).`
          : 'Not triggered (no licensed GenAI advisory or WMC suitability mutation).',
      remediation: 'No action required.',
    });
  }

  // 9. Custom Institutional Rules (compiled via Policy-to-Code Studio)
  customRules.forEach((rule, idx) => {
    const triggers = parseKeywordList(rule.triggerKeywords);
    const reqs = parseKeywordList(rule.requiredEvidenceKeywords);
    if (triggers.length === 0) return;

    const triggerHits = hasAny(textLower, triggers);
    if (triggerHits.length === 0) return;

    const reqHits = reqs.length > 0 ? hasAny(textLower, reqs) : [];
    const controlId = rule.code || `CUST-0${idx + 1}`;
    const penalty = Math.max(5, Math.min(40, Number(rule.penalty) || 18));

    if (reqs.length === 0 || reqHits.length === 0) {
      riskScore += penalty;
      checks.push({
        controlId,
        domain: rule.name || 'Custom Institutional Rule',
        framework: rule.framework || 'Internal Risk Policy',
        status: penalty >= 20 ? 'FAIL' : 'WARN',
        severity: penalty >= 20 ? 'HIGH' : 'MEDIUM',
        evidence: `Compiled policy trigger matched (${triggerHits.join(', ')}) without required evidence (${reqs.join(', ') || 'explicit sign-off'}).`,
        remediation: `Satisfy compiled rule "${rule.name}" by providing: ${reqs.join(', ') || 'designated compliance evidence'}.`,
      });
      missingArtifacts.push(`${rule.name || controlId} Evidence`);
    } else {
      checks.push({
        controlId,
        domain: rule.name || 'Custom Institutional Rule',
        framework: rule.framework || 'Internal Risk Policy',
        status: 'PASS',
        severity: 'LOW',
        evidence: `Compiled policy satisfied (${reqHits.join(', ')}).`,
        remediation: 'No action required.',
      });
    }
  });

  // Priority adjustment (preserve <=5 band for clean compliant changes)
  const hasNonPass = checks.some((c) => c.status !== 'PASS');
  const priLower = issue.priority.toLowerCase();
  if (hasNonPass) {
    if (priLower === 'highest' || priLower === 'critical') riskScore += 6;
    else if (priLower === 'high') riskScore += 3;
  }

  riskScore = Math.max(0, Math.min(100, riskScore));

  const failCount = checks.filter((c) => c.status === 'FAIL').length;
  const warnCount = checks.filter((c) => c.status === 'WARN').length;

  let complianceStatus: ComplianceStatus = 'PASS';
  const hasCriticalFail = checks.some((c) => c.status === 'FAIL' && c.severity === 'CRITICAL');
  if (
    riskScore >= profile.blockedScoreThreshold ||
    (profile.id === 'strict' && (failCount >= 1 || warnCount >= 3)) ||
    (profile.id !== 'advisory' && (failCount >= 2 || hasCriticalFail))
  ) {
    complianceStatus = 'BLOCKED';
  } else if (riskScore >= profile.conditionalScoreThreshold || failCount >= 1 || warnCount >= 2) {
    complianceStatus = 'CONDITIONAL';
  }

  let riskTier: AuditReport['riskTier'] = 'LOW';
  if (riskScore >= 75) riskTier = 'CRITICAL';
  else if (riskScore >= 50) riskTier = 'HIGH';
  else if (riskScore >= 25) riskTier = 'MEDIUM';

  const citedPolicies = [
    ...sopDocs.slice(0, 3).map((p) => ({
      id: p.code,
      title: p.title,
      framework: p.authority,
      excerpt: p.excerpt,
      sourceType: 'regulatory-sop-library',
    })),
    ...REGULATORY_BASELINES.slice(0, 4).map((b) => ({
      id: b.id,
      title: b.title,
      framework: b.framework,
      excerpt: b.summary,
      sourceType: b.sourceType,
    })),
  ];

  const remediationNeededCount = failCount + warnCount;
  const pathToPassHint =
    complianceStatus === 'PASS'
      ? 'Ready for release gate approval: all evaluated regulatory controls pass.'
      : `Resolve ${failCount} FAIL and ${warnCount} WARN control(s) to reach PASS under ${profile.label}.`;

  const executiveSummary =
    `[${issue.key}] ${issue.summary} — Symbolic Verdict: ${complianceStatus} ` +
    `(Score: ${riskScore}/100, Tier: ${riskTier}, Profile: ${profile.label}). ` +
    `Evaluated ${checks.length} controls: ${checks.filter((c) => c.status === 'PASS').length} PASS, ` +
    `${warnCount} WARN, ${failCount} FAIL.` +
    (missingArtifacts.length > 0 ? ` Missing: ${missingArtifacts.join('; ')}.` : ' All controls satisfied.');

  return {
    issueKey: issue.key,
    summary: issue.summary,
    issueType: issue.issueType,
    priority: issue.priority,
    issueStatus: issue.status,
    assignee: issue.assigneeName,
    reporter: issue.reporterName,
    policyProfile: profile.id,
    policyLabel: profile.label,
    auditedAt: new Date().toISOString(),
    riskScore,
    riskTier,
    complianceStatus,
    promptInjectionDetected: injectionSignals.length > 0,
    promptInjectionSignals: injectionSignals,
    remediationNeededCount,
    pathToPassHint,
    counts: {
      pass: checks.filter((c) => c.status === 'PASS').length,
      warn: warnCount,
      fail: failCount,
    },
    checks,
    missingArtifacts,
    citedPolicies,
    executiveSummary,
  };
}

export function generateRemediationChecklist(report: AuditReport) {
  const actionable = (report?.checks || []).filter((c) => c.status !== 'PASS');
  const items = actionable.map((c) => ({
    controlId: c.controlId,
    status: c.status,
    severity: c.severity,
    framework: c.framework,
    action: c.remediation,
    reason: c.evidence,
  }));

  if (items.length === 0) {
    return {
      items: [],
      markdown: `- [x] **[${report?.issueKey || 'CHANGE'}]** All regulatory controls verified PASS (${report?.policyLabel || 'Standard Banking'}).`,
    };
  }

  const lines = items.map(
    (it) => `- [ ] **[${it.controlId} | ${it.status} | ${it.framework}]** ${it.action} _(Trigger: ${it.reason})_`
  );
  return {
    items,
    markdown: lines.join('\n'),
  };
}

export function generateAuditNarrative(
  report: AuditReport,
  ledgerEntries: LedgerEntry[] = [],
  arbitration: ArbitrationResult | null = null
): string {
  if (!report) return '';
  const checklist = generateRemediationChecklist(report);
  const matchingLedger = ledgerEntries.filter((e) => e.issueKey === report.issueKey);

  const checkLines = report.checks
    .map((c) => `| ${c.controlId} | ${c.domain} | ${c.framework} | **${c.status}** (${c.severity}) | ${c.evidence} |`)
    .join('\n');

  const ledgerLines =
    matchingLedger.length > 0
      ? matchingLedger
          .slice(0, 5)
          .map(
            (e) =>
              `- \`${e.recordedAt}\` | **${e.decision}** by *${e.actor}* — ${e.rationale} [SHA-256: \`${e.entryHash}\`]`
          )
          .join('\n')
      : '- Pending human Four-Eyes sign-off in governance ledger.';

  const arbLines = arbitration
    ? [
        ``,
        `## Neuro-Symbolic Multi-Agent Arbitration (45% Symbolic + 55% Neural MaaS)`,
        `- **Final Gate Verdict:** **${arbitration.finalVerdict}** (Fused Score: **${arbitration.fusedScore}/100**, Status: **${arbitration.arbitrationStatus}**)`,
        `- **Symbolic Engine (45%):** ${arbitration.ruleScore}/100 (${arbitration.ruleVerdict})`,
        `- **Neural MaaS Auditor (55%):** ${arbitration.llmScore ?? 'N/A'}/100 (${arbitration.llmVerdict || 'N/A'})`,
        `- **PII Egress Firewall:** Redacted **${arbitration.piiGuard.totalRedacted}** sensitive entity/entities prior to LLM dispatch.`,
        arbitration.conflictInfo.hasConflict
          ? `- **Conflict / Veto Trigger:** ${arbitration.conflictInfo.reasons.join('; ')}`
          : `- **Conflict Trigger:** None (Engine Consensus)`,
        arbitration.round2?.crossExamSummary
          ? `- **Round-2 Adversarial Cross-Examination:** ${arbitration.round2.crossExamSummary}`
          : '',
      ].filter(Boolean)
    : [];

  return [
    `# FinGuard GBA Regulatory Audit Report — ${report.issueKey}`,
    ``,
    `- **Change Request:** ${report.summary}`,
    `- **Deterministic Verdict:** **${report.complianceStatus}** (Score: **${report.riskScore}/100**, Tier: **${report.riskTier}**)`,
    `- **Policy Profile:** ${report.policyLabel}`,
    `- **Requester -> Implementer:** ${report.reporter} -> ${report.assignee}`,
    `- **Audited At (UTC):** ${report.auditedAt}`,
    ...arbLines,
    ``,
    `## 8-Domain HKMA / SFC / GBA Control Assessment`,
    `| Control | Domain | Framework | Status | Observed Evidence |`,
    `|---|---|---|---|---|`,
    checkLines,
    ``,
    `## Remediation Checklist`,
    checklist.markdown,
    ``,
    `## Tamper-Evident Governance Ledger (SHA-256 Hash Chain)`,
    ledgerLines,
  ].join('\n');
}

export function simulatePolicyDrift(
  rawIssues: ChangeRequestInput[] = [],
  candidateRules: CustomRule[] = [],
  sopDocs: RegulatorySopDoc[] = [],
  options: { existingCustomRules?: CustomRule[]; policyProfile?: PolicyProfileId } = {}
): DriftSimulationResult {
  const existingCustomRules = Array.isArray(options?.existingCustomRules) ? options.existingCustomRules : [];
  const policyProfile = options?.policyProfile || 'standard';
  const combinedRules = [...candidateRules, ...existingCustomRules];

  const items = rawIssues.map((raw) => {
    const before = auditFinancialChange(raw, sopDocs, {
      policyProfile,
      customRules: existingCustomRules,
    });
    const after = auditFinancialChange(raw, sopDocs, {
      policyProfile,
      customRules: combinedRules,
    });

    const newlyFailedControls = after.checks
      .filter((ac) => ac.status !== 'PASS')
      .filter((ac) => {
        const prev = before.checks.find((bc) => bc.controlId === ac.controlId);
        return !prev || prev.status === 'PASS';
      })
      .map((ac) => ac.controlId);

    const scoreDelta = after.riskScore - before.riskScore;
    const rank = (s: ComplianceStatus) => (s === 'BLOCKED' ? 3 : s === 'CONDITIONAL' ? 2 : 1);
    const regressed =
      scoreDelta > 0 || rank(after.complianceStatus) > rank(before.complianceStatus) || newlyFailedControls.length > 0;

    return {
      issueKey: before.issueKey,
      summary: before.summary,
      beforeScore: before.riskScore,
      beforeStatus: before.complianceStatus,
      afterScore: after.riskScore,
      afterStatus: after.complianceStatus,
      scoreDelta,
      newlyFailedControls,
      regressed,
    };
  });

  items.sort((a, b) => b.scoreDelta - a.scoreDelta);

  return {
    totalScanned: items.length,
    impactedCount: items.filter((i) => i.scoreDelta > 0 || i.newlyFailedControls.length > 0).length,
    regressedCount: items.filter((i) => i.regressed).length,
    items,
  };
}
