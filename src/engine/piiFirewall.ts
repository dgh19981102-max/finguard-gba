import type { PiiRedactionItem, PiiSanitizationResult } from '../types.ts';

interface PatternSpec {
  type: PiiRedactionItem['type'];
  label: string;
  regex: RegExp;
  maskPreview: (raw: string) => string;
  captureGroupOnly?: boolean;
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
    type: 'HKID',
    label: 'Hong Kong ID (Unbracketed Context)',
    regex: /((?:HKID|香港身份證號?|香港身份证号?|身份證號?|身份证号?)[\s:：#]*)([A-Z]{1,2}[0-9]{6}[0-9A])\b/gi,
    maskPreview: (v) => `${v.slice(0, 2)}****${v.slice(-1)}`,
    captureGroupOnly: true,
  },
  {
    type: 'CN_ID',
    label: 'Mainland Resident ID (18-digit)',
    regex: /\b[1-9][0-9]{5}(?:19|20)[0-9]{2}(?:0[1-9]|1[0-2])(?:0[1-9]|[12][0-9]|3[01])[0-9]{3}[0-9Xx]\b/g,
    maskPreview: (v) => `${v.slice(0, 4)}**********${v.slice(-4)}`,
  },
  {
    type: 'HMT_PERMIT',
    label: 'HK/Macau Return Permit (HMT)',
    regex: /\b[HM][0-9]{8,10}\b/g,
    maskPreview: (v) => `${v.slice(0, 3)}****${v.slice(-2)}`,
  },
  {
    type: 'HK_BANK_ACCT',
    label: 'HK Segmented Bank Account',
    regex: /\b(?:00[3-9]|01[2-9]|02[0-9]|03[0-9]|04[0-9])[-\s][0-9]{3}[-\s][0-9]{5,9}(?:[-\s][0-9]{1,3})?\b/g,
    maskPreview: (v) => `${v.slice(0, 4)}***-${v.slice(-3)}`,
  },
  {
    type: 'HK_BRN',
    label: 'HK Business Registration No. (BRN)',
    regex: /((?:BRN|商業登記證?號?|商业登记证?号?)[\s:：#]*)([0-9]{8})\b/gi,
    maskPreview: (v) => `${v.slice(0, 2)}****${v.slice(-2)}`,
    captureGroupOnly: true,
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
 * Strips HKID, Mainland 18-digit ID, HMT Return Permit, HK segmented bank accounts,
 * HK BRN, bank card PANs, IBANs, phone numbers, and emails BEFORE any text leaves
 * the enterprise boundary to an external LLM / MaaS endpoint.
 */
export function sanitizePiiForEgress(rawText: string): PiiSanitizationResult {
  const originalText = String(rawText || '');
  let sanitizedText = originalText;
  const redactionsByType = new Map<PiiRedactionItem['type'], PiiRedactionItem>();
  const counterByType = new Map<PiiRedactionItem['type'], number>();
  let totalRedacted = 0;

  for (const spec of PATTERN_SPECS) {
    spec.regex.lastIndex = 0;
    let matchedCount = 0;
    const seenSamples: string[] = [];

    sanitizedText = sanitizedText.replace(spec.regex, (...args) => {
      const fullMatch = String(args[0] || '');
      const prefix = spec.captureGroupOnly ? String(args[1] || '') : '';
      const sensitive = spec.captureGroupOnly ? String(args[2] || '') : fullMatch;

      const nextIdx = (counterByType.get(spec.type) || 0) + 1;
      counterByType.set(spec.type, nextIdx);
      matchedCount += 1;
      totalRedacted += 1;
      const token = `[REDACTED_${spec.type}_${nextIdx}]`;
      if (seenSamples.length === 0) {
        seenSamples.push(spec.maskPreview(sensitive));
      }
      return spec.captureGroupOnly ? `${prefix}${token}` : token;
    });

    if (matchedCount === 0) continue;

    const existing = redactionsByType.get(spec.type);
    if (existing) {
      existing.count += matchedCount;
    } else {
      redactionsByType.set(spec.type, {
        type: spec.type,
        label: spec.label,
        token: `[REDACTED_${spec.type}_*]`,
        originalMasked: seenSamples[0] || '***',
        count: matchedCount,
      });
    }
  }

  return {
    originalText,
    sanitizedText,
    redactions: Array.from(redactionsByType.values()),
    totalRedacted,
    blockedRawLeakRisk: totalRedacted > 0,
  };
}
