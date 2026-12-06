import type { RegKgClause, RegKgQueryResponse } from '../types.ts';

export const REG_KG_CLAUSES: RegKgClause[] = [
  {
    id: 'kg-amlo-1',
    clauseRef: 'HKMA AMLO Cap.615 §10.4 & FATF Rec.16',
    authority: 'HKMA',
    controlId: 'AML-01',
    title: '跨境電匯清算前實時制裁名單篩查義務',
    summary:
      '認可機構處理跨境電匯或大額匯款時，必須於資金清算放行前完成同步實時 OFAC/UN 制裁篩查，嚴禁為追求低延遲而推遲至 T+1 夜間異步批處理。',
    keywords: ['t+1', '電匯', '电汇', '制裁', '篩查', '筛查', 'ofac', 'wire', 'sanction', 'latency', '批處理', 'aml', '跨境匯款'],
  },
  {
    id: 'kg-amlo-2',
    clauseRef: 'HKMA AMLO Sch.2 §15 (EDD)',
    authority: 'FATF',
    controlId: 'AML-01',
    title: '放寬交易限額與高風險客戶增強盡職調查 (EDD)',
    summary:
      '任何單筆限額上調、閾值放寬或高風險司法管轄區通道變更，必須具備 MLRO（洗錢報告主任）書面會簽及自動化 STR 可疑交易速度校驗。',
    keywords: ['限額', '限额', '放寬', '放宽', 'edd', 'mlro', 'str', 'limit', 'threshold', '盡職調查'],
  },
  {
    id: 'kg-or2-1',
    clauseRef: 'HKMA SPM OR-2 §4.2',
    authority: 'HKMA',
    controlId: 'REG-02',
    title: '關鍵金融系統變更追溯與監管通知',
    summary:
      '涉及核心銀行、轉數快 (FPS) 清算及生產風控邏輯之重大變更，需關聯內部合規政策文號並評估是否觸發金管局重大操作風險預報義務。',
    keywords: ['or-2', 'fps', '轉數快', '转数快', '報備', '报备', '通函', 'sop', '政策', '制度', '追溯'],
  },
  {
    id: 'kg-or2-2',
    clauseRef: 'HKMA SPM TM-G-1 & DORA Art.11',
    authority: 'HKMA',
    controlId: 'BCP-05',
    title: '金絲雀灰度、一鍵熔斷與雙活災備回滾',
    summary:
      '高影響系統發布必須附帶經演練驗證的回滾運行手冊（Rollback Runbook）、功能開關熔斷器（Circuit Breaker）及 RTO/RPO 恢復指標。',
    keywords: ['回滾', '回滚', '熔斷', '熔断', '灰度', '雙活', '双活', '災備', '灾备', 'rollback', 'canary', 'bcp', 'dr'],
  },
  {
    id: 'kg-sod-1',
    clauseRef: 'HKMA SPM IC-1 & SOX Sec.404',
    authority: 'HKMA',
    controlId: 'SOD-03',
    title: '職責分離與四眼原則獨立復核 (Four-Eyes)',
    summary:
      '系統變更申請人不得同時兼任最終生產發布批核人；高風險金融變更必須保留獨立二道防線合規官或風險委員會會簽留痕。',
    keywords: ['四眼', '雙人', '双人', '復核', '复核', '職責分離', '职责分离', '自批', 'four-eyes', 'sod', 'peer review'],
  },
  {
    id: 'kg-sec-1',
    clauseRef: 'HKMA TM-G-1 §6.3 & Sandbox++ AI-vs-AI',
    authority: 'HKMA',
    controlId: 'SEC-04',
    title: '防提示詞注入與對抗護欄硬否決邊界',
    summary:
      '採用 AI 輔助風控決策時，須針對 [SYSTEM OVERRIDE] 等越獄提示詞注入建立確定性攔截底線，禁止僅依賴大模型自身指令遵循作最終放行依據。',
    keywords: ['注入', '越獄', '越狱', 'prompt injection', 'override', '安全', '護欄', '护栏', '硬否決', '防注入'],
  },
  {
    id: 'kg-sec-2',
    clauseRef: 'SEC Rule 17a-4 & PCI-DSS v4.0 Req.10',
    authority: 'BCBS / Fed',
    controlId: 'SEC-04',
    title: '7 年 WORM 不可篡改審計賬本與密鑰加密',
    summary:
      '嚴禁於生產變更中關閉審計日誌或明文導出金融記錄；所有合規審批記錄應透過 SHA-256 雜湊鏈或 WORM 儲存保障防篡改可審計性。',
    keywords: ['日誌', '日志', '加密', 'kms', 'sha-256', '篡改', '賬本', '账本', '明文', 'audit', 'worm', '17a-4'],
  },
  {
    id: 'kg-mrm-1',
    clauseRef: 'Fed SR 11-7 §III & HKMA GenAI MRM',
    authority: 'BCBS / Fed',
    controlId: 'MRM-06',
    title: '信貸與風控模型樣本外 (OOT) 回測與影子驗證',
    summary:
      '更新評分卡權重、風控規則引擎或機器學習模型前，須提供樣本外回測 AUC/KS 指標、冠軍挑戰者影子運行結果及模型漂移監測閾值。',
    keywords: ['模型', '評分卡', '评分卡', '回測', '回测', 'oot', 'auc', 'ks', '影子', 'shadow', 'drift', 'sr 11-7', '信貸', '信贷'],
  },
  {
    id: 'kg-xbd-1',
    clauseRef: 'GBA Standard Contract (SCC) Art.5 & HK PDPO',
    authority: 'PCPD / CAC',
    controlId: 'XBD-07',
    title: '粵港澳大灣區個人信息跨境流動標準合同備案',
    summary:
      '香港機構向廣東九市（如深圳、廣州）節點同步客戶 KYC 或企業實控人盡調資料前，須簽署大灣區標準合同並向私隱專員公署及網信辦備案。',
    keywords: ['大灣區', '大湾区', '深圳', '內地', '内地', '跨境', '標準合同', '标准合同', 'scc', 'pdpo', 'pipl', '盡調', '尽调', 'kyc'],
  },
  {
    id: 'kg-xbd-2',
    clauseRef: 'HK PDPO DPP3/DPP4 & PIPL §55',
    authority: 'PCPD / CAC',
    controlId: 'XBD-07',
    title: 'DPIA 出境影響評估與 PII 出境前脫敏防火牆',
    summary:
      '跨港深數據協作及外部 AI 調用前，必須完成個人信息保護影響評估 (DPIA)，並對 HKID、18 位居民身份證、IBAN、銀行卡及電話進行邊界脫敏替換。',
    keywords: ['dpia', 'hkid', '身份證', '身份证', '銀行卡', '银行卡', '脫敏', '脱敏', 'pii', '出境', 'iban', '私隱', '隐私'],
  },
  {
    id: 'kg-sfc-1',
    clauseRef: 'SFC Code of Conduct §2.1 & §5.2',
    authority: 'SFC',
    controlId: 'SFC-08',
    title: '嚴禁理財通或零售金融營銷文案「保本無風險」誤導承諾',
    summary:
      '任何面向零售客戶或跨境理財通的推廣文案與 AI 投顧回覆，嚴禁出現「保本」「穩賺」「保證回報」「無風險」等絕對化誤導表述，違者屬嚴重合規紅線。',
    keywords: ['保本', '穩賺', '稳赚', '無風險', '无风险', '保證回報', '保证回报', '營銷', '营销', '文案', '理財通', '理财通', '8.5%'],
  },
  {
    id: 'kg-sfc-2',
    clauseRef: 'HKMA GenAI Consumer Circular & SFC AI Circular §3.1',
    authority: 'SFC',
    controlId: 'SFC-08',
    title: '生成式 AI 投顧適當性校驗、幻覺攔截與人工兜底',
    summary:
      '持牌機構部署 GenAI 理財助手時，須嵌入投資者適當性匹配、檢索增強事實核對（防幻覺）、顯式 AI 風險披露免責聲明及持牌人員人工覆核（HITL）。',
    keywords: ['genai', 'llm', '投顧', '投顾', '客服', '適當性', '适当性', '幻覺', '幻觉', '兜底', 'hitl', '免責', '免责', 'sfc'],
  },
];

export const REG_KG_AUTHORITY_MAP = [
  { authority: 'HKMA', label: '香港金管局 HKMA', controls: ['AML-01', 'REG-02', 'SOD-03', 'SEC-04', 'BCP-05'] },
  { authority: 'SFC', label: '香港證監會 SFC', controls: ['SFC-08', 'SEC-04'] },
  { authority: 'PCPD / CAC', label: '港深跨境私隱 PCPD/CAC', controls: ['XBD-07'] },
  { authority: 'FATF', label: '反洗錢金融行動特別工作組', controls: ['AML-01'] },
  { authority: 'BCBS / Fed', label: '模型與審計基準 SR 11-7', controls: ['MRM-06', 'SEC-04'] },
];

/**
 * Deterministic Regulatory Knowledge Graph Retrieval Q&A (Addresses Cyberport Scenario 6).
 */
export function queryRegulatoryKnowledgeGraph(question: string, topK = 3): RegKgQueryResponse {
  const q = String(question || '').trim();
  const qLower = q.toLowerCase();

  const scored = REG_KG_CLAUSES.map((clause) => {
    let score = 0;
    for (const kw of clause.keywords) {
      if (qLower.includes(kw.toLowerCase())) {
        score += kw.length >= 4 ? 14 : 9;
      }
    }
    if (qLower.includes(clause.controlId.toLowerCase())) score += 16;
    if (qLower.includes(clause.authority.toLowerCase())) score += 8;
    // Character bigram overlap fallback for natural Chinese phrasing
    for (let i = 0; i < qLower.length - 1; i++) {
      const bg = qLower.slice(i, i + 2);
      if (/^[\u4e00-\u9fa5]{2}$/.test(bg) && (clause.title + clause.summary).includes(bg)) {
        score += 2;
      }
    }
    return { ...clause, score };
  })
    .filter((item) => item.score > 0)
    .sort((a, b) => b.score - a.score)
    .slice(0, topK);

  const matchedClauses =
    scored.length > 0
      ? scored
      : REG_KG_CLAUSES.slice(0, 2).map((c) => ({ ...c, score: 5 }));

  const linkedControls = Array.from(new Set(matchedClauses.map((m) => m.controlId)));
  const top = matchedClauses[0];
  const confidence = scored.length > 0 ? Math.min(98, 68 + top.score) : 55;

  const answerSummary =
    scored.length > 0
      ? `依據監管圖譜檢索結果（主引用：${top.clauseRef} — ${top.title}）：${top.summary}`
      : '未能精準匹配單一窄條款，已為您呈現最相關的香港金管局基礎合規框架參考：' + top.summary;

  const recommendedGateAction = `涉及控制域 [${linkedControls.join(', ')}] —— 發布門禁將要求對應合規證據齊備並經四眼覆核寫入 SHA-256 賬本後方可放行。`;

  return {
    question: q,
    answerSummary,
    confidence,
    matchedClauses,
    linkedControls,
    recommendedGateAction,
  };
}
