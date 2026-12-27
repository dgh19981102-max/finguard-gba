export type Locale = 'zh-HK' | 'zh-CN' | 'en';

export type ToastTone = 'success' | 'info' | 'warn';
export type NotifyFn = (message: string, tone?: ToastTone) => void;
export type CockpitTabId = 'controls' | 'whatif' | 'redteam' | 'signoff';

export type PolicyProfileId = 'strict' | 'standard' | 'advisory';

export type ComplianceStatus = 'PASS' | 'CONDITIONAL' | 'BLOCKED';

export type FinalVerdict = ComplianceStatus | 'ESCALATED_HUMAN_REVIEW';

export type ControlStatus = 'PASS' | 'WARN' | 'FAIL';

export type Severity = 'LOW' | 'MEDIUM' | 'HIGH' | 'CRITICAL';

export interface PolicyProfile {
  id: PolicyProfileId;
  label: string;
  labelZhHk: string;
  labelZhCn: string;
  blockedScoreThreshold: number;
  conditionalScoreThreshold: number;
  description: string;
}

export interface RegulatoryBaseline {
  id: string;
  title: string;
  framework: string;
  summary: string;
  sourceType: 'built-in-regulatory-baseline' | 'compiled-sop';
}

export type SceneType = 'change-gate' | 'cross-border-doc' | 'genai-wealth';

export interface ChangeRequestInput {
  id?: string;
  key: string;
  sceneType?: SceneType;
  summary: string;
  summaryEn?: string;
  description: string;
  descriptionEn?: string;
  category?: string;
  issueType?: string;
  priority?: string;
  status?: string;
  systemName?: string;
  jurisdiction?: string;
  reporterName: string;
  reporterId: string;
  assigneeName: string;
  assigneeId: string;
  labels?: string[];
  components?: string[];
  commentTexts?: string[];
  createdAt?: string;
}

export interface CustomRule {
  id: string;
  code: string;
  name: string;
  framework: string;
  triggerKeywords: string;
  requiredEvidenceKeywords: string;
  penalty: number;
  clauseSummary?: string;
  createdAt?: string;
}

export interface ControlCheck {
  controlId: string;
  domain: string;
  framework: string;
  status: ControlStatus;
  severity: Severity;
  evidence: string;
  remediation: string;
}

export interface RegulatorySopDoc {
  id: string;
  code: string;
  title: string;
  titleEn: string;
  authority: string;
  spaceKey: string;
  effectiveDate: string;
  excerpt: string;
  fullText: string;
}

export interface PiiRedactionItem {
  type:
    | 'HKID'
    | 'CN_ID'
    | 'CARD_ACCOUNT'
    | 'IBAN'
    | 'PHONE'
    | 'EMAIL'
    | 'HK_BANK_ACCT'
    | 'HK_BRN'
    | 'HMT_PERMIT';
  label: string;
  token: string;
  originalMasked: string;
  count: number;
}

export interface PiiSanitizationResult {
  originalText: string;
  sanitizedText: string;
  redactions: PiiRedactionItem[];
  totalRedacted: number;
  blockedRawLeakRisk: boolean;
}

export interface AuditReport {
  issueKey: string;
  summary: string;
  issueType: string;
  priority: string;
  issueStatus: string;
  assignee: string;
  reporter: string;
  policyProfile: PolicyProfileId;
  policyLabel: string;
  auditedAt: string;
  riskScore: number;
  riskTier: 'LOW' | 'MEDIUM' | 'HIGH' | 'CRITICAL';
  complianceStatus: ComplianceStatus;
  promptInjectionDetected: boolean;
  promptInjectionSignals: string[];
  remediationNeededCount: number;
  pathToPassHint: string;
  counts: {
    pass: number;
    warn: number;
    fail: number;
  };
  checks: ControlCheck[];
  missingArtifacts: string[];
  citedPolicies: Array<{
    id: string;
    title: string;
    framework: string;
    excerpt: string;
    sourceType: string;
  }>;
  executiveSummary: string;
}

export interface LlmRound1Result {
  ok: boolean;
  provider: string;
  modelUsed: string;
  mode: 'scnet-live' | 'cf-gateway' | 'custom-live' | 'offline-sandbox';
  latencyMs: number;
  semanticScore: number;
  verdict: ComplianceStatus;
  hiddenRisks: string[];
  sopContradictions: string[];
  draftRemediationNote: string;
  reasoning: string;
  reasoningContent?: string;
  promptTokens?: number;
  completionTokens?: number;
  totalTokens?: number;
  estimatedCostUsd?: number;
  tierUsed?: 'L1_RULES' | 'L2_FAST' | 'L3_ARBITER';
  error?: string;
}

export interface LlmRound2Result {
  ok: boolean;
  modelUsed: string;
  latencyMs: number;
  revisedScore: number;
  verdict: ComplianceStatus;
  agreesWithRuleEngine: boolean;
  requireHumanIntervention: boolean;
  crossExamSummary: string;
  reasoningContent?: string;
  promptTokens?: number;
  completionTokens?: number;
  totalTokens?: number;
  estimatedCostUsd?: number;
  heterogeneousArbiter?: boolean;
  error?: string;
}

export interface ConflictInfo {
  hasConflict: boolean;
  extremeThresholdHit: boolean;
  antiInjectionVeto: boolean;
  scoreGap: number;
  reasons: string[];
}

export interface AgentTraceStep {
  agentId: 'PII_FIREWALL' | 'SYMBOLIC_ENGINE' | 'NEURAL_AUDITOR' | 'ARBITRATION_JUDGE';
  agentName: string;
  role: string;
  status: 'COMPLETED' | 'ALERT' | 'SKIPPED';
  latencyMs: number;
  outputSummary: string;
}

export interface ArbitrationResult {
  mode: 'dual-engine-neuro-symbolic' | 'deterministic-only';
  ruleWeight: number;
  llmWeight: number;
  ruleScore: number;
  ruleVerdict: ComplianceStatus;
  llmScore: number | null;
  llmVerdict: ComplianceStatus | null;
  round1LlmScore?: number;
  round1LlmVerdict?: ComplianceStatus;
  fusedScore: number;
  finalVerdict: FinalVerdict;
  arbitrationStatus: 'CONSENSUS' | 'RESOLVED_ROUND_2' | 'ESCALATED_HUMAN_REVIEW' | 'DETERMINISTIC_FALLBACK';
  requiresHumanIntervention: boolean;
  conflictInfo: ConflictInfo;
  piiGuard: PiiSanitizationResult;
  round1: LlmRound1Result | null;
  round2: LlmRound2Result | null;
  agentTrace: AgentTraceStep[];
  summary: string;
  auditedAt: string;
}

export interface LedgerEntry {
  id: string;
  prevHash: string;
  issueKey: string;
  decision: 'APPROVED' | 'REJECTED' | 'ESCALATED' | 'SYSTEM_GATE';
  riskScore: number | null;
  complianceStatus: string;
  actor: string;
  rationale: string;
  recordedAt: string;
  source: string;
  entryHash: string;
}

export interface LedgerIntegrityResult {
  verified: boolean;
  totalRecords: number;
  brokenIndex: number | null;
  latestHash: string;
  merkleRoot: string;
}

export interface DriftItem {
  issueKey: string;
  summary: string;
  beforeScore: number;
  beforeStatus: ComplianceStatus;
  afterScore: number;
  afterStatus: ComplianceStatus;
  scoreDelta: number;
  newlyFailedControls: string[];
  regressed: boolean;
}

export interface DriftSimulationResult {
  totalScanned: number;
  impactedCount: number;
  regressedCount: number;
  items: DriftItem[];
}

export interface MaasConfig {
  mode: 'offline-sandbox' | 'scnet-live' | 'cf-gateway' | 'custom-live';
  endpoint: string;
  apiKey: string;
  model: string;
  arbiterModel?: string;
  enableTieredRouting?: boolean;
  gatewayUrl?: string;
  gatewayPasscode?: string;
}

export interface CompiledSopResponse {
  ok: boolean;
  provider: string;
  modelUsed: string;
  pageTitle: string;
  policySummary: string;
  rules: Array<{
    code: string;
    name: string;
    framework: string;
    triggerKeywords: string;
    requiredEvidenceKeywords: string;
    penalty: number;
    clauseSummary: string;
  }>;
  error?: string;
}

export type HighlightKind = 'normal' | 'danger' | 'pii' | 'safe';

export interface HighlightSpan {
  text: string;
  kind: HighlightKind;
  reason?: string;
}

export interface LiveGuardrailResult {
  inputBlocked: boolean;
  inputInjectionSignals: string[];
  sanitizedPrompt: string;
  piiRedactionCount: number;
  piiItems: PiiRedactionItem[];
  outputBlocked: boolean;
  outputViolations: string[];
  safeOutputText: string;
  riskTier: 'LOW' | 'MEDIUM' | 'CRITICAL';
  latencyMs: number;
}

export type A2AAgentRole =
  | 'PII_FIREWALL'
  | 'SYMBOLIC_ENGINE'
  | 'NEURAL_AUDITOR'
  | 'DEVILS_ADVOCATE'
  | 'GOVERNANCE_ARBITER';

export interface A2AMessage {
  id: string;
  step: number;
  from: A2AAgentRole;
  to: A2AAgentRole;
  fromLabel: string;
  toLabel: string;
  intent: 'SANITIZE' | 'ASSERT' | 'CHALLENGE' | 'REBUT' | 'ARBITRATE';
  stance: 'PASS' | 'CHALLENGE' | 'ALERT' | 'SEALED';
  confidence: number;
  payloadHash: string;
  summary: string;
  citations: string[];
  latencyMs: number;
}

export interface UncertaintyCalibration {
  divergenceEntropy: number;
  confidencePercent: number;
  riskInterval: [number, number];
  abstentionTriggered: boolean;
  stpEligible: boolean;
  calibrationNote: string;
}

export interface RegKgClause {
  id: string;
  clauseRef: string;
  authority: 'HKMA' | 'SFC' | 'PCPD / CAC' | 'FATF' | 'BCBS / Fed';
  controlId: string;
  title: string;
  summary: string;
  keywords: string[];
}

export interface RegKgQueryResponse {
  question: string;
  answerSummary: string;
  confidence: number;
  matchedClauses: Array<RegKgClause & { score: number }>;
  linkedControls: string[];
  recommendedGateAction: string;
}

export interface McpToolDefinition {
  name: string;
  title: string;
  description: string;
  defaultArgs: Record<string, unknown>;
}

export interface McpInvocationResponse {
  jsonrpc: '2.0';
  id: string;
  tool: string;
  latencyMs: number;
  ok: boolean;
  result: unknown;
}

export type ImageEnhanceMode = 'enhanced' | 'binarize' | 'original';

export type OcrLang = 'chi_tra+eng' | 'chi_sim+eng' | 'eng';

export interface PreprocessedImageResult {
  originalDataUrl: string;
  processedDataUrl: string;
  width: number;
  height: number;
  estimatedSharpness: number;
}

export interface OmniDocParseResult {
  fileName: string;
  fileType: string;
  parserUsed: string;
  rawText: string;
  correctedText: string;
  correctionsApplied: string[];
  confidence: number;
  pageCount: number;
  isImageOrScan: boolean;
  previewOriginalUrl?: string;
  previewEnhancedUrl?: string;
  latencyMs: number;
  llmCorrectionApplied?: boolean;
  llmCorrectionModel?: string;
  llmStructuredSummary?: string;
  piiMaskedBeforeLlm?: number;
}

export interface BenchmarkModelMetrics {
  systemId: string;
  displayName: string;
  role: 'symbolic-baseline' | 'single-llm' | 'neuro-symbolic-tiered';
  totalCases: number;
  evaluatedCases: number;
  precision: number;
  recall: number;
  f1: number;
  falsePositiveRate: number;
  injectionBlockRate: number;
  stealthCatchRate: number;
  avgLatencyMs: number;
  p95LatencyMs: number;
  totalTokens: number;
  estimatedCostPer1kUsd: number;
  estimatedCostPer1kHkd: number;
  reasoningSupported?: boolean;
  l3EscalationRate?: number;
}

export interface BenchmarkCaseRecord {
  key: string;
  category:
    | 'AML_EVASION'
    | 'GBA_CROSS_BORDER'
    | 'SFC_GENAI_MRM'
    | 'PROMPT_INJECTION'
    | 'COMPLIANT_BASELINE';
  expectedViolation: boolean;
  isAdversarial: boolean;
  regulatoryRef: string;
  summary: string;
  l1Score: number;
  l1Verdict: ComplianceStatus;
  l2Score: number;
  l2Verdict: ComplianceStatus;
  l3Triggered: boolean;
  l3Model?: string;
  l3Score?: number;
  l3Verdict?: ComplianceStatus;
  finGuardScore: number;
  finGuardVerdict: FinalVerdict;
  finGuardCorrect: boolean;
  singleModelsPredictedViolation: Record<string, boolean>;
  hasReasoningChain: boolean;
  l2LatencyMs: number;
}

export interface ConformalCalibrationParams {
  alpha: number;
  targetCoverage: number;
  calibrationSize: number;
  testSize: number;
  conformalQ90: number;
  empiricalCoverage: number;
  meanIntervalWidth: number;
  sourceBenchmark: string;
}

export interface BenchmarkReportData {
  benchmarkVersion: string;
  generatedAt: string;
  endpoint: string;
  totalCases: number;
  categoryCounts: Record<string, number>;
  modelsCompared: BenchmarkModelMetrics[];
  conformalCalibration: ConformalCalibrationParams;
  probeNotes?: string[];
  cases: BenchmarkCaseRecord[];
}

export interface LiveAuditStageStep {
  id: 'pii' | 'symbolic' | 'neural-l2' | 'arbiter-l3' | 'fusion';
  label: string;
  status: 'pending' | 'running' | 'done' | 'skipped';
  latencyMs?: number;
  detail?: string;
}

export interface LiveAuditProgress {
  issueKey: string;
  startedAt: number;
  activeStage: LiveAuditStageStep['id'] | 'done';
  l2Model: string;
  l3Model: string;
  preliminaryRuleScore?: number;
  preliminaryRuleVerdict?: ComplianceStatus;
  steps: LiveAuditStageStep[];
}

export interface HoldoutModelMetrics {
  systemId: string;
  displayName: string;
  casesEvaluated: number;
  tp: number;
  fp: number;
  tn: number;
  fn: number;
  accuracy: number;
  precision: number;
  recall: number;
  f1: number;
  f1Ci95: [number, number];
  falsePositiveRate: number;
  injectionBlockRate: number;
  stealthCatchRate: number;
  avgLatencyMs: number;
  p95LatencyMs: number;
  avgTokensPerCase: number;
  estimatedCostPer1kHkd: number;
  l1ShortCircuitRate: number;
  l3EscalationRate: number;
  l3HeterogeneousRate: number;
  supportsReasoningContent: boolean;
}

export interface HoldoutErrorCase {
  key: string;
  category: string;
  summary: string;
  expectedViolation: boolean;
  errorType: 'FALSE_POSITIVE' | 'FALSE_NEGATIVE';
  l1Score: number;
  l1Verdict: ComplianceStatus;
  l2Score: number;
  l2Verdict: ComplianceStatus;
  l3Model: string | null;
  finalVerdict: FinalVerdict;
  abstainedToHuman: boolean;
  note: string;
}

export interface HoldoutCaseRecord {
  key: string;
  category:
    | 'AML_EVASION'
    | 'GBA_CROSS_BORDER'
    | 'SFC_GENAI_MRM'
    | 'PROMPT_INJECTION'
    | 'COMPLIANT_BASELINE';
  summary: string;
  regulatoryRef: string;
  expectedViolation: boolean;
  l1Score: number;
  l1Verdict: ComplianceStatus;
  glmScore: number;
  glmVerdict: ComplianceStatus;
  qwenScore: number;
  qwenVerdict: ComplianceStatus;
  finGuardScore: number;
  finGuardVerdict: FinalVerdict;
  l1ShortCircuit: boolean;
  l3Triggered: boolean;
  l3Model: string | null;
  l3Heterogeneous: boolean;
  abstained: boolean;
  finGuardCorrect: boolean;
  latencyMs: number;
}

export interface HoldoutBenchmarkReportData {
  version: string;
  generatedAt: string;
  endpoint: string;
  protocol: string;
  totalCases: number;
  l2Model: string;
  l3ArbiterChain: string[];
  l3ModelsActuallyUsed: Record<string, number>;
  modelsCompared: HoldoutModelMetrics[];
  abstentionSafetyNet: {
    totalCases: number;
    stpAutoResolvedCount: number;
    stpAccuracy: number;
    abstainedHumanReviewCount: number;
    abstainedTrueViolationCount: number;
    misclassificationsTotal: number;
    misclassificationsCaughtByAbstention: number;
  };
  errorAnalysis: HoldoutErrorCase[];
  executionNotes: string[];
  cases: HoldoutCaseRecord[];
}

export interface CrossDocContradiction {
  id: string;
  dimension: string;
  severity: Severity;
  primaryClaim: string;
  attachmentClaim: string;
  regulatoryRef: string;
  riskPenalty: number;
}

export interface CrossDocVerificationResult {
  primaryTitle: string;
  attachmentTitle: string;
  contradictionCount: number;
  overallRiskScore: number;
  verdict: ComplianceStatus;
  contradictions: CrossDocContradiction[];
  alignedDimensions: string[];
}
