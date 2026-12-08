import React, { useState } from 'react';
import {
  AlertOctagon,
  CheckCircle2,
  Database,
  FileArchive,
  Link2,
  RotateCcw,
  ShieldAlert,
} from 'lucide-react';
import type {
  ArbitrationResult,
  AuditReport,
  ChangeRequestInput,
  LedgerEntry,
  LedgerIntegrityResult,
  Locale,
  NotifyFn,
} from '../types.ts';
import { exportDpoTrainingJsonl, exportRegulatoryEvidencePack } from '../engine/auditLedger.ts';
import { pickLocale, t, verdictBadgeStyle } from '../i18n.ts';

interface LedgerViewProps {
  locale: Locale;
  entries: LedgerEntry[];
  integrity: LedgerIntegrityResult;
  cases?: ChangeRequestInput[];
  reportsByKey?: Record<string, AuditReport>;
  arbitrationsByKey?: Record<string, ArbitrationResult>;
  onSimulateTamper: () => void;
  onRestoreLedger: () => void;
  onNotify?: NotifyFn;
}

function triggerDownload(filename: string, content: string, mimeType: string) {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}

export const LedgerView: React.FC<LedgerViewProps> = ({
  locale,
  entries,
  integrity,
  cases = [],
  reportsByKey = {},
  arbitrationsByKey = {},
  onSimulateTamper,
  onRestoreLedger,
  onNotify,
}) => {
  const [exportNotice, setExportNotice] = useState('');

  const handleExportDpo = () => {
    const jsonl = exportDpoTrainingJsonl(entries, cases, reportsByKey, arbitrationsByKey);
    const dateTag = new Date().toISOString().slice(0, 10);
    triggerDownload(`FinGuard_DPO_Preference_${dateTag}.jsonl`, jsonl, 'application/x-ndjson;charset=utf-8');
    const msg = pickLocale(
      locale,
      `已導出 ${entries.length} 條零明文 PII 的 DPO 偏好對齊樣本 (.jsonl)，可用於蒸餾微調 FinGuard-Judge-14B。`,
      `已导出 ${entries.length} 条零明文 PII 的 DPO 偏好对齐样本 (.jsonl)，可用于蒸馏微调 FinGuard-Judge-14B。`,
      `Exported ${entries.length} PII-sanitized DPO preference record(s) (.jsonl) for FinGuard-Judge-14B.`
    );
    setExportNotice(msg);
    onNotify?.(msg, 'success');
  };

  const handleExportEvidencePack = () => {
    const json = exportRegulatoryEvidencePack(entries, integrity, cases, reportsByKey, arbitrationsByKey);
    const dateTag = new Date().toISOString().slice(0, 10);
    triggerDownload(`FinGuard_Merkle_Evidence_Pack_${dateTag}.json`, json, 'application/json;charset=utf-8');
    const msg = pickLocale(
      locale,
      `已導出含 Merkle Root (${integrity.merkleRoot}) 與 ${entries.length} 個區塊的 HKMA/SFC 監管審計證據包 (.json)。`,
      `已导出含 Merkle Root (${integrity.merkleRoot}) 与 ${entries.length} 个区块的 HKMA/SFC 监管审计证据包 (.json)。`,
      `Exported HKMA/SFC Merkle audit evidence pack (${integrity.merkleRoot}, ${entries.length} blocks).`
    );
    setExportNotice(msg);
    onNotify?.(msg, 'success');
  };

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
            onClick={handleExportDpo}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-navy-900 hover:bg-navy-800 text-white text-xs font-bold shadow-sm"
          >
            <Database className="w-4 h-4 text-gold-500" />
            {pickLocale(locale, '導出脫敏 DPO 訓練集 (.jsonl)', '导出脱敏 DPO 训练集 (.jsonl)', 'Export DPO Dataset (.jsonl)')}
          </button>
          <button
            onClick={handleExportEvidencePack}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold shadow-sm"
          >
            <FileArchive className="w-4 h-4" />
            {pickLocale(locale, '導出監管 Merkle 證據包 (.json)', '导出监管 Merkle 证据包 (.json)', 'Export Merkle Evidence (.json)')}
          </button>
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

      {exportNotice && (
        <div className="rounded-xl bg-blue-50 border border-blue-200 px-4 py-2.5 text-xs font-semibold text-navy-900">
          ✓ {exportNotice}
        </div>
      )}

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
