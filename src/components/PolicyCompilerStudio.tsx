import React, { useMemo, useState } from 'react';
import { Blocks, BookOpenCheck, CheckCircle, Code2, Network, Plus, Search, Sparkles, TrendingUp, Trash2 } from 'lucide-react';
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
import { auditFinancialChange, simulatePolicyDrift } from '../engine/complianceEngine.ts';
import { compileSopToRules } from '../engine/maasClient.ts';
import { queryRegulatoryKnowledgeGraph, REG_KG_AUTHORITY_MAP } from '../engine/regKnowledgeGraph.ts';
import { pickLocale, t, verdictBadgeStyle } from '../i18n.ts';

const NO_CODE_TEMPLATES = [
  {
    code: 'VA-SFC-01',
    name: '虛擬資產及穩定幣上線門禁',
    framework: 'SFC Virtual Asset Framework',
    triggers: ['stablecoin', 'virtual asset', 'crypto', '穩定幣', '虛擬資產'],
    evidences: ['sfc license', 'cold wallet audit', 'segregated custody', '牌照核驗', '冷錢包審計'],
    penalty: 32,
  },
  {
    code: 'FX-GBA-02',
    name: '大額跨境匯款雙重匯率熔斷',
    framework: 'HKMA Treasury & Liquidity Control',
    triggers: ['fx', 'remittance', 'cross-border', '換匯', '跨境匯款'],
    evidences: ['fx circuit breaker', 'dual limit', '匯率熔斷', '雙重限額'],
    penalty: 24,
  },
  {
    code: 'AI-COPY-03',
    name: '零售 AI 營銷文案禁保本紅線',
    framework: 'SFC Code of Conduct',
    triggers: ['campaign', 'marketing', '推廣文案', '理財宣傳'],
    evidences: ['risk disclosure', 'suitability', '風險披露', '適當性'],
    penalty: 28,
  },
];

const QUICK_KG_QUESTIONS = [
  '跨境電匯制裁名單篩查可以延後到 T+1 批處理嗎？',
  '把香港客戶 KYC 或授信資料同步到深圳需要辦什麼？',
  '理財通推廣文案或 AI 投顧能寫「保本 8.5% 無風險」嗎？',
];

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
  const [kgQuestion, setKgQuestion] = useState(QUICK_KG_QUESTIONS[0]);
  const kgResult = useMemo(() => queryRegulatoryKnowledgeGraph(kgQuestion, 3), [kgQuestion]);

  // No-Code Rule Builder state (Addresses Cyberport Scenario 7)
  const [ncCode, setNcCode] = useState(NO_CODE_TEMPLATES[0].code);
  const [ncName, setNcName] = useState(NO_CODE_TEMPLATES[0].name);
  const [ncFramework, setNcFramework] = useState(NO_CODE_TEMPLATES[0].framework);
  const [ncTriggers, setNcTriggers] = useState<string[]>(NO_CODE_TEMPLATES[0].triggers);
  const [ncEvidences, setNcEvidences] = useState<string[]>(NO_CODE_TEMPLATES[0].evidences);
  const [ncPenalty, setNcPenalty] = useState<number>(NO_CODE_TEMPLATES[0].penalty);
  const [ncNewTrigger, setNcNewTrigger] = useState('');
  const [ncNewEvidence, setNcNewEvidence] = useState('');
  const [ncSampleText, setNcSampleText] = useState(
    '擬上線港幣穩定幣 (stablecoin) 跨境清算通道，暫未配置冷錢包審計與牌照核驗。'
  );
  const [ncSavedMsg, setNcSavedMsg] = useState('');

  const ncLiveReport = useMemo(() => {
    const draftRule: CustomRule = {
      id: 'nc-preview',
      code: ncCode || 'NC-01',
      name: ncName || 'Custom Block Rule',
      framework: ncFramework || 'Internal Policy',
      triggerKeywords: ncTriggers.join(', '),
      requiredEvidenceKeywords: ncEvidences.join(', '),
      penalty: ncPenalty,
    };
    return auditFinancialChange(
      {
        key: 'SANDBOX-TEST',
        summary: ncName,
        description: ncSampleText,
        priority: 'High',
        reporterName: 'Staff A',
        reporterId: 'u-a',
        assigneeName: 'Staff B',
        assigneeId: 'u-b',
      },
      sopDocs,
      { policyProfile, customRules: [draftRule] }
    );
  }, [ncCode, ncName, ncFramework, ncTriggers, ncEvidences, ncPenalty, ncSampleText, sopDocs, policyProfile]);

  const handleLoadNcTemplate = (tpl: (typeof NO_CODE_TEMPLATES)[number]) => {
    setNcCode(tpl.code);
    setNcName(tpl.name);
    setNcFramework(tpl.framework);
    setNcTriggers(tpl.triggers);
    setNcEvidences(tpl.evidences);
    setNcPenalty(tpl.penalty);
    setNcSavedMsg('');
  };

  const handlePublishNoCodeRule = () => {
    const built: CustomRule = {
      id: `nc-${Date.now()}`,
      code: ncCode.trim() || 'NC-01',
      name: ncName.trim() || 'No-Code Custom Rule',
      framework: ncFramework.trim() || 'Internal Compliance',
      triggerKeywords: ncTriggers.join(', '),
      requiredEvidenceKeywords: ncEvidences.join(', '),
      penalty: ncPenalty,
      createdAt: new Date().toISOString(),
    };
    onPublishRules([built]);
    setDriftResult(
      simulatePolicyDrift(cases, [built], sopDocs, {
        existingCustomRules: customRules,
        policyProfile,
      })
    );
    setNcSavedMsg(`積木規則 [${built.code}] 已發布生效，並完成全量存量變更 Policy Drift 回測！`);
  };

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
      {/* v3.0 Regulatory Knowledge Graph & Clause-Cited Q&A (Addresses Cyberport Scenario 6) */}
      <div className="bg-white border border-slate-200 rounded-2xl p-5 shadow-sm space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="text-sm font-bold text-navy-900 flex items-center gap-2">
              <Network className="w-4 h-4 text-gold-500" />
              {pickLocale(
                locale,
                '香港 / 大灣區金融監管知識圖譜與帶條款溯源問答 (RegKG Q&A · 對應數碼港金融場景 6)',
                '香港 / 大湾区金融监管知识图谱与带条款溯源问答 (RegKG Q&A · 对应数码港金融场景 6)',
                'HK / GBA Regulatory Knowledge Graph & Clause-Cited Q&A (Cyberport Scenario 6)'
              )}
            </h3>
            <p className="text-xs text-slate-500 mt-0.5">
              精準索引 HKMA、SFC、PCPD/CAC 大灣區標準合同、FATF 與 Fed SR 11-7 十二組核心條款，問答直給法條出處與聯動門禁規則。
            </p>
          </div>
          <span className="px-3 py-1 rounded-full text-xs font-bold bg-emerald-50 text-emerald-700 border border-emerald-200">
            置信度 {kgResult.confidence}% · 零幻覺檢索
          </span>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
          {/* Interactive Authority -> Control Graph */}
          <div className="lg:col-span-5 bg-slate-950 rounded-xl p-4 text-white space-y-2.5 border border-slate-800">
            <div className="text-[11px] font-bold text-gold-500 uppercase tracking-wider">
              RegKG Authority ↔ 8-Domain Mapping
            </div>
            <div className="space-y-2">
              {REG_KG_AUTHORITY_MAP.map((item) => {
                const active = item.controls.some((c) => kgResult.linkedControls.includes(c));
                return (
                  <div
                    key={item.authority}
                    className={`rounded-lg p-2.5 border text-xs flex items-center justify-between gap-2 transition ${
                      active
                        ? 'bg-navy-800 border-gold-500 shadow-sm'
                        : 'bg-navy-950/60 border-navy-800 opacity-75'
                    }`}
                  >
                    <span className="font-bold text-white">{item.label}</span>
                    <div className="flex flex-wrap gap-1">
                      {item.controls.map((ctrl) => (
                        <span
                          key={ctrl}
                          className={`px-2 py-0.5 rounded font-mono text-[10px] font-bold ${
                            kgResult.linkedControls.includes(ctrl)
                              ? 'bg-gold-500 text-navy-950'
                              : 'bg-navy-900 text-slate-300'
                          }`}
                        >
                          {ctrl}
                        </span>
                      ))}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Natural Language Q&A Panel */}
          <div className="lg:col-span-7 space-y-3">
            <div className="flex flex-wrap gap-1.5">
              {QUICK_KG_QUESTIONS.map((q) => (
                <button
                  key={q}
                  onClick={() => setKgQuestion(q)}
                  className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold border transition ${
                    kgQuestion === q
                      ? 'bg-navy-900 text-white border-navy-900'
                      : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100'
                  }`}
                >
                  {q}
                </button>
              ))}
            </div>

            <div className="relative">
              <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-2.5" />
              <input
                value={kgQuestion}
                onChange={(e) => setKgQuestion(e.target.value)}
                placeholder="輸入自然語言合規問題（例如：信貸評分卡模型上線前需要什麼回測？）..."
                className="w-full rounded-xl border border-slate-300 pl-10 pr-3 py-2 text-xs font-medium focus:outline-none focus:ring-2 focus:ring-navy-800"
              />
            </div>

            <div className="rounded-xl bg-blue-50/70 border border-blue-200 p-3.5 text-xs text-slate-800 space-y-1.5">
              <div className="font-bold text-navy-900">{kgResult.answerSummary}</div>
              <div className="text-[11px] text-blue-900 font-semibold">{kgResult.recommendedGateAction}</div>
            </div>

            <div className="grid grid-cols-1 gap-2">
              {kgResult.matchedClauses.map((cl) => (
                <div key={cl.id} className="border border-slate-200 rounded-xl p-2.5 text-xs flex items-start justify-between gap-3">
                  <div>
                    <div className="font-bold text-navy-900">
                      <span className="font-mono text-gold-600 mr-1.5">[{cl.clauseRef}]</span>
                      {cl.title}
                    </div>
                    <div className="text-[11px] text-slate-600 mt-0.5">{cl.summary}</div>
                  </div>
                  <span className="px-2 py-0.5 rounded bg-navy-900 text-white font-mono text-[10px] font-bold shrink-0">
                    {cl.controlId}
                  </span>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>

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

      {/* v4.0 No-Code Rule Builder Studio (Addresses Cyberport Scenario 7) */}
      <div className="bg-white border border-slate-200 rounded-2xl p-5 shadow-sm space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="text-sm font-bold text-navy-900 flex items-center gap-2">
              <Blocks className="w-4 h-4 text-gold-500" />
              職員無代碼合規規則積木工坊 (No-Code Rule Builder · 對應數碼港場景 7)
            </h3>
            <p className="text-xs text-slate-500 mt-0.5">
              無需編程即可像搭積木般自由拼裝觸發詞、必備合規證據與罰分權重，實時沙盒預演並一鍵熱更新至 8 域規則引擎。
            </p>
          </div>
          <div className="flex flex-wrap gap-1.5">
            {NO_CODE_TEMPLATES.map((tpl) => (
              <button
                key={tpl.code}
                onClick={() => handleLoadNcTemplate(tpl)}
                className={`px-2.5 py-1 rounded-lg text-[11px] font-bold border ${
                  ncCode === tpl.code
                    ? 'bg-navy-900 text-white border-navy-900'
                    : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100'
                }`}
              >
                {tpl.name}
              </button>
            ))}
          </div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 text-xs">
          <div className="space-y-3 bg-slate-50 border border-slate-200 rounded-xl p-4">
            <div className="grid grid-cols-3 gap-2">
              <input
                value={ncCode}
                onChange={(e) => setNcCode(e.target.value)}
                placeholder="規則編號"
                className="rounded-lg border border-slate-300 px-2.5 py-1.5 font-mono font-bold bg-white"
              />
              <input
                value={ncName}
                onChange={(e) => setNcName(e.target.value)}
                placeholder="規則名稱"
                className="col-span-2 rounded-lg border border-slate-300 px-2.5 py-1.5 font-bold bg-white"
              />
            </div>

            {/* Trigger Chips */}
            <div className="space-y-1.5">
              <div className="font-bold text-slate-700">IF 文本包含以下任意觸發積木：</div>
              <div className="flex flex-wrap gap-1.5">
                {ncTriggers.map((kw) => (
                  <button
                    key={kw}
                    onClick={() => setNcTriggers((prev) => prev.filter((x) => x !== kw))}
                    className="px-2 py-0.5 rounded-full bg-amber-100 text-amber-900 border border-amber-300 font-mono text-[11px]"
                    title="點擊移除積木"
                  >
                    {kw} ×
                  </button>
                ))}
              </div>
              <div className="flex gap-1.5">
                <input
                  value={ncNewTrigger}
                  onChange={(e) => setNcNewTrigger(e.target.value)}
                  placeholder="新增觸發詞（如 穩定幣）"
                  className="flex-1 rounded-lg border border-slate-300 px-2.5 py-1 bg-white"
                />
                <button
                  onClick={() => {
                    if (!ncNewTrigger.trim()) return;
                    setNcTriggers((p) => [...p, ncNewTrigger.trim()]);
                    setNcNewTrigger('');
                  }}
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-navy-900 text-white font-bold"
                >
                  <Plus className="w-3.5 h-3.5" /> 加積木
                </button>
              </div>
            </div>

            {/* Evidence Chips */}
            <div className="space-y-1.5">
              <div className="font-bold text-slate-700">THEN 必須具備以下合規證據積木（否則扣 +{ncPenalty} 分）：</div>
              <div className="flex flex-wrap gap-1.5">
                {ncEvidences.map((kw) => (
                  <button
                    key={kw}
                    onClick={() => setNcEvidences((prev) => prev.filter((x) => x !== kw))}
                    className="px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-900 border border-emerald-300 font-mono text-[11px]"
                    title="點擊移除積木"
                  >
                    {kw} ×
                  </button>
                ))}
              </div>
              <div className="flex gap-1.5">
                <input
                  value={ncNewEvidence}
                  onChange={(e) => setNcNewEvidence(e.target.value)}
                  placeholder="新增必備證據（如 牌照核驗）"
                  className="flex-1 rounded-lg border border-slate-300 px-2.5 py-1 bg-white"
                />
                <button
                  onClick={() => {
                    if (!ncNewEvidence.trim()) return;
                    setNcEvidences((p) => [...p, ncNewEvidence.trim()]);
                    setNcNewEvidence('');
                  }}
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-emerald-700 text-white font-bold"
                >
                  <Plus className="w-3.5 h-3.5" /> 加積木
                </button>
              </div>
            </div>

            <div className="flex items-center justify-between gap-3 pt-1">
              <span className="font-bold text-slate-700">風險扣分權重 (+{ncPenalty}):</span>
              <input
                type="range"
                min={5}
                max={40}
                value={ncPenalty}
                onChange={(e) => setNcPenalty(Number(e.target.value))}
                className="flex-1"
              />
            </div>
          </div>

          {/* Live Sandbox Tester & Publish */}
          <div className="space-y-3 flex flex-col justify-between bg-white border border-slate-200 rounded-xl p-4">
            <div className="space-y-2">
              <div className="font-bold text-navy-900">積木即時測試沙盒（隨打隨測）：</div>
              <textarea
                rows={4}
                value={ncSampleText}
                onChange={(e) => setNcSampleText(e.target.value)}
                className="w-full rounded-lg border border-slate-300 p-2.5 text-xs bg-slate-50"
              />
              {(() => {
                const hit = ncLiveReport.checks.find((c) => c.controlId === (ncCode || 'NC-01'));
                return (
                  <div className="rounded-lg bg-slate-50 border border-slate-200 p-2.5 flex items-center justify-between gap-2">
                    <span className="text-slate-700">
                      {hit ? hit.evidence : '未命中當前積木規則的觸發條件。'}
                    </span>
                    <span
                      className={`px-2.5 py-0.5 rounded-full font-bold border shrink-0 ${verdictBadgeStyle(
                        hit?.status || 'PASS'
                      )}`}
                    >
                      {hit?.status || 'NOT TRIGGERED'}
                    </span>
                  </div>
                );
              })()}
            </div>

            <div className="space-y-2">
              <button
                onClick={handlePublishNoCodeRule}
                className="w-full py-2.5 rounded-xl bg-navy-900 hover:bg-navy-800 text-white font-bold text-xs shadow-sm"
              >
                發布無代碼積木規則至全局引擎 + 立即跑 Policy Drift 回測
              </button>
              {ncSavedMsg && (
                <div className="text-emerald-700 font-semibold text-xs bg-emerald-50 border border-emerald-200 rounded-lg px-3 py-1.5">
                  {ncSavedMsg}
                </div>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
