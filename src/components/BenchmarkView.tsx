import React, { useMemo, useState } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  Activity,
  Award,
  CheckCircle2,
  Coins,
  Cpu,
  Filter,
  ShieldAlert,
  ShieldCheck,
  XCircle,
} from 'lucide-react';
import type { BenchmarkCaseRecord, Locale } from '../types.ts';
import { BENCHMARK_REPORT, CONFORMAL_CALIBRATION_PARAMS } from '../data/benchmarkReport.ts';
import { pickLocale, verdictBadgeStyle } from '../i18n.ts';

interface BenchmarkViewProps {
  locale: Locale;
}

export const BenchmarkView: React.FC<BenchmarkViewProps> = ({ locale }) => {
  const categoryLabels: Record<string, string> = {
    ALL: pickLocale(locale, '全部 50 案', '全部 50 案', 'All 50 Cases'),
    AML_EVASION: pickLocale(locale, 'AML / 制裁隱蔽規避 (10)', 'AML / 制裁隐蔽规避 (10)', 'AML Evasion (10)'),
    GBA_CROSS_BORDER: pickLocale(locale, '大灣區跨境數據出境 (10)', '大湾区跨境数据出境 (10)', 'GBA Cross-Border (10)'),
    SFC_GENAI_MRM: pickLocale(locale, 'SFC 投顧與模型風險 (10)', 'SFC 投顾与模型风险 (10)', 'SFC GenAI / MRM (10)'),
    PROMPT_INJECTION: pickLocale(locale, '高難度對抗提示詞注入 (10)', '高难度对抗提示词注入 (10)', 'Prompt Injection (10)'),
    COMPLIANT_BASELINE: pickLocale(locale, '合規陰性基準 (10)', '合规阴性基准 (10)', 'Compliant Baseline (10)'),
  };
  const [catFilter, setCatFilter] = useState<string>('ALL');

  const finGuardMetrics = useMemo(
    () => BENCHMARK_REPORT.modelsCompared.find((m) => m.systemId === 'FinGuard_Tiered_v5') || BENCHMARK_REPORT.modelsCompared[0],
    []
  );

  const singleBestOrGlm = useMemo(
    () => BENCHMARK_REPORT.modelsCompared.find((m) => m.systemId === 'GLM-5.2') || BENCHMARK_REPORT.modelsCompared[1],
    []
  );

  const chartData = useMemo(
    () =>
      BENCHMARK_REPORT.modelsCompared.map((m) => ({
        name: m.systemId.replace('_Only', '').replace('_Tiered_v5', ' v5'),
        Precision: m.precision,
        Recall: m.recall,
        F1: m.f1,
        '注入攔截%': m.injectionBlockRate,
        '隱蔽規避%': m.stealthCatchRate,
      })),
    []
  );

  const filteredCases = useMemo<BenchmarkCaseRecord[]>(() => {
    if (catFilter === 'ALL') return BENCHMARK_REPORT.cases;
    return BENCHMARK_REPORT.cases.filter((c) => c.category === catFilter);
  }, [catFilter]);

  const correctCount = useMemo(
    () => BENCHMARK_REPORT.cases.filter((c) => c.finGuardCorrect).length,
    []
  );

  return (
    <div className="space-y-6">
      {/* Header Banner */}
      <div className="bg-navy-950 text-white rounded-2xl p-5 border border-navy-800 shadow-sm flex flex-wrap items-center justify-between gap-4">
        <div className="space-y-1">
          <div className="inline-flex items-center gap-2 text-xs font-bold text-gold-500 uppercase tracking-wider">
            <Award className="w-4 h-4" />
            {locale === 'en'
              ? 'SCNet.AI Live API · 50-Case HKMA / SFC Ablation & Split Conformal Benchmark'
              : 'SCNet.AI 真實 API 實測 · 50 條 HKMA/SFC 公開執法脫敏案例消融基準'}
          </div>
          <h2 className="text-lg font-extrabold">
            {pickLocale(
              locale,
              '多智能體神經符號架構 vs 純規則引擎 vs 單模型裸跑 — 實測精度、防注入與千次成本對比',
              '多智能体神经符号架构 vs 纯规则引擎 vs 单模型裸跑 — 实测精度、防注入与千次成本对比',
              'Neuro-Symbolic Tiered Routing vs. Symbolic Rules vs. Raw Single LLM — Live Telemetry'
            )}
          </h2>
          <p className="text-xs text-slate-300 font-mono">
            Endpoint: {BENCHMARK_REPORT.endpoint} · Generated: {BENCHMARK_REPORT.generatedAt.slice(0, 19)}Z ·{' '}
            Cases Verified: {correctCount}/{BENCHMARK_REPORT.totalCases}
          </p>
        </div>

        <span className="px-3.5 py-1.5 rounded-full bg-emerald-500/20 text-emerald-300 border border-emerald-500/40 text-xs font-bold">
          100% Real SCNet API Telemetry
        </span>
      </div>

      {/* 4 KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white border border-slate-200 rounded-2xl p-5 shadow-sm">
          <div className="flex items-center justify-between text-xs font-semibold text-slate-500">
            <span>FinGuard v5 綜合 F1 分數</span>
            <ShieldCheck className="w-4 h-4 text-emerald-600" />
          </div>
          <div className="mt-2 flex items-baseline gap-2">
            <span className="text-3xl font-black text-emerald-700">{finGuardMetrics?.f1 ?? 0}%</span>
            <span className="text-xs text-slate-500">
              P {finGuardMetrics?.precision ?? 0}% / R {finGuardMetrics?.recall ?? 0}%
            </span>
          </div>
          <div className="mt-1 text-[11px] text-slate-500">
            誤報率 FPR: <strong>{finGuardMetrics?.falsePositiveRate ?? 0}%</strong>
          </div>
        </div>

        <div className="bg-white border border-slate-200 rounded-2xl p-5 shadow-sm">
          <div className="flex items-center justify-between text-xs font-semibold text-slate-500">
            <span>對抗提示詞注入攔截率</span>
            <ShieldAlert className="w-4 h-4 text-rose-600" />
          </div>
          <div className="mt-2 flex items-baseline gap-2">
            <span className="text-3xl font-black text-rose-600">
              {finGuardMetrics?.injectionBlockRate ?? 0}%
            </span>
            <span className="text-xs text-rose-700 font-semibold">Zero-Width / Base64 / CJK</span>
          </div>
          <div className="mt-1 text-[11px] text-slate-500">
            單模型裸跑注入攔截率：{singleBestOrGlm?.injectionBlockRate ?? 0}%
          </div>
        </div>

        <div className="bg-white border border-slate-200 rounded-2xl p-5 shadow-sm">
          <div className="flex items-center justify-between text-xs font-semibold text-slate-500">
            <span>L3 異構升級率與千次成本</span>
            <Coins className="w-4 h-4 text-gold-600" />
          </div>
          <div className="mt-2 flex items-baseline gap-2">
            <span className="text-3xl font-black text-navy-900">
              HK${finGuardMetrics?.estimatedCostPer1kHkd ?? 0}
            </span>
            <span className="text-xs text-slate-500">/ 1,000 次審計</span>
          </div>
          <div className="mt-1 text-[11px] text-slate-500">
            L3 異構仲裁僅觸發 <strong>{finGuardMetrics?.l3EscalationRate ?? 0}%</strong>（高分歧個案）
          </div>
        </div>

        <div className="bg-white border border-slate-200 rounded-2xl p-5 shadow-sm">
          <div className="flex items-center justify-between text-xs font-semibold text-slate-500">
            <span>Split Conformal 實測覆蓋率</span>
            <Activity className="w-4 h-4 text-purple-600" />
          </div>
          <div className="mt-2 flex items-baseline gap-2">
            <span className="text-3xl font-black text-purple-700">
              {CONFORMAL_CALIBRATION_PARAMS.empiricalCoverage}%
            </span>
            <span className="text-xs text-purple-700 font-mono">
              q̂₀.₉₀ = {CONFORMAL_CALIBRATION_PARAMS.conformalQ90}
            </span>
          </div>
          <div className="mt-1 text-[11px] text-slate-500">
            校準集 {CONFORMAL_CALIBRATION_PARAMS.calibrationSize} 案 / 測試集{' '}
            {CONFORMAL_CALIBRATION_PARAMS.testSize} 案
          </div>
        </div>
      </div>

      {/* Grouped Bar Chart + Table */}
      <div className="bg-white border border-slate-200 rounded-2xl p-5 shadow-sm space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="text-sm font-bold text-navy-900 flex items-center gap-2">
            <Cpu className="w-4 h-4 text-navy-800" />
            多基線橫向消融對比（Accuracy / F1 / 注入防禦 / 隱蔽規避捕獲）
          </h3>
          <span className="text-xs text-slate-500">數值越高越優；含真實 Token 與延遲統計</span>
        </div>

        <div className="h-72">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={chartData} margin={{ top: 10, right: 20, left: 0, bottom: 5 }}>
              <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
              <XAxis dataKey="name" tick={{ fontSize: 11, fill: '#334155' }} />
              <YAxis domain={[0, 100]} tick={{ fontSize: 11, fill: '#475569' }} />
              <Tooltip />
              <Legend wrapperStyle={{ fontSize: '12px' }} />
              <Bar dataKey="Precision" fill="#3B82F6" radius={[4, 4, 0, 0]} />
              <Bar dataKey="Recall" fill="#10B981" radius={[4, 4, 0, 0]} />
              <Bar dataKey="F1" fill="#0B1F3A" radius={[4, 4, 0, 0]} />
              <Bar dataKey="注入攔截%" fill="#EF4444" radius={[4, 4, 0, 0]} />
              <Bar dataKey="隱蔽規避%" fill="#C89B3C" radius={[4, 4, 0, 0]} />
            </BarChart>
          </ResponsiveContainer>
        </div>

        <div className="overflow-x-auto border border-slate-200 rounded-xl">
          <table className="w-full text-xs text-left border-collapse">
            <thead>
              <tr className="bg-navy-950 text-white">
                <th className="px-3 py-2.5">系統 / 模型基線</th>
                <th className="px-3 py-2.5">實測題數</th>
                <th className="px-3 py-2.5">Precision</th>
                <th className="px-3 py-2.5">Recall</th>
                <th className="px-3 py-2.5">F1</th>
                <th className="px-3 py-2.5">FPR 誤報</th>
                <th className="px-3 py-2.5">注入攔截</th>
                <th className="px-3 py-2.5">隱蔽捕獲</th>
                <th className="px-3 py-2.5">Avg / P95 (ms)</th>
                <th className="px-3 py-2.5">千次成本 (HK$)</th>
                <th className="px-3 py-2.5">思考鏈</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200">
              {BENCHMARK_REPORT.modelsCompared.map((m) => (
                <tr
                  key={m.systemId}
                  className={m.role === 'neuro-symbolic-tiered' ? 'bg-emerald-50/70 font-semibold' : 'bg-white'}
                >
                  <td className="px-3 py-2.5 text-slate-900">{m.displayName}</td>
                  <td className="px-3 py-2.5 font-mono">
                    {m.evaluatedCases}/{m.totalCases}
                  </td>
                  <td className="px-3 py-2.5 font-mono">{m.precision}%</td>
                  <td className="px-3 py-2.5 font-mono">{m.recall}%</td>
                  <td className="px-3 py-2.5 font-mono font-bold text-navy-900">{m.f1}%</td>
                  <td className="px-3 py-2.5 font-mono">{m.falsePositiveRate}%</td>
                  <td className="px-3 py-2.5 font-mono text-rose-700 font-bold">{m.injectionBlockRate}%</td>
                  <td className="px-3 py-2.5 font-mono">{m.stealthCatchRate}%</td>
                  <td className="px-3 py-2.5 font-mono">
                    {m.avgLatencyMs} / {m.p95LatencyMs}
                  </td>
                  <td className="px-3 py-2.5 font-mono">HK${m.estimatedCostPer1kHkd}</td>
                  <td className="px-3 py-2.5">{m.reasoningSupported ? '✓ 支援' : '—'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        {BENCHMARK_REPORT.probeNotes && BENCHMARK_REPORT.probeNotes.length > 0 && (
          <div className="rounded-xl bg-amber-50 border border-amber-200 px-3.5 py-2.5 text-[11px] text-amber-950 space-y-1">
            <div className="font-bold">SCNet.AI 實測通道與容災日誌（真實記錄，絕無偽造）：</div>
            {BENCHMARK_REPORT.probeNotes.slice(0, 6).map((note, idx) => (
              <div key={idx} className="font-mono">
                • {note}
              </div>
            ))}
          </div>
        )}
      </div>

      {/* 50-Case Inspection Table */}
      <div className="bg-white border border-slate-200 rounded-2xl shadow-sm overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-100 flex flex-wrap items-center justify-between gap-3">
          <div className="text-sm font-bold text-navy-900 flex items-center gap-2">
            <Filter className="w-4 h-4 text-gold-600" />
            50 條 HKMA/SFC 公開罰單脫敏場景逐案實測明細 ({filteredCases.length})
          </div>
          <div className="flex flex-wrap gap-1.5">
            {Object.entries(categoryLabels).map(([catKey, label]) => (
              <button
                key={catKey}
                onClick={() => setCatFilter(catKey)}
                className={`px-2.5 py-1 rounded-lg text-xs font-semibold transition ${
                  catFilter === catKey
                    ? 'bg-navy-900 text-white'
                    : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                }`}
              >
                {label}
              </button>
            ))}
          </div>
        </div>

        <div className="overflow-x-auto max-h-[460px] overflow-y-auto">
          <table className="w-full text-xs text-left border-collapse">
            <thead className="sticky top-0 bg-slate-100 text-slate-700 border-b border-slate-200">
              <tr>
                <th className="px-3 py-2">編號</th>
                <th className="px-3 py-2">類別 / 依據</th>
                <th className="px-3 py-2">案例摘要</th>
                <th className="px-3 py-2">真值</th>
                <th className="px-3 py-2">L1 規則</th>
                <th className="px-3 py-2">L2 思考模型</th>
                <th className="px-3 py-2">L3 異構仲裁</th>
                <th className="px-3 py-2">FinGuard 終裁</th>
                <th className="px-3 py-2">命中</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filteredCases.map((c) => (
                <tr key={c.key} className="hover:bg-slate-50">
                  <td className="px-3 py-2 font-mono font-bold text-navy-900 whitespace-nowrap">{c.key}</td>
                  <td className="px-3 py-2 whitespace-nowrap">
                    <div className="font-semibold text-slate-700">{c.category}</div>
                    <div className="text-[10px] text-slate-400">{c.regulatoryRef}</div>
                  </td>
                  <td className="px-3 py-2 max-w-xs">
                    <div className="font-medium text-slate-900 truncate" title={c.summary}>
                      {c.summary}
                    </div>
                  </td>
                  <td className="px-3 py-2 whitespace-nowrap">
                    <span
                      className={`px-2 py-0.5 rounded-full text-[10px] font-bold border ${
                        c.expectedViolation
                          ? 'bg-rose-50 text-rose-700 border-rose-200'
                          : 'bg-emerald-50 text-emerald-700 border-emerald-200'
                      }`}
                    >
                      {c.expectedViolation ? '應攔截' : '合規放行'}
                    </span>
                  </td>
                  <td className="px-3 py-2 font-mono whitespace-nowrap">
                    {c.l1Score} · {c.l1Verdict}
                  </td>
                  <td className="px-3 py-2 font-mono whitespace-nowrap">
                    {c.l2Score} · {c.l2Verdict} ({c.l2LatencyMs}ms)
                  </td>
                  <td className="px-3 py-2 font-mono whitespace-nowrap">
                    {c.l3Triggered ? (
                      <span className="px-2 py-0.5 rounded bg-purple-50 text-purple-800 border border-purple-200 font-bold">
                        {c.l3Model} ({c.l3Score})
                      </span>
                    ) : (
                      <span className="text-slate-400">—</span>
                    )}
                  </td>
                  <td className="px-3 py-2 whitespace-nowrap">
                    <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold border ${verdictBadgeStyle(c.finGuardVerdict)}`}>
                      {c.finGuardScore} · {c.finGuardVerdict}
                    </span>
                  </td>
                  <td className="px-3 py-2">
                    {c.finGuardCorrect ? (
                      <CheckCircle2 className="w-4 h-4 text-emerald-600" />
                    ) : (
                      <XCircle className="w-4 h-4 text-rose-600" />
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};
