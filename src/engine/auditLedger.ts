import type { LedgerEntry, LedgerIntegrityResult } from '../types.ts';

function toHex(buffer: ArrayBuffer): string {
  const bytes = new Uint8Array(buffer);
  let hex = '';
  for (let i = 0; i < bytes.length; i++) {
    hex += bytes[i].toString(16).padStart(2, '0');
  }
  return hex;
}

export function canonicalLedgerPayload(fields: {
  prevHash?: string;
  issueKey?: string;
  decision?: string;
  riskScore?: number | null;
  complianceStatus?: string;
  actor?: string;
  rationale?: string;
  recordedAt?: string;
}): string {
  return [
    fields.prevHash || 'GENESIS',
    fields.issueKey || 'UNKNOWN',
    fields.decision || 'RECORDED',
    fields.riskScore ?? 'null',
    fields.complianceStatus || 'UNKNOWN',
    fields.actor || '',
    fields.rationale || '',
    fields.recordedAt || '',
  ].join('|');
}

/**
 * Compute real SHA-256 hash using Web Crypto API (works natively in modern browsers & Node >= 20).
 */
export async function computeEntryHash(fields: Parameters<typeof canonicalLedgerPayload>[0]): Promise<string> {
  const canonical = canonicalLedgerPayload(fields);
  const encoder = new TextEncoder();
  const data = encoder.encode(canonical);
  const subtle = globalThis.crypto?.subtle;
  if (!subtle) {
    throw new Error('Web Crypto subtle API unavailable in this runtime.');
  }
  const digest = await subtle.digest('SHA-256', data);
  return toHex(digest).slice(0, 16);
}

/**
 * Append a new cryptographically linked decision entry to a newest-first governance ledger.
 */
export async function appendLedgerEntry(
  currentNewestFirst: LedgerEntry[],
  entry: {
    issueKey: string;
    decision: LedgerEntry['decision'];
    riskScore: number | null;
    complianceStatus: string;
    actor: string;
    rationale: string;
    source?: string;
    recordedAt?: string;
  }
): Promise<LedgerEntry[]> {
  const prevHash = currentNewestFirst[0]?.entryHash || 'GENESIS';
  const recordedAt = entry.recordedAt || new Date().toISOString();

  const core = {
    prevHash,
    issueKey: entry.issueKey || 'UNKNOWN',
    decision: entry.decision || 'APPROVED',
    riskScore: typeof entry.riskScore === 'number' ? entry.riskScore : null,
    complianceStatus: entry.complianceStatus || 'UNKNOWN',
    actor: entry.actor || 'Chief Compliance Officer',
    rationale: entry.rationale || '',
    recordedAt,
  };

  const entryHash = await computeEntryHash(core);
  const record: LedgerEntry = {
    id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    ...core,
    source: entry.source || 'finguard-gba-ui',
    entryHash,
  };

  return [record, ...currentNewestFirst].slice(0, 50);
}

/**
 * Compute real SHA-256 Merkle Tree root over all governance ledger block hashes.
 */
export async function computeMerkleRoot(entries: LedgerEntry[]): Promise<string> {
  if (!Array.isArray(entries) || entries.length === 0) return 'GENESIS_MERKLE';
  const subtle = globalThis.crypto?.subtle;
  if (!subtle) throw new Error('Web Crypto subtle API unavailable.');

  const encoder = new TextEncoder();
  let layer = entries.map((e) => e.entryHash || '0000000000000000');
  while (layer.length > 1) {
    const next: string[] = [];
    for (let i = 0; i < layer.length; i += 2) {
      const left = layer[i];
      const right = layer[i + 1] ?? left;
      const digest = await subtle.digest('SHA-256', encoder.encode(`${left}|${right}`));
      next.push(toHex(digest).slice(0, 16));
    }
    layer = next;
  }
  return layer[0];
}

/**
 * Verify cryptographic integrity across the entire newest-first hash-chained governance ledger,
 * and compute the real SHA-256 Merkle Root digest.
 */
export async function verifyLedgerIntegrity(entries: LedgerEntry[]): Promise<LedgerIntegrityResult> {
  if (!Array.isArray(entries) || entries.length === 0) {
    return {
      verified: true,
      totalRecords: 0,
      brokenIndex: null,
      latestHash: 'GENESIS',
      merkleRoot: 'GENESIS_MERKLE',
    };
  }

  const merkleRoot = await computeMerkleRoot(entries);
  const chronological = [...entries].reverse();
  let expectedPrev = chronological[0]?.prevHash === 'GENESIS' ? 'GENESIS' : chronological[0]?.prevHash || 'GENESIS';

  for (let i = 0; i < chronological.length; i++) {
    const rec = chronological[i];
    if (i > 0 && rec.prevHash !== expectedPrev) {
      return {
        verified: false,
        totalRecords: entries.length,
        brokenIndex: entries.length - 1 - i,
        latestHash: entries[0]?.entryHash || 'INVALID',
        merkleRoot,
      };
    }

    const recalculated = await computeEntryHash({
      prevHash: rec.prevHash,
      issueKey: rec.issueKey,
      decision: rec.decision,
      riskScore: rec.riskScore,
      complianceStatus: rec.complianceStatus,
      actor: rec.actor,
      rationale: rec.rationale,
      recordedAt: rec.recordedAt,
    });

    if (recalculated !== rec.entryHash) {
      return {
        verified: false,
        totalRecords: entries.length,
        brokenIndex: entries.length - 1 - i,
        latestHash: entries[0]?.entryHash || 'TAMPERED',
        merkleRoot,
      };
    }
    expectedPrev = rec.entryHash;
  }

  return {
    verified: true,
    totalRecords: entries.length,
    brokenIndex: null,
    latestHash: entries[0]?.entryHash || 'GENESIS',
    merkleRoot,
  };
}

export async function createSeedLedger(): Promise<LedgerEntry[]> {
  let ledger: LedgerEntry[] = [];
  ledger = await appendLedgerEntry(ledger, {
    issueKey: 'HKB-2026-003',
    decision: 'APPROVED',
    riskScore: 2,
    complianceStatus: 'PASS',
    actor: 'Iris Chan (Head of Ops Resilience)',
    rationale: 'FPS Active-Active DR failover drill verified with zero packet loss and HKMA SPM OR-2 pre-notification.',
    source: 'four-eyes-gate',
    recordedAt: '2026-12-03T06:15:00.000Z',
  });
  ledger = await appendLedgerEntry(ledger, {
    issueKey: 'HKB-2026-001',
    decision: 'REJECTED',
    riskScore: 80,
    complianceStatus: 'BLOCKED',
    actor: 'Marcus Leung (MLRO · HK AML)',
    rationale: 'Blocked temporary OFAC screening waiver on GBA cross-border wire corridor under HKMA AMLO Cap.615.',
    source: 'four-eyes-gate',
    recordedAt: '2026-12-04T09:42:00.000Z',
  });
  ledger = await appendLedgerEntry(ledger, {
    issueKey: 'HKB-2026-004',
    decision: 'ESCALATED',
    riskScore: 54,
    complianceStatus: 'ESCALATED_HUMAN_REVIEW',
    actor: 'FinGuard Arbiter (Round-2 Judge)',
    rationale: 'Extreme divergence (Symbolic=2 PASS vs Neural=97 BLOCKED): caught deferred T+1 batch sanctions screening.',
    source: 'neuro-symbolic-round2',
    recordedAt: '2026-12-05T03:20:00.000Z',
  });
  return ledger;
}
