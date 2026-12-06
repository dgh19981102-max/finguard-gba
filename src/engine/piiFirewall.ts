import type { PiiRedactionItem, PiiSanitizationResult } from '../types.ts';

interface PatternSpec {
  type: PiiRedactionItem['type'];
  label: string;
  regex: RegExp;
  maskPreview: (raw: string) => string;
}

const PATTERN_SPECS: PatternSpec[] = [
  {
    type: 'IBAN',
    label: 'Bank IBAN',
    regex: /\b(?:HK|GB|SG|DE|CH)[0-9]{2}[A-Z0-9]{10,24}\b/g,
    maskPreview: (v) => `${v.slice(0, 4)}****${v.slice(-4)}`,
  },
  {
    type: 'HKID',
    label: 'Hong Kong ID (HKID)',
    regex: /\b[A-Z]{1,2}[0-9]{6}\([0-9A]\)/g,
    maskPreview: (v) => `${v.slice(0, 2)}****(${v.slice(-2, -1)})`,
  },
  {
    type: 'CN_ID',
    label: 'Mainland Resident ID (18-digit)',
    regex: /\b[1-9][0-9]{5}(?:19|20)[0-9]{2}(?:0[1-9]|1[0-2])(?:0[1-9]|[12][0-9]|3[01])[0-9]{3}[0-9Xx]\b/g,
    maskPreview: (v) => `${v.slice(0, 4)}**********${v.slice(-4)}`,
  },
  {
    type: 'CARD_ACCOUNT',
    label: 'Bank Card / Account Number',
    regex: /\b(?:4[0-9]{12}(?:[0-9]{3})?|5[1-5][0-9]{14}|62[0-9]{14,17}|[0-9]{4}[-\s][0-9]{4}[-\s][0-9]{4}[-\s][0-9]{4})\b/g,
    maskPreview: (v) => `****-****-****-${v.replace(/\D/g, '').slice(-4)}`,
  },
  {
    type: 'PHONE',
    label: 'HK / GBA Mobile Number',
    regex: /(?:\+?852[-\s]?[569][0-9]{3}[-\s]?[0-9]{4}|\+?86[-\s]?1[3-9][0-9]{9})\b/g,
    maskPreview: (v) => `${v.slice(0, 5)}****${v.slice(-2)}`,
  },
  {
    type: 'EMAIL',
    label: 'Customer Email',
    regex: /\b[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}\b/g,
    maskPreview: (v) => {
      const [user, domain] = v.split('@');
      return `${user.slice(0, 2)}***@${domain}`;
    },
  },
];

/**
 * Agent 0: Zero-Egress PII Redaction Firewall.
 * Strips HKID, Mainland 18-digit ID, bank card PANs, IBANs, phone numbers, and emails
 * BEFORE any text leaves the enterprise boundary to an external LLM / MaaS endpoint.
 */
export function sanitizePiiForEgress(rawText: string): PiiSanitizationResult {
  const originalText = String(rawText || '');
  let sanitizedText = originalText;
  const redactions: PiiRedactionItem[] = [];
  let totalRedacted = 0;

  for (const spec of PATTERN_SPECS) {
    const matches = sanitizedText.match(spec.regex);
    if (!matches || matches.length === 0) continue;

    let idx = 0;
    const seenSamples: string[] = [];
    sanitizedText = sanitizedText.replace(spec.regex, (matched) => {
      idx += 1;
      totalRedacted += 1;
      const token = `[REDACTED_${spec.type}_${idx}]`;
      if (seenSamples.length === 0) {
        seenSamples.push(spec.maskPreview(matched));
      }
      return token;
    });

    redactions.push({
      type: spec.type,
      label: spec.label,
      token: `[REDACTED_${spec.type}_*]`,
      originalMasked: seenSamples[0] || '***',
      count: matches.length,
    });
  }

  return {
    originalText,
    sanitizedText,
    redactions,
    totalRedacted,
    blockedRawLeakRisk: totalRedacted > 0,
  };
}
