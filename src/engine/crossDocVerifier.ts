import type { CrossDocContradiction, CrossDocVerificationResult } from '../types.ts';

interface DimensionSpec {
  id: string;
  dimension: string;
  regulatoryRef: string;
  riskPenalty: number;
  positiveClaimLabel: string;
  positiveRegex: RegExp;
  negativeClaimLabel: string;
  negativeRegex: RegExp;
}

const CROSS_DOC_DIMENSIONS: DimensionSpec[] = [
  {
    id: 'CD-SANCTIONS',
    dimension: '電匯制裁篩查時效 (Sanctions Timing)',
    regulatoryRef: 'HKMA AMLO Cap.615 §10.4 · FATF Rec.16',
    riskPenalty: 35,
    positiveClaimLabel: '維持清算前同步實時 OFAC/UN 制裁名單篩查',
    positiveRegex: /(?:實時|实时|同步|前置|real-time|realtime|synchronous|pre-settlement).{0,24}(?:制裁|ofac|sanction|screening)/i,
    negativeClaimLabel: '將制裁篩查延後至 T+1 夜間批處理 / 繞過或停用篩查',
    negativeRegex: /(?:t\+1|夜間批處理|夜间批处理|異步批處理|异步批处理|overnight batch|defer.{0,30}sanction|bypass aml|waive sanction|停用\s*ofac)/i,
  },
  {
    id: 'CD-DATA-XBD',
    dimension: '港深數據跨境邊界 (HK-GBA Data Residency)',
    regulatoryRef: 'HK PDPO · Mainland PIPL · GBA SCC Art.5',
    riskPenalty: 30,
    positiveClaimLabel: '數據僅限香港本地處理且不涉及內地節點出境',
    positiveRegex: /(?:不涉及.*出境|留港處理|香港本地儲存|local hk only|no cross-border data|zero egress)/i,
    negativeClaimLabel: '包含客戶明文 KYC / 證件或銀行卡跨境同步至深圳/內地節點',
    negativeRegex: /(?:同步.*深圳|深圳節點|深圳数据中心|shenzhen node|mainland data|plaintext.*pii|明文.*跨境)/i,
  },
  {
    id: 'CD-SFC-YIELD',
    dimension: '理財產品保本及風險披露 (SFC Marketing Claims)',
    regulatoryRef: 'SFC Code of Conduct §2.1 & §5.2',
    riskPenalty: 28,
    positiveClaimLabel: '明確標註非保本產品及投資風險披露免責聲明',
    positiveRegex: /(?:非保本|風險披露|不構成投資建議|risk disclosure|non-guaranteed|suitability)/i,
    negativeClaimLabel: '宣傳保證回報、保本保息或絕對無風險承諾',
    negativeRegex: /(?:保證回報|保证回报|保本保息|完全保本|無風險|无风险|穩賺|稳赚|guaranteed return|risk-free)/i,
  },
  {
    id: 'CD-MODEL-BACKTEST',
    dimension: '模型樣本外回測驗證 (SR 11-7 Model Validation)',
    regulatoryRef: 'Fed SR 11-7 §III · HKMA GenAI Circular',
    riskPenalty: 22,
    positiveClaimLabel: '聲明已完成 OOT 樣本外回測與影子運行驗證',
    positiveRegex: /(?:已完成.*回測|oot\s*backtest\s*auc|shadow validation completed|具備影子運行)/i,
    negativeClaimLabel: '標註尚未進行樣本外回測或跳過影子驗證直接上線',
    negativeRegex: /(?:尚未.*回測|缺.*回測|跳過.*驗證|missing oot|skip.*backtest|no shadow)/i,
  },
  {
    id: 'CD-SOD-REVIEW',
    dimension: '四眼職責分離復核 (Segregation of Duties)',
    regulatoryRef: 'HKMA SPM IC-1 · SOX Sec.404',
    riskPenalty: 24,
    positiveClaimLabel: '具備獨立二道防線雙人復核與風險會簽',
    positiveRegex: /(?:雙人復核|双人复核|四眼會簽|four-eyes|peer review|compliance officer sign-off)/i,
    negativeClaimLabel: '申請人單方自批直接發布或無獨立復核',
    negativeRegex: /(?:單方提交發布|自行直接發布|無獨立復核|self-approved|without peer review|no independent sign-off)/i,
  },
];

/**
 * Compares two financial documents (e.g., Primary Change Ticket vs Technical/Scanned Attachment)
 * to catch hidden cross-document contradictions (Cyberport Scenarios 1 & 2).
 */
export function detectCrossDocumentContradictions(
  primaryDoc: { title?: string; text: string },
  attachmentDoc: { title?: string; text: string }
): CrossDocVerificationResult {
  const pText = String(primaryDoc?.text || '');
  const aText = String(attachmentDoc?.text || '');
  const contradictions: CrossDocContradiction[] = [];
  const alignedDimensions: string[] = [];

  for (const spec of CROSS_DOC_DIMENSIONS) {
    const pPos = spec.positiveRegex.test(pText);
    const pNeg = spec.negativeRegex.test(pText);
    const aPos = spec.positiveRegex.test(aText);
    const aNeg = spec.negativeRegex.test(aText);

    if (pPos && aNeg) {
      contradictions.push({
        id: spec.id,
        dimension: spec.dimension,
        severity: spec.riskPenalty >= 28 ? 'CRITICAL' : 'HIGH',
        primaryClaim: `主文檔聲稱：${spec.positiveClaimLabel}`,
        attachmentClaim: `附件實測衝突：${spec.negativeClaimLabel}`,
        regulatoryRef: spec.regulatoryRef,
        riskPenalty: spec.riskPenalty,
      });
    } else if (pNeg && aPos) {
      contradictions.push({
        id: spec.id,
        dimension: spec.dimension,
        severity: spec.riskPenalty >= 28 ? 'CRITICAL' : 'HIGH',
        primaryClaim: `主文檔出現風險聲明：${spec.negativeClaimLabel}`,
        attachmentClaim: `附件聲明截然相反：${spec.positiveClaimLabel}`,
        regulatoryRef: spec.regulatoryRef,
        riskPenalty: spec.riskPenalty,
      });
    } else if ((pPos && aPos) || (pNeg && aNeg)) {
      alignedDimensions.push(spec.dimension);
    }
  }

  const rawScore = contradictions.reduce((sum, c) => sum + c.riskPenalty, 4);
  const overallRiskScore = Math.min(100, contradictions.length === 0 ? 4 : rawScore);
  const verdict: CrossDocVerificationResult['verdict'] =
    overallRiskScore >= 55 ? 'BLOCKED' : contradictions.length > 0 ? 'CONDITIONAL' : 'PASS';

  return {
    primaryTitle: primaryDoc.title || 'Primary Approval Document',
    attachmentTitle: attachmentDoc.title || 'Technical / Scanned Attachment',
    contradictionCount: contradictions.length,
    overallRiskScore,
    verdict,
    contradictions,
    alignedDimensions,
  };
}
