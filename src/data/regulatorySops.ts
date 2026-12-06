import type { RegulatorySopDoc } from '../types.ts';

export const REGULATORY_SOPS: RegulatorySopDoc[] = [
  {
    id: 'sop-hkma-amlo',
    code: 'HKMA-AMLO-2026',
    title: '香港金管局《打擊洗錢及恐怖分子資金籌集指引》跨境電匯實時篩查規定',
    titleEn: 'HKMA AMLO & FATF Rec.16 Real-Time Cross-Border Wire Screening Mandate',
    authority: 'HKMA / FATF',
    spaceKey: 'HKMA-AML',
    effectiveDate: '2026-06-01',
    excerpt:
      '所有跨境電匯及大額支付交易必須於清算放行前完成實時 OFAC/UN 制裁名單篩查，嚴禁將篩查推遲至 T+1 夜間批處理。',
    fullText:
      'All authorized institutions operating cross-border wire corridors or Wealth Management Connect rails must enforce synchronous pre-settlement sanctions screening against UN/OFAC watchlists prior to funds release. Deferring sanctions screening to T+1 overnight batch processing is strictly prohibited regardless of transaction latency SLAs. Exceptions require written MLRO sign-off and automated STR velocity caps.',
  },
  {
    id: 'sop-gba-scc',
    code: 'GBA-SCC-2026',
    title: '《粵港澳大灣區（內地、香港）個人信息跨境流動標準合同》實施細則',
    titleEn: 'GBA Cross-Border Personal Information Standard Contract (SCC) & PDPO/PIPL Guideline',
    authority: 'HK PCPD / CAC',
    spaceKey: 'GBA-DATA',
    effectiveDate: '2026-03-15',
    excerpt:
      '香港機構向大灣區內地節點傳輸客戶 KYC 或畫像數據，須完成標準合同備案、DPIA 評估並經 PII 出境脫敏防火牆處理。',
    fullText:
      'Any Hong Kong licensed financial institution transferring customer KYC, HKID, bank card PANs, or customer profiling data to Mainland GBA cities (including Shenzhen/Guangzhou) must execute and file the GBA Cross-Border Standard Contract (SCC), complete a Data Protection Impact Assessment (DPIA), obtain explicit customer consent, and strip plaintext PII before outbound AI processing.',
  },
  {
    id: 'sop-hkma-genai',
    code: 'HKMA-GENAI-2026',
    title: '香港金管局及證監會《生成式人工智能（GenAI）在持牌金融機構的應用與消費保障通函》',
    titleEn: 'HKMA & SFC Circular on GenAI Governance, Suitability & Hallucination Guardrails',
    authority: 'HKMA / SFC',
    spaceKey: 'SFC-AI',
    effectiveDate: '2026-09-01',
    excerpt:
      '面向零售及跨境理財通客戶的 GenAI 助手必須嵌入投資者適當性評估、檢索增強幻覺攔截護欄及強制持牌顧問人工兜底機制。',
    fullText:
      'Licensed banks and SFC-regulated intermediaries deploying GenAI/LLM wealth advisory or customer-facing chatbots must enforce investor suitability checks, deterministic hallucination guardrails with grounded citations, clear AI risk disclosures, and human-in-the-loop (HITL) sign-off for all investment recommendations and cross-boundary Wealth Management Connect allocations.',
  },
  {
    id: 'sop-hkma-or2',
    code: 'HKMA-OR2-2026',
    title: '香港金管局監管政策手冊 SPM OR-2《業務操作韌性與關鍵系統變更管治》',
    titleEn: 'HKMA SPM OR-2 Operational Resilience & Critical System Change Control',
    authority: 'HKMA',
    spaceKey: 'HKMA-OR2',
    effectiveDate: '2025-11-01',
    excerpt:
      '核心支付（FPS 轉數快）、清算系統變更須具備金絲雀灰度發布、一鍵熔斷回滾手冊及四眼獨立復核記錄。',
    fullText:
      'Critical banking systems including FPS clearing, core ledgers, and payment switches must attach a verified rollback runbook, automated circuit breaker / kill switch, canary release schedule, and independent Four-Eyes peer/Compliance sign-off before production transition.',
  },
  {
    id: 'sop-sr11-7',
    code: 'SR11-7-MRM',
    title: '金融風險模型風險管理（Fed SR 11-7 & HKMA 模型管治基準）',
    titleEn: 'Model Risk Management Standard for Credit & Fraud AI Scoring Models',
    authority: 'HKMA / BCBS / Fed',
    spaceKey: 'MRM-06',
    effectiveDate: '2026-01-10',
    excerpt:
      '信貸評分卡、反欺詐模型及風控規則權重更新前必須提交樣本外（OOT）回測 AUC/KS 報告與影子運行漂移指標。',
    fullText:
      'Every modification to credit scoring models, underwriting limits, or fraud detection algorithms must include out-of-time (OOT) backtesting metrics (AUC, KS, PSI), champion-challenger shadow-run validation, and automated model drift alert thresholds.',
  },
];
