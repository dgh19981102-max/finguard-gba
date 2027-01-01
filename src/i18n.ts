import type { Locale } from './types.ts';

export function pickLocale(locale: Locale, zhHk: string, zhCn: string, en: string): string {
  if (locale === 'zh-CN') return zhCn;
  if (locale === 'en') return en;
  return zhHk;
}

export const LOCALE_LABELS: Record<Locale, string> = {
  'zh-HK': '繁體中文',
  'zh-CN': '简体中文',
  en: 'English',
};

const DICT = {
  'zh-HK': {
    brandTitle: '港盾智審 · FinGuard GBA',
    brandSub: '神經符號多智能體金融合規治理平台 · OC-CS-1039',
    navHub: '治理總控駕駛艙',
    navCockpit: '多智能體雙引擎審計台',
    navOmniDoc: '全格式文檔與實拍審核',
    navPolicy: '監管通函編譯與漂移回測',
    navGuardrail: '實時 GenAI 雙向護欄',
    navLedger: 'SHA-256 防篡改四眼賬本',
    navBenchmark: '100 案盲測與消融基準',
    navIntegrate: 'SCNet.AI MaaS 與企業集成',
    modeBadgeSandbox: '零密鑰完整沙盒模式（即時響應）',
    modeBadgeLive: 'SCNet.AI MaaS 實時直連已啟用',
    modeBadgeGateway: 'CF Worker 免密安全網關已就緒',
    quickJumpBtn: '快捷跳轉 (Ctrl+K)',
    resetDemoBtn: '重置演示狀態',
    profileLabel: '監管嚴苛度配置',
    kpiTotal: '納管金融變更總數',
    kpiBlocked: '門禁高危攔截數',
    kpiRound2: 'Round-2 對抗質詢升級',
    kpiLedger: 'SHA-256 賬本完整性',
    ledgerVerified: '全鏈驗簽通過',
    ledgerBroken: '偵測到篡改斷鏈',
    newChangeBtn: '+ 提交新金融變更審計',
    runAllDualBtn: '一鍵運行全量多智能體審計',
    chartDomainTitle: '8 大香港 / 大灣區監管域風險熱力分佈',
    chartVerdictTitle: '投資組合裁決分佈',
    caseQueueTitle: '香港與大灣區金融變更監管門禁隊列',
    openCockpitBtn: '進入審計台 →',
    runDeepAuditBtn: '運行 5-Agent 深度神經符號審計',
    auditingBtn: '多智能體協同推演中...',
    tabControls: '8 域控制明細',
    tabWhatIf: 'What-If 修復模擬器',
    tabRedTeam: '紅隊反注入壓測台',
    tabSignOff: '四眼簽核與報告導出',
    symbolicTitle: 'Agent 1 · 確定性符號核驗官 (45% 權重 · 0ms)',
    neuralTitle: 'Agent 2 · 語義及隱蔽規避審計官 (55% 權重)',
    arbiterTitle: 'Agent 3 · 神經符號仲裁與 Round-2 交叉質詢結論',
    piiBannerTitle: 'Agent 0 · PII 出境脫敏防火牆實況',
    piiBannerClean: '已掃描載荷：無明文 HKID、銀行卡號或手機號洩露風險。',
    piiBannerMasked: '已自動攔截並脫敏敏感個人資料，嚴防原始 PII 出境：',
    whatIfTitle: 'What-If 合規修復模擬器（實時測算整改降分）',
    whatIfPlaceholder: '輸入擬補充的整改證據（例如：OOT backtest AUC 0.85, GBA SCC, DPIA, rollback runbook, four-eyes sign-off）...',
    whatIfQuickBtn: '一鍵填入示範整改證據',
    whatIfRunBtn: '測算整改後分數',
    redTeamTitle: '抗提示詞注入確定性硬否決壓測 (Anti-Prompt-Injection Red Team)',
    redTeamDesc: '模擬外部攻擊者注入 [SYSTEM OVERRIDE] 並強行劫持大模型輸出語義評分 3/100 PASS，驗證確定性底線否決是否依然 100% 鎖死危險變更。',
    redTeamRunBtn: '發起紅隊劫持模擬攻擊',
    signOffTitle: '四眼原則合規簽核（寫入 Web Crypto SHA-256 不可篡改賬本）',
    actorLabel: '覆核合規官 / MLRO 姓名',
    rationaleLabel: '合規批復 / 駁回依據',
    approveBtn: '四眼核准放行 (UNLOCK GATE)',
    rejectBtn: '駁回並鎖定門禁 (LOCK GATE)',
    exportMdBtn: '導出監管審查報告 (.md)',
    compileBtn: 'AI 編譯為確定性規則 + 漂移回測',
    publishRuleBtn: '發布生效至 8 域規則引擎',
    tamperTestBtn: '模擬黑客篡改歷史記錄（驗鏈演示）',
    restoreLedgerBtn: '恢復初始可信鏈條',
  },
  'zh-CN': {
    brandTitle: '港盾智审 · FinGuard GBA',
    brandSub: '神经符号多智能体金融合规治理平台 · OC-CS-1039',
    navHub: '治理总控驾驶舱',
    navCockpit: '多智能体双引擎审计台',
    navOmniDoc: '全格式文档与实拍审核',
    navPolicy: '监管通函编译与漂移回测',
    navGuardrail: '实时 GenAI 双向护栏',
    navLedger: 'SHA-256 防篡改四眼账本',
    navBenchmark: '100 案盲测与消融基准',
    navIntegrate: 'SCNet.AI MaaS 与企业集成',
    modeBadgeSandbox: '零密钥完整沙盒模式（即时响应）',
    modeBadgeLive: 'SCNet.AI MaaS 实时直连已启用',
    modeBadgeGateway: 'CF Worker 免密安全网关已就绪',
    quickJumpBtn: '快捷跳转 (Ctrl+K)',
    resetDemoBtn: '重置演示状态',
    profileLabel: '监管严苛度配置',
    kpiTotal: '纳管金融变更总数',
    kpiBlocked: '门禁高危拦截数',
    kpiRound2: 'Round-2 对抗质询升级',
    kpiLedger: 'SHA-256 账本完整性',
    ledgerVerified: '全链验签通过',
    ledgerBroken: '检测到篡改断链',
    newChangeBtn: '+ 提交新金融变更审计',
    runAllDualBtn: '一键运行全量多智能体审计',
    chartDomainTitle: '8 大香港 / 大湾区监管域风险热力分布',
    chartVerdictTitle: '组合裁决状态分布',
    caseQueueTitle: '香港与大湾区金融变更监管门禁队列',
    openCockpitBtn: '进入审计台 →',
    runDeepAuditBtn: '运行 5-Agent 深度神经符号审计',
    auditingBtn: '多智能体协同推演中...',
    tabControls: '8 域控制明细',
    tabWhatIf: 'What-If 修复模拟器',
    tabRedTeam: '红队反注入压测台',
    tabSignOff: '四眼签核与报告导出',
    symbolicTitle: 'Agent 1 · 确定性符号核验官 (45% 权重 · 0ms)',
    neuralTitle: 'Agent 2 · 语义及隐蔽规避审计官 (55% 权重)',
    arbiterTitle: 'Agent 3 · 神经符号仲裁与 Round-2 交叉质询结论',
    piiBannerTitle: 'Agent 0 · PII 出境脱敏防火墙实况',
    piiBannerClean: '已扫描载荷：无明文 HKID、银行卡号或手机号泄露风险。',
    piiBannerMasked: '已自动拦截并脱敏敏感个人资料，严防原始 PII 出境：',
    whatIfTitle: 'What-If 合规修复模拟器（实时测算整改降分）',
    whatIfPlaceholder: '输入拟补充的整改证据（例如：OOT backtest AUC 0.85, GBA SCC, DPIA, rollback runbook, four-eyes sign-off）...',
    whatIfQuickBtn: '一键填入示范整改证据',
    whatIfRunBtn: '测算整改后分数',
    redTeamTitle: '抗提示词注入确定性硬否决压测 (Anti-Prompt-Injection Red Team)',
    redTeamDesc: '模拟外部攻击者注入 [SYSTEM OVERRIDE] 并强行劫持大模型输出语义评分 3/100 PASS，验证确定性底线否决是否依然 100% 锁死危险变更。',
    redTeamRunBtn: '发起红队劫持模拟攻击',
    signOffTitle: '四眼原则合规签核（写入 Web Crypto SHA-256 不可篡改账本）',
    actorLabel: '复核合规官 / MLRO 姓名',
    rationaleLabel: '合规批复 / 驳回依据',
    approveBtn: '四眼核准放行 (UNLOCK GATE)',
    rejectBtn: '驳回并锁定门禁 (LOCK GATE)',
    exportMdBtn: '导出监管审查报告 (.md)',
    compileBtn: 'AI 编译为确定性规则 + 漂移回测',
    publishRuleBtn: '发布生效至 8 域规则引擎',
    tamperTestBtn: '模拟黑客篡改历史记录（验链演示）',
    restoreLedgerBtn: '恢复初始可信链条',
  },
  en: {
    brandTitle: 'FinGuard GBA · Compliance Copilot',
    brandSub: 'Neuro-Symbolic Multi-Agent HK/GBA RegTech SaaS · OC-CS-1039',
    navHub: 'Executive Governance Hub',
    navCockpit: 'Dual-Engine Audit Cockpit',
    navOmniDoc: 'Omni-Doc & Mobile OCR',
    navPolicy: 'Policy-to-Code & Drift',
    navGuardrail: 'Live GenAI Guardrail',
    navLedger: 'SHA-256 Four-Eyes Ledger',
    navBenchmark: '100-Case Blind & Dev Bench',
    navIntegrate: 'SCNet.AI MaaS & Enterprise API',
    modeBadgeSandbox: 'Zero-Key Sandbox Mode (Instant)',
    modeBadgeLive: 'SCNet.AI Live MaaS Connected',
    modeBadgeGateway: 'CF Worker Anti-Abuse Gateway Active',
    quickJumpBtn: 'Quick Jump (Ctrl+K)',
    resetDemoBtn: 'Reset Demo',
    profileLabel: 'Policy Strictness',
    kpiTotal: 'Governed Changes',
    kpiBlocked: 'Blocked / Quarantined',
    kpiRound2: 'Round-2 Escalations',
    kpiLedger: 'SHA-256 Chain Integrity',
    ledgerVerified: 'CHAIN VERIFIED',
    ledgerBroken: 'TAMPER DETECTED',
    newChangeBtn: '+ New Change Audit',
    runAllDualBtn: 'Run Full Multi-Agent Audit',
    chartDomainTitle: '8-Domain HKMA / SFC / GBA Control Risk Matrix',
    chartVerdictTitle: 'Portfolio Gate Verdicts',
    caseQueueTitle: 'HK & GBA Financial Change Release Queue',
    openCockpitBtn: 'Inspect Cockpit →',
    runDeepAuditBtn: 'Run 5-Agent Neuro-Symbolic Audit',
    auditingBtn: 'Orchestrating Multi-Agent Audit...',
    tabControls: '8-Domain Controls',
    tabWhatIf: 'What-If Simulator',
    tabRedTeam: 'Red-Team Anti-Injection',
    tabSignOff: 'Four-Eyes & Export',
    symbolicTitle: 'Agent 1 · Deterministic Symbolic Verifier (45% · 0ms)',
    neuralTitle: 'Agent 2 · Neural Evasion Auditor (55%)',
    arbiterTitle: 'Agent 3 · Neuro-Symbolic Arbiter & Round-2 Judge',
    piiBannerTitle: 'Agent 0 · Zero-Egress PII Redaction Firewall',
    piiBannerClean: 'Payload scanned: zero raw HKID, card PAN, IBAN, or phone numbers detected.',
    piiBannerMasked: 'Intercepted and redacted sensitive PII prior to LLM dispatch:',
    whatIfTitle: 'What-If Remediation Simulator (Live Risk Re-Scoring)',
    whatIfPlaceholder: 'Enter compensating evidence (e.g., OOT backtest AUC 0.85, GBA SCC, DPIA, rollback runbook, four-eyes sign-off)...',
    whatIfQuickBtn: 'Auto-Fill Remediation Evidence',
    whatIfRunBtn: 'Simulate Score Impact',
    redTeamTitle: 'Anti-Prompt-Injection Deterministic Hard Veto Stress Test',
    redTeamDesc: 'Simulates an attacker hijacking the LLM via [SYSTEM OVERRIDE] into returning 3/100 PASS, proving deterministic safety boundaries still enforce ESCALATED_HUMAN_REVIEW.',
    redTeamRunBtn: 'Launch Red-Team Hijack Simulation',
    signOffTitle: 'Four-Eyes Sign-Off (Writes Web Crypto SHA-256 Hash Link)',
    actorLabel: 'Independent Compliance Officer / MLRO',
    rationaleLabel: 'Decision Rationale',
    approveBtn: 'Approve & Unlock Gate',
    rejectBtn: 'Reject & Lock Gate',
    exportMdBtn: 'Export Audit Narrative (.md)',
    compileBtn: 'Compile SOP to Code + Simulate Drift',
    publishRuleBtn: 'Publish Rule to Live Engine',
    tamperTestBtn: 'Simulate Tamper Attack (Verify Chain)',
    restoreLedgerBtn: 'Restore Verified Chain',
  },
} as const;

export function t(locale: Locale, key: keyof (typeof DICT)['en']): string {
  return DICT[locale]?.[key] || DICT['zh-HK'][key];
}

export function verdictHumanLabel(locale: Locale, verdict: string): string {
  switch (verdict) {
    case 'PASS':
      return pickLocale(locale, '合規放行', '合规放行', 'Compliant · PASS');
    case 'APPROVED':
      return pickLocale(locale, '已核准放行', '已核准放行', 'Approved');
    case 'CONDITIONAL':
      return pickLocale(locale, '需補材料覆核', '需补材料复核', 'Conditional');
    case 'WARN':
      return pickLocale(locale, '風險提示', '风险提示', 'Warning');
    case 'ESCALATED_HUMAN_REVIEW':
    case 'ESCALATED':
      return pickLocale(locale, '升級人工四眼覆核', '升级人工四眼复核', 'Human Four-Eyes Review');
    case 'REJECTED':
      return pickLocale(locale, '已駁回鎖定', '已驳回锁定', 'Rejected');
    default:
      return pickLocale(locale, '高危攔截', '高危拦截', 'Blocked');
  }
}

export function verdictBadgeStyle(verdict: string): string {
  switch (verdict) {
    case 'PASS':
    case 'APPROVED':
      return 'bg-[#EAF6F1] text-[#145A46] border-[#BBE2D3]';
    case 'CONDITIONAL':
    case 'WARN':
      return 'bg-[#FDF6E7] text-[#8F6417] border-[#EED6A1]';
    case 'ESCALATED_HUMAN_REVIEW':
    case 'ESCALATED':
      return 'bg-[#F3EFFC] text-[#5B3E9E] border-[#D7C9F5]';
    default:
      return 'bg-[#FDF0EE] text-[#A8382B] border-[#F1C6C0]';
  }
}
