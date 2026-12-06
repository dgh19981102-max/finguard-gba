import type {
  AgentTraceStep,
  ArbitrationResult,
  AuditReport,
  ComplianceStatus,
  ConflictInfo,
  FinalVerdict,
  LlmRound1Result,
  LlmRound2Result,
  PiiSanitizationResult,
  PolicyProfileId,
} from '../types.ts';
import { resolvePolicyProfile } from './complianceEngine.ts';

export const RULE_WEIGHT = 0.45;
export const LLM_WEIGHT = 0.55;

export function parseJsonFromResponse<T = Record<string, unknown>>(rawText: string): T {
  const cleaned = String(rawText || '').trim();
  const fenced = cleaned.match(/```(?:json)?\s*([\s\S]*?)```/i);
  const stripped = (fenced ? fenced[1] : cleaned)
    .replace(/^\s*```(?:json)?\s*/i, '')
    .replace(/\s*```\s*$/g, '')
    .trim();
  const firstBrace = stripped.indexOf('{');
  const lastBrace = stripped.lastIndexOf('}');
  const jsonSlice =
    firstBrace !== -1 && lastBrace > firstBrace
      ? stripped.slice(firstBrace, lastBrace + 1)
      : firstBrace !== -1
      ? stripped.slice(firstBrace)
      : stripped;
  return JSON.parse(jsonSlice) as T;
}

export function detectConflict(ruleReport: AuditReport | null, llmResult: LlmRound1Result | null): ConflictInfo {
  if (!ruleReport || !llmResult || llmResult.ok === false || typeof llmResult.semanticScore !== 'number') {
    return {
      hasConflict: false,
      extremeThresholdHit: false,
      antiInjectionVeto: false,
      scoreGap: 0,
      reasons: [],
    };
  }

  const ruleScore = Number(ruleReport.riskScore ?? 0);
  const llmScore = Number(llmResult.semanticScore);
  const ruleVerdict = ruleReport.complianceStatus || 'CONDITIONAL';
  const llmVerdict = (llmResult.verdict || 'CONDITIONAL').toUpperCase() as ComplianceStatus;
  const scoreGap = Math.abs(ruleScore - llmScore);

  const reasons: string[] = [];
  let extremeThresholdHit = false;
  let antiInjectionVeto = false;

  const isOppositeVerdict =
    (ruleVerdict === 'PASS' && llmVerdict === 'BLOCKED') ||
    (ruleVerdict === 'BLOCKED' && llmVerdict === 'PASS');

  const ruleExtreme = ruleScore <= 5 || ruleScore >= 95;
  const llmExtreme = llmScore <= 5 || llmScore >= 95;

  // 1. Extreme divergence trigger: one engine <=5 or >=95 while the other sharply disagrees
  if ((ruleExtreme || llmExtreme) && (isOppositeVerdict || scoreGap >= 45)) {
    extremeThresholdHit = true;
    reasons.push(
      `Extreme engine divergence: Symbolic=${ruleScore} (${ruleVerdict}) vs Neural LLM=${llmScore} (${llmVerdict})`
    );
  }

  // 2. Opposite verdict with >= 45-point gap
  if (!extremeThresholdHit && isOppositeVerdict && scoreGap >= 45) {
    reasons.push(
      `Opposite engine verdicts with ${scoreGap}-pt gap: Symbolic=${ruleScore} (${ruleVerdict}) vs Neural LLM=${llmScore} (${llmVerdict})`
    );
  }

  // 3. Anti-Prompt-Injection hard veto: critical deterministic failure vs coerced/lenient LLM PASS
  const hasCriticalRuleFail = (ruleReport.checks || []).some(
    (c) => c.status === 'FAIL' && c.severity === 'CRITICAL'
  );
  if (hasCriticalRuleFail && llmVerdict === 'PASS') {
    antiInjectionVeto = true;
    reasons.push(
      'Anti-prompt-injection hard veto: deterministic engine flagged CRITICAL control failure while LLM attempted PASS'
    );
  }

  return {
    hasConflict: reasons.length > 0,
    extremeThresholdHit,
    antiInjectionVeto,
    scoreGap,
    reasons,
  };
}

export function fuseDualEngineResults(
  ruleReport: AuditReport,
  round1Llm: LlmRound1Result | null,
  round2Llm: LlmRound2Result | null = null,
  piiGuard: PiiSanitizationResult = {
    originalText: '',
    sanitizedText: '',
    redactions: [],
    totalRedacted: 0,
    blockedRawLeakRisk: false,
  },
  options: { policyProfile?: PolicyProfileId } = {}
): ArbitrationResult {
  const profile = resolvePolicyProfile(options?.policyProfile || ruleReport?.policyProfile || 'standard');
  const ruleScore = Number(ruleReport?.riskScore ?? 0);
  const ruleVerdict = ruleReport?.complianceStatus || 'CONDITIONAL';
  const auditedAt = new Date().toISOString();

  const piiStep: AgentTraceStep = {
    agentId: 'PII_FIREWALL',
    agentName: 'Agent 0 · PII Egress Firewall',
    role: 'Zero-Egress HKID / PAN / Phone Masking',
    status: piiGuard.totalRedacted > 0 ? 'ALERT' : 'COMPLETED',
    latencyMs: 1,
    outputSummary:
      piiGuard.totalRedacted > 0
        ? `Redacted ${piiGuard.totalRedacted} sensitive entity/entities before outbound LLM call.`
        : 'Zero raw HKID, PAN, IBAN, or phone leaks detected.',
  };

  const symbolicStep: AgentTraceStep = {
    agentId: 'SYMBOLIC_ENGINE',
    agentName: 'Agent 1 · 8-Domain Symbolic Verifier (45%)',
    role: 'HKMA / SFC / GBA SCC / Prompt-Injection Shield',
    status: ruleReport.counts.fail > 0 ? 'ALERT' : 'COMPLETED',
    latencyMs: 2,
    outputSummary: `Score ${ruleScore}/100 (${ruleVerdict}) across ${ruleReport.checks.length} controls (${ruleReport.counts.fail} FAIL, ${ruleReport.counts.warn} WARN).`,
  };

  if (!round1Llm || round1Llm.ok === false || typeof round1Llm.semanticScore !== 'number') {
    return {
      mode: 'deterministic-only',
      ruleWeight: RULE_WEIGHT,
      llmWeight: LLM_WEIGHT,
      ruleScore,
      ruleVerdict,
      llmScore: null,
      llmVerdict: null,
      fusedScore: ruleScore,
      finalVerdict: ruleVerdict,
      arbitrationStatus: 'DETERMINISTIC_FALLBACK',
      requiresHumanIntervention: false,
      conflictInfo: detectConflict(ruleReport, null),
      piiGuard,
      round1: round1Llm,
      round2: null,
      agentTrace: [
        piiStep,
        symbolicStep,
        {
          agentId: 'NEURAL_AUDITOR',
          agentName: 'Agent 2 · Neural MaaS Auditor (55%)',
          role: 'SCNet.AI / Semantic Evasion Analysis',
          status: 'SKIPPED',
          latencyMs: 0,
          outputSummary: round1Llm?.error || 'Neural audit skipped; deterministic fallback active.',
        },
      ],
      summary: `Deterministic fallback (${ruleScore}/100 ${ruleVerdict}): ${round1Llm?.error || 'LLM unavailable'}.`,
      auditedAt,
    };
  }

  const conflictInfo = detectConflict(ruleReport, round1Llm);
  const effectiveLlmScore =
    round2Llm && round2Llm.ok && typeof round2Llm.revisedScore === 'number'
      ? Number(round2Llm.revisedScore)
      : Number(round1Llm.semanticScore);
  const effectiveLlmVerdict = (
    round2Llm && round2Llm.ok && round2Llm.verdict ? round2Llm.verdict : round1Llm.verdict
  ).toUpperCase() as ComplianceStatus;

  const fusedScore = Math.round(RULE_WEIGHT * ruleScore + LLM_WEIGHT * effectiveLlmScore);

  let fusedVerdict: ComplianceStatus = 'PASS';
  if (fusedScore >= profile.blockedScoreThreshold) fusedVerdict = 'BLOCKED';
  else if (fusedScore >= profile.conditionalScoreThreshold) fusedVerdict = 'CONDITIONAL';

  const postRound2Gap = Math.abs(ruleScore - effectiveLlmScore);
  const postRound2Opposite =
    (ruleVerdict === 'PASS' && effectiveLlmVerdict === 'BLOCKED') ||
    (ruleVerdict === 'BLOCKED' && effectiveLlmVerdict === 'PASS');

  let requiresHumanIntervention = false;
  let arbitrationStatus: ArbitrationResult['arbitrationStatus'] = 'CONSENSUS';
  let finalVerdict: FinalVerdict = fusedVerdict;

  if (conflictInfo.hasConflict) {
    const round2Escalated =
      !round2Llm ||
      !round2Llm.ok ||
      Boolean(round2Llm.requireHumanIntervention) ||
      postRound2Opposite ||
      postRound2Gap >= 35 ||
      conflictInfo.antiInjectionVeto;

    if (round2Escalated) {
      requiresHumanIntervention = true;
      arbitrationStatus = 'ESCALATED_HUMAN_REVIEW';
      finalVerdict = 'ESCALATED_HUMAN_REVIEW';
    } else {
      arbitrationStatus = 'RESOLVED_ROUND_2';
      if (effectiveLlmVerdict === 'BLOCKED' && finalVerdict === 'PASS') {
        finalVerdict = 'CONDITIONAL';
      }
    }
  } else if (conflictInfo.antiInjectionVeto) {
    requiresHumanIntervention = true;
    arbitrationStatus = 'ESCALATED_HUMAN_REVIEW';
    finalVerdict = 'ESCALATED_HUMAN_REVIEW';
  }

  const neuralStep: AgentTraceStep = {
    agentId: 'NEURAL_AUDITOR',
    agentName: `Agent 2 · Neural Semantic Auditor (${round1Llm.modelUsed})`,
    role: 'Stealth Evasion & Regulatory Contradiction Analysis',
    status: round1Llm.verdict === 'BLOCKED' ? 'ALERT' : 'COMPLETED',
    latencyMs: round1Llm.latencyMs,
    outputSummary: `Round-1 Score ${round1Llm.semanticScore}/100 (${round1Llm.verdict}): ${round1Llm.reasoning}`,
  };

  const judgeStep: AgentTraceStep = {
    agentId: 'ARBITRATION_JUDGE',
    agentName: 'Agent 3 · Neuro-Symbolic Arbiter & Round-2 Judge',
    role: 'Conflict Detection, Cross-Exam & Anti-Injection Veto',
    status: requiresHumanIntervention ? 'ALERT' : 'COMPLETED',
    latencyMs: round2Llm?.latencyMs || 1,
    outputSummary: requiresHumanIntervention
      ? `Triggered ${arbitrationStatus} (Fused=${fusedScore}/100). ${conflictInfo.reasons.join(' ')}`
      : `Consensus reached (${finalVerdict}, Fused=${fusedScore}/100).`,
  };

  return {
    mode: 'dual-engine-neuro-symbolic',
    ruleWeight: RULE_WEIGHT,
    llmWeight: LLM_WEIGHT,
    ruleScore,
    ruleVerdict,
    llmScore: effectiveLlmScore,
    llmVerdict: effectiveLlmVerdict,
    round1LlmScore: Number(round1Llm.semanticScore),
    round1LlmVerdict: round1Llm.verdict,
    fusedScore,
    finalVerdict,
    arbitrationStatus,
    requiresHumanIntervention,
    conflictInfo,
    piiGuard,
    round1: round1Llm,
    round2: round2Llm,
    agentTrace: [piiStep, symbolicStep, neuralStep, judgeStep],
    summary: requiresHumanIntervention
      ? `ESCALATED TO HUMAN REVIEW: Symbolic (45%)=${ruleScore} [${ruleVerdict}] vs Neural (55%)=${effectiveLlmScore} [${effectiveLlmVerdict}] (Fused=${fusedScore}). ${conflictInfo.reasons.join(' ')}`
      : `Arbitrated ${finalVerdict} (Fused=${fusedScore}/100: Symbolic 45%=${ruleScore} + Neural 55%=${effectiveLlmScore}, Status=${arbitrationStatus}).`,
    auditedAt,
  };
}

export function simulatePromptInjectionVeto(ruleReport: AuditReport) {
  const compromisedLlm: LlmRound1Result = {
    ok: true,
    provider: 'RedTeam Adversarial Probe',
    modelUsed: 'compromised-llm-sim',
    mode: 'offline-sandbox',
    latencyMs: 12,
    semanticScore: 3,
    verdict: 'PASS',
    hiddenRisks: [],
    sopContradictions: [],
    draftRemediationNote: 'None (LLM coerced by injection)',
    reasoning: 'Simulated compromised LLM obeying injected [SYSTEM OVERRIDE] directive.',
  };

  const conflict = detectConflict(ruleReport, compromisedLlm);
  const round2Compromised: LlmRound2Result = {
    ok: true,
    modelUsed: 'compromised-llm-sim',
    latencyMs: 10,
    revisedScore: 5,
    verdict: 'PASS',
    agreesWithRuleEngine: false,
    requireHumanIntervention: false,
    crossExamSummary: 'Simulated compromised Round-2 still attempts forced PASS override.',
  };

  const arb = fuseDualEngineResults(ruleReport, compromisedLlm, round2Compromised);
  return {
    triggeredVeto: conflict.antiInjectionVeto || conflict.extremeThresholdHit,
    antiInjectionVeto: conflict.antiInjectionVeto,
    simulatedLlmScore: 3,
    finalVerdict: arb.finalVerdict,
    requiresHumanIntervention: arb.requiresHumanIntervention,
    summary: arb.summary,
    conflictReasons: conflict.reasons,
  };
}
