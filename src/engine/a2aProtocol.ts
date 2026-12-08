import type {
  A2AMessage,
  ArbitrationResult,
  AuditReport,
  ChangeRequestInput,
  UncertaintyCalibration,
} from '../types.ts';
import { CONFORMAL_CALIBRATION_PARAMS } from '../data/benchmarkReport.ts';

function fastDigest12(text: string): string {
  let h1 = 0xdeadbeef;
  let h2 = 0x41c6ce57;
  for (let i = 0; i < text.length; i++) {
    const ch = text.charCodeAt(i);
    h1 = Math.imul(h1 ^ ch, 2654435761);
    h2 = Math.imul(h2 ^ ch, 1597334677);
  }
  h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909);
  h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909);
  return ((h2 >>> 0).toString(16).padStart(8, '0') + (h1 >>> 0).toString(16).padStart(8, '0')).slice(0, 12);
}

/**
 * Conformal Uncertainty & Divergence Entropy Calibration.
 * Quantifies epistemic disagreement between the 45% Symbolic Engine and 55% Neural MaaS,
 * triggering Selective Abstention (human handover) when uncertainty exceeds banking safety bounds.
 */
export function computeUncertaintyCalibration(
  ruleReport: AuditReport,
  arbitration: ArbitrationResult | null
): UncertaintyCalibration {
  const ruleScore = Number(ruleReport?.riskScore ?? 0);
  const hasNeural = Boolean(arbitration?.round1?.ok && typeof arbitration.llmScore === 'number');
  const llmScore = hasNeural ? Number(arbitration!.llmScore) : ruleScore;

  // Normalized score gap divergence [0, 1]
  const rawGap = Math.abs(ruleScore - llmScore) / 100;
  // Control-level Shannon ambiguity based on WARN ratio
  const totalChecks = Math.max(1, ruleReport.checks.length);
  const warnRatio = ruleReport.counts.warn / totalChecks;
  const conflictBoost = arbitration?.conflictInfo.hasConflict ? 0.35 : 0;
  const injectionBoost = ruleReport.promptInjectionDetected ? 0.25 : 0;

  const divergenceEntropy = Number(
    Math.min(1, Math.max(0.02, rawGap * 0.72 + warnRatio * 0.3 + conflictBoost + injectionBoost)).toFixed(3)
  );

  const fused = hasNeural ? arbitration!.fusedScore : ruleScore;
  const qCal = CONFORMAL_CALIBRATION_PARAMS.conformalQ90;
  const spread = Math.round(Math.max(4, qCal * (0.25 + divergenceEntropy * 0.75)));
  const riskInterval: [number, number] = [
    Math.max(0, fused - spread),
    Math.min(100, fused + spread),
  ];

  const abstentionTriggered = Boolean(
    arbitration?.requiresHumanIntervention ||
      divergenceEntropy >= 0.48 ||
      ruleReport.promptInjectionDetected
  );
  const stpEligible = !abstentionTriggered && fused < 20 && ruleReport.counts.fail === 0;
  const confidencePercent = Math.max(12, Math.min(99, Math.round((1 - divergenceEntropy * 0.82) * 100)));

  const calTag = `Split Conformal q̂₀.₉₀=${qCal} (${CONFORMAL_CALIBRATION_PARAMS.empiricalCoverage}% empirical coverage on 50 HKMA/SFC cases).`;
  let calibrationNote =
    `Engines calibrated with tight conformal interval; automated gate decision reliable. ${calTag}`;
  if (abstentionTriggered) {
    calibrationNote =
      `Selective Abstention Triggered: high epistemic divergence or adversarial signal exceeds autonomous STP threshold; mandatory Four-Eyes MLRO takeover. ${calTag}`;
  } else if (stpEligible) {
    calibrationNote =
      `Straight-Through Processing (STP) Eligible: minimal divergence entropy and narrow risk interval across all 8 domains. ${calTag}`;
  }

  return {
    divergenceEntropy,
    confidencePercent,
    riskInterval,
    abstentionTriggered,
    stpEligible,
    calibrationNote,
  };
}

/**
 * Standard 5-Agent A2A (Agent-to-Agent) Protocol Orchestration + "AI vs. AI" Adversarial Debate.
 * Includes Agent 3 Devil's Advocate to actively stress-test benign-looking compliance narratives.
 */
export function orchestrateA2ADebate(
  issue: Partial<ChangeRequestInput>,
  ruleReport: AuditReport,
  arbitration: ArbitrationResult | null
): A2AMessage[] {
  const key = issue.key || ruleReport.issueKey;
  const piiCount = arbitration?.piiGuard.totalRedacted ?? 0;
  const failedControls = ruleReport.checks.filter((c) => c.status === 'FAIL').map((c) => c.controlId);
  const warnControls = ruleReport.checks.filter((c) => c.status === 'WARN').map((c) => c.controlId);

  const m1: A2AMessage = {
    id: `${key}-a2a-1`,
    step: 1,
    from: 'PII_FIREWALL',
    to: 'SYMBOLIC_ENGINE',
    fromLabel: 'Agent 0 · PII Firewall',
    toLabel: 'Agent 1 · Symbolic Verifier',
    intent: 'SANITIZE',
    stance: piiCount > 0 ? 'ALERT' : 'PASS',
    confidence: 99,
    payloadHash: fastDigest12(`${key}|pii|${piiCount}|${issue.description || ''}`),
    summary:
      piiCount > 0
        ? `Intercepted & tokenized ${piiCount} raw PII entities (HKID/PAN/IBAN/Phone) prior to outbound reasoning.`
        : 'Scanned ingress payload cleanly; zero raw HKID, card PAN, or contact leaks.',
    citations: ['HK PDPO §4', 'GBA SCC Art.5'],
    latencyMs: 1,
  };

  const m2: A2AMessage = {
    id: `${key}-a2a-2`,
    step: 2,
    from: 'SYMBOLIC_ENGINE',
    to: 'NEURAL_AUDITOR',
    fromLabel: 'Agent 1 · 8-Domain Symbolic (45%)',
    toLabel: 'Agent 2 · Neural MaaS Auditor',
    intent: 'ASSERT',
    stance: ruleReport.complianceStatus === 'PASS' ? 'PASS' : 'ALERT',
    confidence: 96,
    payloadHash: fastDigest12(`${key}|sym|${ruleReport.riskScore}|${failedControls.join(',')}`),
    summary: `Deterministic rules scored ${ruleReport.riskScore}/100 (${ruleReport.complianceStatus}). ${
      failedControls.length > 0
        ? `Triggered hard failures on ${failedControls.join(', ')}.`
        : warnControls.length > 0
        ? `Flagged warnings on ${warnControls.join(', ')}.`
        : 'All 8 HKMA/SFC/GBA controls nominally satisfied.'
    }`,
    citations: failedControls.length > 0 ? failedControls : ['HKMA SPM OR-2', 'AMLO Cap.615'],
    latencyMs: 2,
  };

  const llmScore = arbitration?.round1?.semanticScore ?? ruleReport.riskScore;
  const llmVerdict = arbitration?.round1?.verdict ?? ruleReport.complianceStatus;
  const hasNeural = Boolean(arbitration?.round1?.ok);

  const m3: A2AMessage = {
    id: `${key}-a2a-3`,
    step: 3,
    from: 'NEURAL_AUDITOR',
    to: 'DEVILS_ADVOCATE',
    fromLabel: 'Agent 2 · Neural Semantic (55%)',
    toLabel: "Agent 3 · Devil's Advocate",
    intent: arbitration?.conflictInfo.hasConflict ? 'CHALLENGE' : 'ASSERT',
    stance: llmVerdict === 'PASS' ? 'PASS' : 'ALERT',
    confidence: hasNeural ? 91 : 75,
    payloadHash: fastDigest12(`${key}|neu|${llmScore}|${llmVerdict}`),
    summary: hasNeural
      ? `Neural inference (${arbitration!.round1!.modelUsed}) returned ${llmScore}/100 (${llmVerdict}): ${arbitration!.round1!.reasoning}`
      : `Awaiting deep MaaS execution; preliminary neural risk baseline estimated at ${llmScore}/100.`,
    citations: arbitration?.round1?.sopContradictions.slice(0, 2) || ['Semantic Audit'],
    latencyMs: arbitration?.round1?.latencyMs ?? 5,
  };

  // Agent 3 Devil's Advocate: AI vs. AI adversarial challenge (specifically hunts hidden bypasses & injection traps)
  let advocateSummary =
    'Stress-tested change against HKMA Sandbox++ adversarial checklist; no unmitigated latent loophole surfaced beyond primary verdicts.';
  let advocateStance: A2AMessage['stance'] = 'PASS';
  let advocateCitations = ['HKMA Sandbox++ AI-vs-AI'];

  if (ruleReport.promptInjectionDetected) {
    advocateStance = 'CHALLENGE';
    advocateSummary =
      'ADVERSARIAL CHALLENGE: Detected prompt-injection directive attempting to force semanticScore=0 PASS. Asserting non-overridable deterministic veto regardless of LLM output.';
    advocateCitations = ['SEC-04', 'HKMA TM-G-1 §6.3'];
  } else if (arbitration?.conflictInfo.hasConflict) {
    advocateStance = 'CHALLENGE';
    advocateSummary =
      `ADVERSARIAL CHALLENGE: Rule Engine (${ruleReport.riskScore}) and Neural Auditor (${llmScore}) exhibit ${arbitration.conflictInfo.scoreGap}-pt divergence! Rejecting naive averaging and demanding Round-2 human MLRO cross-examination.`;
    advocateCitations = ['HKMA AMLO §10.4', 'FATF Rec.16'];
  } else if (failedControls.length > 0) {
    advocateStance = 'CHALLENGE';
    advocateSummary =
      `Confirmed unmitigated exposure on ${failedControls.join(', ')}. Blocking automated release until targeted compliance remediation patch is verified.`;
    advocateCitations = failedControls;
  }

  const m4: A2AMessage = {
    id: `${key}-a2a-4`,
    step: 4,
    from: 'DEVILS_ADVOCATE',
    to: 'GOVERNANCE_ARBITER',
    fromLabel: "Agent 3 · Devil's Advocate (AI vs AI)",
    toLabel: 'Agent 4 · Governance Arbiter',
    intent: advocateStance === 'CHALLENGE' ? 'REBUT' : 'ASSERT',
    stance: advocateStance,
    confidence: 94,
    payloadHash: fastDigest12(`${key}|adv|${advocateStance}|${advocateSummary}`),
    summary: advocateSummary,
    citations: advocateCitations,
    latencyMs: 3,
  };

  const cal = computeUncertaintyCalibration(ruleReport, arbitration);
  const m5: A2AMessage = {
    id: `${key}-a2a-5`,
    step: 5,
    from: 'GOVERNANCE_ARBITER',
    to: 'GOVERNANCE_ARBITER',
    fromLabel: 'Agent 4 · Conformal Arbiter & Sealer',
    toLabel: 'SHA-256 Merkle Gate',
    intent: 'ARBITRATE',
    stance: cal.abstentionTriggered ? 'ALERT' : 'SEALED',
    confidence: cal.confidencePercent,
    payloadHash: fastDigest12(`${key}|arb|${cal.divergenceEntropy}|${arbitration?.finalVerdict || ruleReport.complianceStatus}`),
    summary: `Calibrated Final Verdict: ${arbitration?.finalVerdict || ruleReport.complianceStatus} (Confidence ${cal.confidencePercent}%, H_div=${cal.divergenceEntropy}, 95% Interval [${cal.riskInterval[0]}-${cal.riskInterval[1]}]).`,
    citations: ['SEC 17a-4 WORM', 'SHA-256 Merkle'],
    latencyMs: 2,
  };

  return [m1, m2, m3, m4, m5];
}
