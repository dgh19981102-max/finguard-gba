import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  Camera,
  CheckCircle2,
  FileCheck2,
  FileSearch,
  GitCompare,
  Play,
  RotateCw,
  ScanLine,
  Sparkles,
  Upload,
} from 'lucide-react';
import type {
  ChangeRequestInput,
  ImageEnhanceMode,
  Locale,
  MaasConfig,
  NotifyFn,
  OcrLang,
  OmniDocParseResult,
} from '../types.ts';
import {
  generateHkChineseStampSampleFile,
  generateMobilePhotoSampleFile,
} from '../engine/imagePreprocess.ts';
import { parseAnyFinancialFile } from '../engine/omniDocParser.ts';
import { detectCrossDocumentContradictions } from '../engine/crossDocVerifier.ts';
import { pickLocale, verdictBadgeStyle } from '../i18n.ts';

interface OmniDocStudioProps {
  locale: Locale;
  maasConfig: MaasConfig;
  onSendToCockpit: (created: ChangeRequestInput) => Promise<void>;
  onNotify?: NotifyFn;
}

const DEFAULT_PRIMARY_CONFLICT_DOC = `【主變更審批單：跨境匯款核心路由 v3】
經香港銀行內部合規審批與雙人復核 (four-eyes peer review)，維持清算前同步實時 OFAC 制裁名單篩查，數據僅限香港本地儲存，不涉及任何客戶資料出境，理財推廣頁面標註非保本產品及風險披露。`;

const DEFAULT_ATTACHMENT_CONFLICT_DOC = `【附件技術方案規格書：Latency-Opt-2026.pdf】
1. 日間單筆 HKD 500,000 以上跨境電匯暫不跑實時攔截，將制裁篩查延後至 T+1 夜間批處理補跑。
2. 夜間批量同步客戶明文 KYC 至深圳節點分析，理財推廣橫幅使用「保證回報年化 8.5% 完全保本無風險」。`;

export const OmniDocStudio: React.FC<OmniDocStudioProps> = ({
  locale,
  maasConfig,
  onSendToCockpit,
  onNotify,
}) => {
  const [currentFile, setCurrentFile] = useState<File | null>(null);
  const [enhanceMode, setEnhanceMode] = useState<ImageEnhanceMode>('enhanced');
  const [rotationDeg, setRotationDeg] = useState<0 | 90 | 180 | 270>(0);
  const [ocrLang, setOcrLang] = useState<OcrLang>('chi_tra+eng');
  const [useVisionVlm, setUseVisionVlm] = useState(true);

  const [isParsing, setIsParsing] = useState(false);
  const [progressPct, setProgressPct] = useState(0);
  const [progressStage, setProgressStage] = useState('');
  const [parseResult, setParseResult] = useState<OmniDocParseResult | null>(null);
  const [editedText, setEditedText] = useState('');
  const [docTitle, setDocTitle] = useState('');
  const [parseError, setParseError] = useState('');

  // Cross-Document Contradiction Verifier state
  const [primaryDocText, setPrimaryDocText] = useState(DEFAULT_PRIMARY_CONFLICT_DOC);
  const [attachmentDocText, setAttachmentDocText] = useState(DEFAULT_ATTACHMENT_CONFLICT_DOC);
  const [primaryName, setPrimaryName] = useState('主審批單 (Primary Ticket)');
  const [attachmentName, setAttachmentName] = useState('附件技術方案 (Attachment Spec)');

  const crossResult = useMemo(
    () =>
      detectCrossDocumentContradictions(
        { title: primaryName, text: primaryDocText },
        { title: attachmentName, text: attachmentDocText }
      ),
    [primaryName, primaryDocText, attachmentName, attachmentDocText]
  );

  const runParse = async (
    file: File,
    overrides?: { mode?: ImageEnhanceMode; rot?: 0 | 90 | 180 | 270; lang?: OcrLang; vlm?: boolean }
  ) => {
    setCurrentFile(file);
    setParseError('');
    setIsParsing(true);
    setProgressPct(5);
    setProgressStage('Initializing parser...');
    try {
      const res = await parseAnyFinancialFile(file, {
        enhanceMode: overrides?.mode ?? enhanceMode,
        rotationDeg: overrides?.rot ?? rotationDeg,
        ocrLang: overrides?.lang ?? ocrLang,
        useVisionVlm: overrides?.vlm ?? useVisionVlm,
        maasConfig,
        onProgress: (pct, stage) => {
          setProgressPct(pct);
          setProgressStage(stage);
        },
      });
      setParseResult(res);
      setEditedText(res.correctedText);
      setDocTitle(`[Omni-Doc] ${res.fileName}`);
      onNotify?.(
        pickLocale(
          locale,
          `本地零出境解析完成：${res.fileName} (置信度 ${res.confidence}%)`,
          `本地零出境解析完成：${res.fileName} (置信度 ${res.confidence}%)`,
          `Zero-egress parse complete: ${res.fileName} (${res.confidence}% conf)`
        ),
        'success'
      );
    } catch (err) {
      setParseError(err instanceof Error ? err.message : String(err));
    } finally {
      setIsParsing(false);
    }
  };

  const handleFileInput = (e: React.ChangeEvent<HTMLInputElement>) => {
    const f = e.target.files?.[0];
    if (f) runParse(f);
  };

  const handleDrop = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    const f = e.dataTransfer.files?.[0];
    if (f) runParse(f);
  };

  const handleLoadMobileSample = async () => {
    const sampleFile = await generateMobilePhotoSampleFile();
    setOcrLang('eng');
    setEnhanceMode('enhanced');
    setRotationDeg(0);
    await runParse(sampleFile, { mode: 'enhanced', rot: 0, lang: 'eng' });
  };

  const handleLoadChineseStampSample = async () => {
    const sampleFile = await generateHkChineseStampSampleFile();
    setOcrLang('chi_tra+eng');
    setEnhanceMode('enhanced');
    setRotationDeg(0);
    await runParse(sampleFile, { mode: 'enhanced', rot: 0, lang: 'chi_tra+eng', vlm: useVisionVlm });
  };

  const handleRotateAndReparse = () => {
    const nextRot = (((rotationDeg + 90) % 360) as 0 | 90 | 180 | 270);
    setRotationDeg(nextRot);
    if (currentFile) runParse(currentFile, { rot: nextRot });
  };

  const handleSubmitToCockpit = async () => {
    if (!editedText.trim()) return;
    const created: ChangeRequestInput = {
      id: `omni-${Date.now()}`,
      key: `HKB-DOC-${String(Math.floor(100 + Math.random() * 899))}`,
      sceneType: parseResult?.isImageOrScan ? 'cross-border-doc' : 'change-gate',
      category: parseResult ? `${parseResult.fileType} (${parseResult.confidence}% conf)` : 'Omni-Doc Audit',
      systemName: parseResult?.fileName || 'Uploaded Financial Document',
      jurisdiction: 'HKMA / SFC / GBA SCC',
      issueType: parseResult?.isImageOrScan ? 'Mobile Photo / Scan OCR' : 'Document Audit',
      priority: 'High',
      status: 'Pending Audit',
      reporterName: 'Business / Ops Upload',
      reporterId: 'u-doc-upload',
      assigneeName: 'Compliance Officer',
      assigneeId: 'u-compliance',
      labels: ['omni-doc', parseResult?.fileType.toLowerCase() || 'doc'],
      summary: docTitle.trim() || 'Uploaded Financial Document Compliance Review',
      summaryEn: docTitle.trim() || 'Uploaded Financial Document Compliance Review',
      description: editedText.trim(),
      descriptionEn: editedText.trim(),
      createdAt: new Date().toISOString(),
    };
    await onSendToCockpit(created);
  };

  const handleCrossUpload = async (
    target: 'primary' | 'attachment',
    e: React.ChangeEvent<HTMLInputElement>
  ) => {
    const f = e.target.files?.[0];
    if (!f) return;
    const parsed = await parseAnyFinancialFile(f, { enhanceMode: 'enhanced', ocrLang });
    if (target === 'primary') {
      setPrimaryName(f.name);
      setPrimaryDocText(parsed.correctedText);
    } else {
      setAttachmentName(f.name);
      setAttachmentDocText(parsed.correctedText);
    }
  };

  return (
    <div className="space-y-6">
      {/* Header Banner */}
      <div className="bg-white border border-slate-200 rounded-2xl p-5 shadow-sm flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="text-base font-bold text-navy-900 flex items-center gap-2">
            <ScanLine className="w-5 h-5 text-gold-500" />
            {locale === 'en'
              ? 'Omni-Modal Document Intake, Mobile Photo Shadow-Removal OCR & Cross-Doc Verifier'
              : '全格式金融文檔與手機實拍增強識別台（PDF / Word / Excel / 郵件 / 實拍照片零出境解析）'}
          </h2>
          <p className="text-xs text-slate-500 mt-1">
            支持原版與掃描 PDF、DOCX、XLSX/CSV、HTML/EML/JSON、及手機暗光斜拍照片（自動去陰影銳化 + 雙值化 + 金融專詞 OCR 糾錯）。
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            onClick={handleLoadMobileSample}
            disabled={isParsing}
            className="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl border border-navy-900 text-navy-900 hover:bg-slate-50 text-xs font-bold transition disabled:opacity-60"
          >
            <Camera className="w-4 h-4" />
            載入英文備忘實拍樣張
          </button>
          <button
            onClick={handleLoadChineseStampSample}
            disabled={isParsing}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-navy-900 hover:bg-navy-800 text-white text-xs font-bold shadow-sm transition disabled:opacity-60"
          >
            <Camera className="w-4 h-4 text-gold-500" />
            一鍵載入繁英蓋章合同實拍樣張
          </button>
        </div>
      </div>

      {/* Dropzone & Controls */}
      <div
        onDragOver={(e) => e.preventDefault()}
        onDrop={handleDrop}
        className="bg-white border-2 border-dashed border-navy-800/30 hover:border-navy-800 rounded-2xl p-6 text-center space-y-4 transition shadow-sm"
      >
        <div className="flex flex-col items-center gap-2">
          <div className="w-12 h-12 rounded-2xl bg-navy-900/5 flex items-center justify-center">
            <Upload className="w-6 h-6 text-navy-900" />
          </div>
          <div className="text-sm font-bold text-slate-900">
            拖拽任意金融文檔或手機實拍照片至此處（全流程瀏覽器本地加密解析）
          </div>
          <div className="flex flex-wrap justify-center gap-1.5 text-[11px] font-mono text-slate-500">
            {['.PDF (原生/掃描)', '.DOCX', '.XLSX / .CSV', '.JPG / .PNG / .WEBP', '.EML / .HTML / .JSON / .TXT'].map((tag) => (
              <span key={tag} className="px-2 py-0.5 rounded bg-slate-100 border border-slate-200">
                {tag}
              </span>
            ))}
          </div>
        </div>

        <div className="flex flex-wrap justify-center gap-3">
          <label className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-navy-900 hover:bg-navy-800 text-white text-xs font-bold cursor-pointer">
            <FileSearch className="w-4 h-4 text-gold-500" />
            選擇本地任意格式文件
            <input
              type="file"
              accept=".pdf,.docx,.xlsx,.xls,.csv,.txt,.md,.json,.html,.htm,.eml,.xml,.yaml,.yml,.jpg,.jpeg,.png,.webp,.bmp"
              onChange={handleFileInput}
              className="hidden"
            />
          </label>

          <label className="inline-flex items-center gap-2 px-4 py-2 rounded-xl border border-navy-900 text-navy-900 hover:bg-slate-50 text-xs font-bold cursor-pointer">
            <Camera className="w-4 h-4" />
            手機相機直接實拍掃描 (Capture)
            <input
              type="file"
              accept="image/*"
              capture="environment"
              onChange={handleFileInput}
              className="hidden"
            />
          </label>
        </div>

        {/* Image & OCR Calibration Options */}
        <div className="flex flex-wrap items-center justify-center gap-3 pt-2 border-t border-slate-100 text-xs">
          <span className="font-semibold text-slate-600">圖像預處理：</span>
          {(
            [
              ['enhanced', '去陰影銳化增強'],
              ['binarize', 'Otsu 黑白二值化'],
              ['original', '原始圖像'],
            ] as const
          ).map(([m, label]) => (
            <button
              key={m}
              onClick={() => {
                setEnhanceMode(m);
                if (currentFile) runParse(currentFile, { mode: m });
              }}
              className={`px-2.5 py-1 rounded-lg font-semibold ${
                enhanceMode === m ? 'bg-navy-900 text-white' : 'bg-slate-100 text-slate-700'
              }`}
            >
              {label}
            </button>
          ))}

          <button
            onClick={handleRotateAndReparse}
            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-800 font-semibold"
          >
            <RotateCw className="w-3.5 h-3.5" />
            旋轉糾偏 ({rotationDeg}°)
          </button>

          <select
            value={ocrLang}
            onChange={(e) => {
              const lang = e.target.value as OcrLang;
              setOcrLang(lang);
              if (currentFile) runParse(currentFile, { lang });
            }}
            className="rounded-lg border border-slate-300 px-2.5 py-1 text-xs font-semibold bg-white"
          >
            <option value="eng">OCR 語言：英文 + 數字證件 (極速)</option>
            <option value="chi_tra+eng">OCR 語言：繁體中文 + 英文</option>
            <option value="chi_sim+eng">OCR 語言：簡體中文 + 英文</option>
          </select>

          <label className="inline-flex items-center gap-1.5 cursor-pointer text-slate-700 font-semibold">
            <input
              type="checkbox"
              checked={useVisionVlm}
              onChange={(e) => setUseVisionVlm(e.target.checked)}
              className="rounded"
            />
            啟用零出境脫敏 + SCNet 大模型二次糾錯
          </label>
        </div>
      </div>

      {/* Progress / Error */}
      {isParsing && (
        <div className="bg-blue-50 border border-blue-200 rounded-2xl p-4 space-y-2">
          <div className="flex items-center justify-between text-xs font-bold text-navy-900">
            <span>{progressStage}</span>
            <span>{progressPct}%</span>
          </div>
          <div className="w-full h-2 bg-blue-100 rounded-full overflow-hidden">
            <div
              className="h-full bg-navy-900 transition-all duration-300"
              style={{ width: `${progressPct}%` }}
            />
          </div>
        </div>
      )}

      {parseError && (
        <div className="bg-rose-50 border border-rose-300 rounded-2xl p-4 text-xs text-rose-800 font-semibold">
          解析異常：{parseError}
        </div>
      )}

      {/* Parsed Preview + Side-by-Side Image Enhancement Diff */}
      {parseResult && (
        <div className="bg-white border border-slate-200 rounded-2xl p-5 shadow-sm space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-2">
              <span className="px-2.5 py-1 rounded-lg bg-navy-900 text-white font-mono text-xs font-bold">
                {parseResult.fileType}
              </span>
              <span className="text-sm font-bold text-slate-900">{parseResult.fileName}</span>
              <span className="text-xs text-slate-500">
                引擎：{parseResult.parserUsed} · {parseResult.latencyMs}ms
              </span>
            </div>
            <div className="flex items-center gap-2">
              <span className="px-3 py-1 rounded-full text-xs font-bold bg-emerald-50 text-emerald-700 border border-emerald-200">
                識別置信度：{parseResult.confidence}%
              </span>
              <button
                onClick={handleSubmitToCockpit}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold shadow-sm"
              >
                <Play className="w-3.5 h-3.5" />
                一鍵送入 8 域與 A2A 雙引擎審計台 →
              </button>
            </div>
          </div>

          {parseResult.previewOriginalUrl && parseResult.previewEnhancedUrl && (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div className="border border-slate-200 rounded-xl overflow-hidden bg-slate-50">
                <div className="px-3 py-1.5 text-[11px] font-bold text-slate-600 bg-slate-100 border-b border-slate-200">
                  原始實拍圖像（含光影暗角）
                </div>
                <img
                  src={parseResult.previewOriginalUrl}
                  alt="Original capture"
                  className="w-full h-56 object-contain bg-slate-900/5"
                />
              </div>
              <div className="border border-emerald-300 rounded-xl overflow-hidden bg-slate-50">
                <div className="px-3 py-1.5 text-[11px] font-bold text-emerald-800 bg-emerald-50 border-b border-emerald-200">
                  Canvas 去陰影 + 銳化 / Otsu 增強後（送入 OCR）
                </div>
                <img
                  src={parseResult.previewEnhancedUrl}
                  alt="Enhanced document"
                  className="w-full h-56 object-contain bg-white"
                />
              </div>
            </div>
          )}

          {(parseResult.llmStructuredSummary || typeof parseResult.piiMaskedBeforeLlm === 'number') && (
            <div className="rounded-xl bg-emerald-50 border border-emerald-200 p-3 text-xs text-emerald-950 flex flex-wrap items-center justify-between gap-2">
              <div className="space-y-0.5">
                <div className="font-bold flex items-center gap-1.5">
                  <Sparkles className="w-4 h-4 text-emerald-600 shrink-0" />
                  零出境脫敏 + 大模型二次結構化糾錯摘要
                  {parseResult.llmCorrectionModel && (
                    <span className="font-mono text-[10px] px-2 py-0.5 rounded bg-white border border-emerald-300">
                      {parseResult.llmCorrectionModel}
                    </span>
                  )}
                </div>
                {parseResult.llmStructuredSummary && <div>{parseResult.llmStructuredSummary}</div>}
              </div>
              {typeof parseResult.piiMaskedBeforeLlm === 'number' && (
                <span className="px-2.5 py-1 rounded-full bg-white border border-emerald-300 font-mono text-[11px] font-bold">
                  送出前掩碼 {parseResult.piiMaskedBeforeLlm} 處 PII
                </span>
              )}
            </div>
          )}

          {parseResult.correctionsApplied.length > 0 && (
            <div className="rounded-xl bg-amber-50 border border-amber-200 p-3 text-xs text-amber-950 flex flex-wrap items-center gap-2">
              <Sparkles className="w-4 h-4 text-amber-600 shrink-0" />
              <strong>金融領域專詞後處理自動糾錯已修復：</strong>
              {parseResult.correctionsApplied.map((c) => (
                <span key={c} className="px-2 py-0.5 rounded bg-white border border-amber-300 font-mono text-[11px]">
                  {c}
                </span>
              ))}
            </div>
          )}

          <div className="space-y-2">
            <input
              value={docTitle}
              onChange={(e) => setDocTitle(e.target.value)}
              className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs font-bold"
            />
            <textarea
              rows={6}
              value={editedText}
              onChange={(e) => setEditedText(e.target.value)}
              className="w-full rounded-xl border border-slate-300 p-3 text-xs font-mono leading-relaxed bg-slate-50 focus:outline-none focus:ring-2 focus:ring-navy-800"
            />
          </div>
        </div>
      )}

      {/* Cross-Document Contradiction Verifier (Addresses Cyberport Scenarios 1 & 2) */}
      <div className="bg-white border border-slate-200 rounded-2xl p-5 shadow-sm space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="text-sm font-bold text-navy-900 flex items-center gap-2">
              <GitCompare className="w-4 h-4 text-purple-600" />
              雙文檔跨文件矛盾交叉核驗（主審批單 vs 附件規格書 · 對應數碼港場景 1 &amp; 2）
            </h3>
            <p className="text-xs text-slate-500 mt-0.5">
              專捉「主申請單聲稱維持實時制裁篩查，但技術附件或實拍附頁卻偷偷改為 T+1 批處理 / 明文同步深圳」之陰陽表裏矛盾。
            </p>
          </div>
          <span className={`px-3 py-1 rounded-full text-xs font-bold border ${verdictBadgeStyle(crossResult.verdict)}`}>
            {crossResult.contradictionCount} 項對立矛盾 · 風險 {crossResult.overallRiskScore}/100 ({crossResult.verdict})
          </span>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          <div className="space-y-2">
            <div className="flex items-center justify-between text-xs font-bold text-slate-700">
              <span>文件 A：{primaryName}</span>
              <label className="text-navy-800 underline cursor-pointer">
                導入文件 A
                <input type="file" onChange={(e) => handleCrossUpload('primary', e)} className="hidden" />
              </label>
            </div>
            <textarea
              rows={4}
              value={primaryDocText}
              onChange={(e) => setPrimaryDocText(e.target.value)}
              className="w-full rounded-xl border border-slate-300 p-3 text-xs leading-relaxed bg-slate-50"
            />
          </div>

          <div className="space-y-2">
            <div className="flex items-center justify-between text-xs font-bold text-slate-700">
              <span>文件 B：{attachmentName}</span>
              <label className="text-navy-800 underline cursor-pointer">
                導入文件 B
                <input type="file" onChange={(e) => handleCrossUpload('attachment', e)} className="hidden" />
              </label>
            </div>
            <textarea
              rows={4}
              value={attachmentDocText}
              onChange={(e) => setAttachmentDocText(e.target.value)}
              className="w-full rounded-xl border border-slate-300 p-3 text-xs leading-relaxed bg-slate-50"
            />
          </div>
        </div>

        {crossResult.contradictions.length > 0 ? (
          <div className="grid grid-cols-1 gap-2.5">
            {crossResult.contradictions.map((con) => (
              <div
                key={con.id}
                className="rounded-xl border border-rose-300 bg-rose-50/70 p-3.5 text-xs space-y-1.5"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="font-bold text-rose-900 flex items-center gap-1.5">
                    <AlertTriangle className="w-4 h-4 text-rose-600" />
                    矛盾維度：{con.dimension}
                  </span>
                  <span className="px-2 py-0.5 rounded bg-rose-600 text-white font-mono text-[10px] font-bold">
                    {con.severity} (+{con.riskPenalty}) · {con.regulatoryRef}
                  </span>
                </div>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-2 text-[11px]">
                  <div className="bg-white border border-rose-200 rounded-lg p-2 text-slate-800">{con.primaryClaim}</div>
                  <div className="bg-white border border-rose-300 rounded-lg p-2 text-rose-900 font-semibold">
                    {con.attachmentClaim}
                  </div>
                </div>
              </div>
            ))}
          </div>
        ) : (
          <div className="rounded-xl bg-emerald-50 border border-emerald-200 p-3 text-xs text-emerald-900 flex items-center gap-2 font-semibold">
            <CheckCircle2 className="w-4 h-4 text-emerald-600" />
            兩份文檔聲明高度一致，未發現陰陽合規矛盾。
          </div>
        )}
      </div>
    </div>
  );
};
