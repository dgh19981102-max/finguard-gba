import React from 'react';
import { AlertOctagon, CheckCircle2, Link2, RotateCcw, ShieldAlert } from 'lucide-react';
import type { LedgerEntry, LedgerIntegrityResult, Locale } from '../types.ts';
import { t, verdictBadgeStyle } from '../i18n.ts';

interface LedgerViewProps {
  locale: Locale;
  entries: LedgerEntry[];
  integrity: LedgerIntegrityResult;
  onSimulateTamper: () => void;
  onRestoreLedger: () => void;
}

export const LedgerView: React.FC<LedgerViewProps> = ({
  locale,
  entries,
  integrity,
  onSimulateTamper,
  onRestoreLedger,
}) => {
  return (
    <div className="space-y-5">
      {/* Verification Status Banner */}
      <div
        className={`rounded-2xl border p-5 flex flex-wrap items-center justify-between gap-4 ${
          integrity.verified
            ? 'bg-emerald-50/70 border-emerald-200 text-emerald-950'
            : 'bg-rose-50 border-rose-300 text-rose-950'
        }`}
      >
        <div className="flex items-center gap-3">
          {integrity.verified ? (
            <CheckCircle2 className="w-6 h-6 text-emerald-600 shrink-0" />
          ) : (
            <AlertOctagon className="w-6 h-6 text-rose-600 shrink-0" />
          )}
          <div>
            <div className="text-sm font-bold">
              {integrity.verified
                ? `Web Crypto SHA-256 Chain Integrity Verified (${integrity.totalRecords} Linked Blocks)`
                : `SECURITY ALERT: Tampering Detected at Ledger Block Index #${integrity.brokenIndex}`}
            </div>
            <div className="text-xs font-mono opacity-80 mt-0.5">
              Head Digest: {integrity.latestHash} · <strong>Merkle Root: {integrity.merkleRoot}</strong> · SEC Rule 17a-4 WORM
            </div>
          </div>
        </div>

        <div className="flex flex-wrap gap-2">
          <button
            onClick={onSimulateTamper}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold shadow-sm"
          >
            <ShieldAlert className="w-4 h-4" />
            {t(locale, 'tamperTestBtn')}
          </button>
          <button
            onClick={onRestoreLedger}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-white border border-slate-300 hover:bg-slate-50 text-slate-800 text-xs font-bold"
          >
            <RotateCcw className="w-4 h-4" />
            {t(locale, 'restoreLedgerBtn')}
          </button>
        </div>
      </div>

      {/* Hash Chain Blocks */}
      <div className="space-y-3">
        {entries.map((entry, idx) => {
          const isBrokenBlock = !integrity.verified && integrity.brokenIndex === idx;
          return (
            <div
              key={entry.id}
              className={`rounded-2xl border p-4 bg-white shadow-sm transition ${
                isBrokenBlock ? 'border-rose-500 ring-2 ring-rose-200 bg-rose-50/40' : 'border-slate-200'
              }`}
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-mono text-xs font-bold px-2 py-0.5 rounded bg-navy-900 text-white">
                    BLOCK #{entries.length - idx}
                  </span>
                  <span className="font-mono text-xs font-bold text-slate-900">{entry.issueKey}</span>
                  <span
                    className={`px-2.5 py-0.5 rounded-full text-xs font-bold border ${verdictBadgeStyle(
                      entry.decision
                    )}`}
                  >
                    {entry.decision}
                  </span>
                  {isBrokenBlock && (
                    <span className="px-2 py-0.5 rounded bg-rose-600 text-white text-xs font-bold">
                      HASH MISMATCH DETECTED
                    </span>
                  )}
                </div>
                <span className="text-xs font-mono text-slate-400">{entry.recordedAt}</span>
              </div>

              <div className="mt-2 text-sm text-slate-800 font-medium">{entry.rationale}</div>
              <div className="mt-2 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500">
                <span>
                  Actor: <strong>{entry.actor}</strong> · Source: <code>{entry.source}</code>
                </span>
                <div className="flex items-center gap-1.5 font-mono text-[11px] bg-slate-100 px-2.5 py-1 rounded-lg">
                  <span className="text-slate-500">prev:{entry.prevHash}</span>
                  <Link2 className="w-3.5 h-3.5 text-navy-800" />
                  <span className="font-bold text-navy-900">sha256:{entry.entryHash}</span>
                </div>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
};
