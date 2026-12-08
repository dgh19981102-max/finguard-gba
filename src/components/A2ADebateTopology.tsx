import React, { useEffect, useState } from 'react';
import { ChevronDown, ChevronUp, Gauge, Network, Play, ShieldAlert, Sparkles } from 'lucide-react';
import type { A2AMessage, Locale, UncertaintyCalibration } from '../types.ts';
import { pickLocale } from '../i18n.ts';

interface A2ADebateTopologyProps {
  locale?: Locale;
  messages: A2AMessage[];
  calibration: UncertaintyCalibration;
  triggerSeq?: string;
}

const NODE_LAYOUT = [
  { id: 'PII_FIREWALL', x: 18, y: 24, short: 'Agent 0\nPII 防火牆' },
  { id: 'SYMBOLIC_ENGINE', x: 230, y: 24, short: 'Agent 1\n8 域符號 (45%)' },
  { id: 'NEURAL_AUDITOR', x: 452, y: 24, short: 'Agent 2\n語義 MaaS (55%)' },
  { id: 'DEVILS_ADVOCATE', x: 674, y: 24, short: 'Agent 3\n紅隊質詢 (AI vs AI)' },
  { id: 'GOVERNANCE_ARBITER', x: 896, y: 24, short: 'Agent 4\n保形仲裁 / Merkle' },
] as const;

export const A2ADebateTopology: React.FC<A2ADebateTopologyProps> = ({
  locale = 'zh-HK',
  messages,
  calibration,
  triggerSeq,
}) => {
  const [expanded, setExpanded] = useState(true);
  const [activeHop, setActiveHop] = useState<number>(5);
  const [replayNonce, setReplayNonce] = useState(0);

  // Smooth step-by-step A2A hop pulse animation whenever triggerSeq changes or user clicks Replay
  useEffect(() => {
    setActiveHop(1);
    let step = 1;
    const timer = setInterval(() => {
      step += 1;
      setActiveHop(step);
      if (step >= 5) clearInterval(timer);
    }, 260);
    return () => clearInterval(timer);
  }, [triggerSeq, replayNonce]);

  const stanceColors = (stance: A2AMessage['stance']) => {
    switch (stance) {
      case 'CHALLENGE':
        return { border: '#7C3AED', badge: 'bg-purple-100 text-purple-800 border-purple-300' };
      case 'ALERT':
        return { border: '#E11D48', badge: 'bg-rose-100 text-rose-800 border-rose-300' };
      case 'SEALED':
        return { border: '#059669', badge: 'bg-emerald-100 text-emerald-800 border-emerald-300' };
      default:
        return { border: '#2563EB', badge: 'bg-blue-100 text-blue-800 border-blue-200' };
    }
  };

  return (
    <div className="bg-white border border-slate-200 rounded-2xl p-5 shadow-sm space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <Network className="w-5 h-5 text-navy-900" />
          <div>
            <h3 className="text-sm font-bold text-navy-900">
              {pickLocale(
                locale,
                'A2A 五智能體標準協議拓撲 & 保形不確定性校準 (AI vs. AI Debate & Conformal Calibration)',
                'A2A 五智能体标准协议拓扑 & 保形不确定性校准 (AI vs. AI Debate & Conformal Calibration)',
                'A2A 5-Agent Debate Protocol Topology & Split Conformal Calibration'
              )}
            </h3>
            <p className="text-[11px] text-slate-500">
              {pickLocale(
                locale,
                '對標香港金管局 Sandbox++：實時逐跳推演「紅隊反方質詢官（Devil\'s Advocate）」與分歧熵選擇性拒答機制',
                '对标香港金管局 Sandbox++：实时逐跳推演「红队反方质询官（Devil\'s Advocate）」与分歧熵选择性拒答机制',
                'HKMA Sandbox++ Aligned: Live hop-by-hop Devil\'s Advocate cross-exam & selective abstention'
              )}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <button
            onClick={() => setReplayNonce((n) => n + 1)}
            className="inline-flex items-center gap-1 text-xs font-bold text-white bg-navy-900 hover:bg-navy-800 px-3 py-1.5 rounded-xl transition"
          >
            <Play className="w-3.5 h-3.5 text-gold-500" />
            {pickLocale(locale, '重播 A2A 推演動畫', '重播 A2A 推演动画', 'Replay A2A Debate')}
          </button>
          <button
            onClick={() => setExpanded((v) => !v)}
            className="inline-flex items-center gap-1 text-xs font-bold text-navy-900 bg-slate-100 hover:bg-slate-200 px-3 py-1.5 rounded-xl transition"
          >
            {expanded ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
            {expanded
              ? pickLocale(locale, '收起 A2A 辯論細節', '收起 A2A 辩论细节', 'Hide A2A Details')
              : pickLocale(locale, '展開 A2A 辯論細節', '展开 A2A 辩论细节', 'Show A2A Details')}
          </button>
        </div>
      </div>

      {/* Conformal Uncertainty Calibration Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-4 gap-3 bg-slate-50 border border-slate-200 rounded-xl p-3.5 text-xs">
        <div className="flex items-center gap-2.5">
          <Gauge className="w-4 h-4 text-blue-600 shrink-0" />
          <div>
            <div className="text-[11px] text-slate-500">雙引擎校準置信度</div>
            <div className="font-mono text-base font-black text-navy-900">{calibration.confidencePercent}%</div>
          </div>
        </div>
        <div>
          <div className="text-[11px] text-slate-500">分歧熵 Divergence Entropy</div>
          <div className="font-mono text-base font-black text-purple-700">
            H = {calibration.divergenceEntropy.toFixed(3)}
          </div>
        </div>
        <div>
          <div className="text-[11px] text-slate-500">95% 保形風險區間</div>
          <div className="font-mono text-base font-black text-slate-900">
            [{calibration.riskInterval[0]}, {calibration.riskInterval[1]}] / 100
          </div>
        </div>
        <div className="flex items-center justify-end">
          {calibration.abstentionTriggered ? (
            <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-purple-100 border border-purple-300 text-purple-900 font-bold text-[11px]">
              <ShieldAlert className="w-3.5 h-3.5" />
              Selective Abstention · 強制人機接管
            </span>
          ) : calibration.stpEligible ? (
            <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-emerald-100 border border-emerald-300 text-emerald-900 font-bold text-[11px]">
              <Sparkles className="w-3.5 h-3.5" />
              STP 直通放行資格
            </span>
          ) : (
            <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-amber-100 border border-amber-300 text-amber-900 font-bold text-[11px]">
              標準雙線治理覆核
            </span>
          )}
        </div>
      </div>

      {/* Live Animated 5-Agent SVG Topology */}
      <div className="overflow-x-auto bg-slate-950 rounded-xl p-3 border border-slate-800">
        <svg viewBox="0 0 1080 118" className="w-full min-w-[780px] h-24">
          <defs>
            <marker id="a2aArrow" markerWidth="7" markerHeight="7" refX="6" refY="3.5" orient="auto">
              <path d="M0,0 L7,3.5 L0,7 Z" fill="#C89B3C" />
            </marker>
          </defs>
          {NODE_LAYOUT.map((node, idx) => {
            const msg = messages[idx];
            const palette = stanceColors(msg?.stance || 'PASS');
            const isReached = idx + 1 <= activeHop;
            const isCurrent = idx + 1 === activeHop && activeHop < 5;
            const nextNode = NODE_LAYOUT[idx + 1];
            const [line1, line2] = node.short.split('\n');
            return (
              <g key={node.id} style={{ opacity: isReached ? 1 : 0.35, transition: 'opacity 240ms ease' }}>
                {nextNode && (
                  <line
                    x1={node.x + 168}
                    y1={58}
                    x2={nextNode.x - 4}
                    y2={58}
                    stroke={idx + 1 < activeHop ? '#C89B3C' : '#334155'}
                    strokeWidth={idx + 1 < activeHop ? '2.5' : '1.5'}
                    strokeDasharray="5,4"
                    markerEnd="url(#a2aArrow)"
                  />
                )}
                <rect
                  x={node.x}
                  y={24}
                  width="168"
                  height="68"
                  rx="10"
                  fill={isCurrent ? '#1B3B6B' : '#0B1F3A'}
                  stroke={isReached ? palette.border : '#334155'}
                  strokeWidth={isCurrent ? '3.5' : '2.5'}
                />
                <text x={node.x + 84} y={47} fill="#FDE68A" fontSize="11" fontWeight="bold" textAnchor="middle">
                  {line1}
                </text>
                <text x={node.x + 84} y={65} fill="#FFFFFF" fontSize="11.5" fontWeight="bold" textAnchor="middle">
                  {line2}
                </text>
                <text x={node.x + 84} y={82} fill="#94A3B8" fontSize="9.5" textAnchor="middle">
                  {msg && isReached ? `${msg.intent} · ${msg.confidence}% · ${msg.latencyMs}ms` : 'WAITING...'}
                </text>
              </g>
            );
          })}
        </svg>
      </div>

      {/* Progressive A2A Debate Cards */}
      {expanded && (
        <div className="space-y-2">
          <div className="text-[11px] text-slate-600 font-medium">{calibration.calibrationNote}</div>
          <div className="grid grid-cols-1 md:grid-cols-5 gap-2.5">
            {messages.map((m, idx) => {
              const p = stanceColors(m.stance);
              const visible = idx + 1 <= activeHop;
              return (
                <div
                  key={m.id}
                  className={`rounded-xl border border-slate-200 p-3 text-xs flex flex-col justify-between gap-2 bg-slate-50/70 transition-all duration-300 ${
                    visible ? 'opacity-100 translate-y-0' : 'opacity-25 translate-y-1'
                  }`}
                >
                  <div className="space-y-1">
                    <div className="flex items-center justify-between gap-1">
                      <span className="font-mono text-[10px] font-bold text-slate-500">MSG #{m.step}</span>
                      <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold border ${p.badge}`}>
                        {m.intent}
                      </span>
                    </div>
                    <div className="font-bold text-navy-900 leading-tight">{m.fromLabel}</div>
                    <div className="text-[11px] text-slate-700 leading-snug">{m.summary}</div>
                  </div>
                  <div className="pt-1 border-t border-slate-200 flex items-center justify-between text-[10px] font-mono text-slate-500">
                    <span className="truncate">{m.citations.slice(0, 2).join(', ')}</span>
                    <span>#{m.payloadHash.slice(0, 6)}</span>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
};
