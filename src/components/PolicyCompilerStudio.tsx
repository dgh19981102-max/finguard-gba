import React, { useState } from 'react';
import { BookOpenCheck, CheckCircle, Code2, Sparkles, TrendingUp, Trash2 } from 'lucide-react';
import type {
  ChangeRequestInput,
  CompiledSopResponse,
  CustomRule,
  DriftSimulationResult,
  Locale,
  MaasConfig,
  PolicyProfileId,
  RegulatorySopDoc,
} from '../types.ts';
import { simulatePolicyDrift } from '../engine/complianceEngine.ts';
import { compileSopToRules } from '../engine/maasClient.ts';
import { t, verdictBadgeStyle } from '../i18n.ts';

interface PolicyCompilerStudioProps {
  locale: Locale;
  sopDocs: RegulatorySopDoc[];
  cases: ChangeRequestInput[];
  customRules: CustomRule[];
  policyProfile: PolicyProfileId;
  maasConfig: MaasConfig;
  onPublishRules: (rules: CustomRule[]) => void;
  onDeleteRule: (id: string) => void;
}

export const PolicyCompilerStudio: React.FC<PolicyCompilerStudioProps> = ({
  locale,
  sopDocs,
  cases,
  customRules,
  policyProfile,
  maasConfig,
  onPublishRules,
  onDeleteRule,
}) => {
  const [selectedSopId, setSelectedSopId] = useState(sopDocs[1]?.id || sopDocs[0].id);
  const activeSop = sopDocs.find((s) => s.id === selectedSopId) || sopDocs[0];
  const [sopTitle, setSopTitle] = useState(activeSop.title);
  const [sopText, setSopText] = useState(activeSop.fullText);
  const [isCompiling, setIsCompiling] = useState(false);
  const [compiled, setCompiled] = useState<CompiledSopResponse | null>(null);
  const [driftResult, setDriftResult] = useState<DriftSimulationResult | null>(null);
  const [publishedBanner, setPublishedBanner] = useState('');

  const handleSelectSop = (id: string) => {
    setSelectedSopId(id);
    const found = sopDocs.find((s) => s.id === id);
    if (found) {
      setSopTitle(locale === 'en' ? found.titleEn : found.title);
      setSopText(found.fullText);
      setCompiled(null);
      setDriftResult(null);
      setPublishedBanner('');
    }
  };

  const handleCompileAndDrift = async () => {
    setIsCompiling(true);
    setPublishedBanner('');
    try {
      const res = await compileSopToRules(sopTitle, sopText, maasConfig);
      setCompiled(res);
      if (res.ok && res.rules.length > 0) {
        const candidateRules: CustomRule[] = res.rules.map((r, i) => ({
          id: `draft-${Date.now()}-${i}`,
          ...r,
        }));
        const drift = simulatePolicyDrift(cases, candidateRules, sopDocs, {
          existingCustomRules: customRules,
          policyProfile,
        });
        setDriftResult(drift);
      }
    } finally {
      setIsCompiling(false);
    }
  };

  const handlePublish = () => {
    if (!compiled || compiled.rules.length === 0) return;
    const toPublish: CustomRule[] = compiled.rules.map((r, idx) => ({
      id: `pub-${Date.now()}-${idx}`,
      ...r,
      createdAt: new Date().toISOString(),
    }));
    onPublishRules(toPublish);
    setPublishedBanner(`Published ${toPublish.length} compiled rule(s) into live 8-Domain Symbolic Engine.`);
  };

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
        {/* Left SOP Selector */}
        <div className="bg-white border border-slate-200 rounded-2xl p-5 shadow-sm space-y-3">
          <div className="flex items-center gap-2 text-sm font-bold text-slate-900">
            <BookOpenCheck className="w-4 h-4 text-navy-800" />
            香港及大灣區監管通函庫 (HKMA / SFC / GBA)
          </div>
          <div className="space-y-2">
            {sopDocs.map((doc) => (
              <button
                key={doc.id}
                onClick={() => handleSelectSop(doc.id)}
                className={`w-full text-left p-3 rounded-xl border transition ${
                  selectedSopId === doc.id
                    ? 'border-navy-800 bg-navy-900 text-white'
                    : 'border-slate-200 hover:bg-slate-50 text-slate-800'
                }`}
              >
                <div className="flex items-center justify-between text-[11px] font-mono opacity-80">
                  <span>{doc.code}</span>
                  <span>{doc.authority}</span>
                </div>
                <div className="text-xs font-bold mt-1 leading-snug">
                  {locale === 'en' ? doc.titleEn : doc.title}
                </div>
              </button>
            ))}
          </div>
        </div>

        {/* Right Compiler Workspace */}
        <div className="lg:col-span-2 bg-white border border-slate-200 rounded-2xl p-5 shadow-sm space-y-4">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2 text-sm font-bold text-slate-900">
              <Code2 className="w-4 h-4 text-purple-600" />
              Agent 4 · AI Policy-to-Code Compiler & Policy Drift Simulator
            </div>
            <span className="text-xs text-slate-500">Zero-hallucination deterministic rule synthesis</span>
          </div>

          <input
            value={sopTitle}
            onChange={(e) => setSopTitle(e.target.value)}
            className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm font-semibold"
          />
          <textarea
            rows={5}
            value={sopText}
            onChange={(e) => setSopText(e.target.value)}
            className="w-full rounded-xl border border-slate-300 p-3 text-xs leading-relaxed font-mono bg-slate-50"
          />

          <div className="flex flex-wrap items-center gap-3">
            <button
              onClick={handleCompileAndDrift}
              disabled={isCompiling}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-navy-900 hover:bg-navy-800 text-white text-xs font-bold disabled:opacity-60"
            >
              <Sparkles className="w-4 h-4 text-gold-500" />
              {isCompiling ? 'Compiling Policy...' : t(locale, 'compileBtn')}
            </button>

            {compiled?.ok && (
              <button
                onClick={handlePublish}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold"
              >
                <CheckCircle className="w-4 h-4" />
                {t(locale, 'publishRuleBtn')}
              </button>
            )}
          </div>

          {publishedBanner && (
            <div className="rounded-xl bg-emerald-50 border border-emerald-200 p-3 text-xs font-semibold text-emerald-800">
              {publishedBanner}
            </div>
          )}

          {compiled?.ok && (
            <div className="space-y-4 pt-2">
              <div className="rounded-xl bg-purple-50 border border-purple-200 p-3.5 text-xs text-purple-950">
                <strong>Compiled Rule Spec ({compiled.provider}):</strong> {compiled.policySummary}
              </div>
              <div className="grid grid-cols-1 gap-3">
                {compiled.rules.map((r) => (
                  <div key={r.code} className="border border-slate-200 rounded-xl p-3.5 text-xs space-y-1.5 bg-slate-50">
                    <div className="flex items-center justify-between">
                      <span className="font-mono font-bold text-navy-900">
                        {r.code} · {r.name}
                      </span>
                      <span className="px-2 py-0.5 rounded bg-rose-100 text-rose-800 font-bold">
                        Penalty +{r.penalty}
                      </span>
                    </div>
                    <div className="text-slate-600">{r.clauseSummary}</div>
                    <div className="font-mono text-[11px] text-slate-500">
                      Triggers: [{r.triggerKeywords}] → Required Evidence: [{r.requiredEvidenceKeywords}]
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Policy Drift Impact Backtest Table */}
      {driftResult && (
        <div className="bg-white border border-slate-200 rounded-2xl p-5 shadow-sm space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2">
              <TrendingUp className="w-4 h-4 text-amber-600" />
              Policy Drift Portfolio Backtest ({driftResult.impactedCount}/{driftResult.totalScanned} impacted ·{' '}
              {driftResult.regressedCount} regressed)
            </h3>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-xs text-left">
              <thead className="bg-slate-50 text-slate-600 border-b border-slate-200">
                <tr>
                  <th className="py-2.5 px-3">Change Key</th>
                  <th className="py-2.5 px-3">Before</th>
                  <th className="py-2.5 px-3">After New Policy</th>
                  <th className="py-2.5 px-3">Delta</th>
                  <th className="py-2.5 px-3">Newly Triggered Controls</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {driftResult.items.map((item) => (
                  <tr key={item.issueKey} className="hover:bg-slate-50">
                    <td className="py-2.5 px-3 font-mono font-bold text-navy-900">{item.issueKey}</td>
                    <td className="py-2.5 px-3">
                      <span className={`px-2 py-0.5 rounded-full font-bold border ${verdictBadgeStyle(item.beforeStatus)}`}>
                        {item.beforeScore} {item.beforeStatus}
                      </span>
                    </td>
                    <td className="py-2.5 px-3">
                      <span className={`px-2 py-0.5 rounded-full font-bold border ${verdictBadgeStyle(item.afterStatus)}`}>
                        {item.afterScore} {item.afterStatus}
                      </span>
                    </td>
                    <td className="py-2.5 px-3 font-mono font-bold">
                      {item.scoreDelta > 0 ? (
                        <span className="text-rose-600">+{item.scoreDelta}</span>
                      ) : (
                        <span className="text-slate-400">0</span>
                      )}
                    </td>
                    <td className="py-2.5 px-3 font-mono text-slate-700">
                      {item.newlyFailedControls.join(', ') || '—'}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Active Custom Rules */}
      {customRules.length > 0 && (
        <div className="bg-white border border-slate-200 rounded-2xl p-5 shadow-sm space-y-3">
          <h3 className="text-sm font-bold text-slate-900">Active Published Institutional Rules ({customRules.length})</h3>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {customRules.map((rule) => (
              <div key={rule.id} className="border border-slate-200 rounded-xl p-3 flex items-start justify-between gap-3 text-xs">
                <div>
                  <div className="font-bold text-navy-900">
                    {rule.code} · {rule.name}
                  </div>
                  <div className="text-slate-500 mt-0.5">{rule.framework}</div>
                </div>
                <button
                  onClick={() => onDeleteRule(rule.id)}
                  className="text-slate-400 hover:text-rose-600 p-1"
                  title="Remove Rule"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
};
