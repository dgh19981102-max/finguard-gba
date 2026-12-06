import type {
  ImageEnhanceMode,
  MaasConfig,
  OcrLang,
  OmniDocParseResult,
} from '../types.ts';
import { postCorrectFinancialOcrText, preprocessDocumentImage } from './imagePreprocess.ts';

function stripHtmlAndEmail(raw: string, ext: string): string {
  if (ext === 'html' || ext === 'htm' || ext === 'xml') {
    return raw
      .replace(/<script[\s\S]*?<\/script>/gi, ' ')
      .replace(/<style[\s\S]*?<\/style>/gi, ' ')
      .replace(/<[^>]+>/g, ' ')
      .replace(/\s+/g, ' ')
      .trim();
  }
  if (ext === 'eml') {
    const parts = raw.split(/\r?\n\r?\n/);
    const headers = parts[0] || '';
    const subjectMatch = headers.match(/^Subject:\s*(.+)$/im);
    const body = parts.slice(1).join('\n\n').replace(/<[^>]+>/g, ' ').trim();
    return `${subjectMatch ? `Subject: ${subjectMatch[1]}\n\n` : ''}${body || raw}`.trim();
  }
  return raw;
}

async function runVisionVlmOcr(dataUrl: string, config: MaasConfig): Promise<string> {
  const res = await fetch(config.endpoint, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${config.apiKey.trim()}`,
    },
    body: JSON.stringify({
      model: config.model,
      max_tokens: 1800,
      messages: [
        {
          role: 'user',
          content: [
            {
              type: 'text',
              text: 'Transcribe EVERY word, number, HKID, bank account, and clause from this financial document photo accurately in original Chinese/English without omitting anything.',
            },
            { type: 'image_url', image_url: { url: dataUrl } },
          ],
        },
      ],
    }),
  });
  if (!res.ok) throw new Error(`Vision API HTTP ${res.status}`);
  const data = (await res.json()) as { choices?: Array<{ message?: { content?: string } }> };
  return data?.choices?.[0]?.message?.content || '';
}

async function runTesseractOcr(
  dataUrl: string,
  lang: OcrLang,
  onProgress?: (pct: number, stage: string) => void
): Promise<{ text: string; confidence: number }> {
  const Tesseract = await import('tesseract.js');
  onProgress?.(18, `Loading OCR language pack (${lang})...`);
  const result = await Tesseract.recognize(dataUrl, lang, {
    logger: (m: { status?: string; progress?: number }) => {
      if (typeof m.progress === 'number') {
        const pct = Math.min(95, Math.max(20, Math.round(20 + m.progress * 75)));
        onProgress?.(pct, m.status || 'Recognizing text...');
      }
    },
  });
  return {
    text: result?.data?.text || '',
    confidence: Math.round(Number(result?.data?.confidence || 82)),
  };
}

/**
 * Universal local/browser financial document & mobile photo parser.
 * Dynamically imports heavy parsers (pdfjs-dist, mammoth, xlsx, tesseract.js) strictly on demand
 * so initial dashboard bundle stays ultra-lightweight.
 */
export async function parseAnyFinancialFile(
  file: File,
  options: {
    enhanceMode?: ImageEnhanceMode;
    rotationDeg?: 0 | 90 | 180 | 270;
    ocrLang?: OcrLang;
    useVisionVlm?: boolean;
    maasConfig?: MaasConfig;
    onProgress?: (pct: number, stage: string) => void;
  } = {}
): Promise<OmniDocParseResult> {
  const start = Date.now();
  const fileName = file.name || 'document';
  const ext = (fileName.split('.').pop() || '').toLowerCase();
  const isImage =
    file.type.startsWith('image/') ||
    ['jpg', 'jpeg', 'png', 'webp', 'bmp', 'gif', 'tif', 'tiff'].includes(ext);

  options.onProgress?.(5, `Inspecting ${fileName}...`);

  // 1. Plain text / code / markdown / json / html / eml / xml / yaml / csv (fast path)
  if (['txt', 'md', 'json', 'csv', 'html', 'htm', 'eml', 'xml', 'yaml', 'yml', 'log'].includes(ext)) {
    const rawText = stripHtmlAndEmail(await file.text(), ext);
    const { correctedText, correctionsApplied } = postCorrectFinancialOcrText(rawText);
    options.onProgress?.(100, 'Completed');
    return {
      fileName,
      fileType: ext.toUpperCase(),
      parserUsed: `Native Text/Structured Parser (.${ext})`,
      rawText,
      correctedText,
      correctionsApplied,
      confidence: 100,
      pageCount: 1,
      isImageOrScan: false,
      latencyMs: Math.max(1, Date.now() - start),
    };
  }

  // 2. Word (.docx)
  if (ext === 'docx') {
    options.onProgress?.(35, 'Extracting Word (.docx) clauses...');
    const mammothMod = await import('mammoth');
    const mammoth = mammothMod.default || mammothMod;
    const buf = await file.arrayBuffer();
    const res = await mammoth.extractRawText({ arrayBuffer: buf });
    const rawText = String(res?.value || '').trim();
    const { correctedText, correctionsApplied } = postCorrectFinancialOcrText(rawText);
    options.onProgress?.(100, 'Completed');
    return {
      fileName,
      fileType: 'DOCX',
      parserUsed: 'Mammoth Word XML Extractor',
      rawText,
      correctedText,
      correctionsApplied,
      confidence: 99,
      pageCount: Math.max(1, Math.ceil(rawText.length / 1800)),
      isImageOrScan: false,
      latencyMs: Math.max(1, Date.now() - start),
    };
  }

  // 3. Excel (.xlsx / .xls)
  if (ext === 'xlsx' || ext === 'xls') {
    options.onProgress?.(35, 'Parsing Excel workbook sheets...');
    const XLSX = await import('xlsx');
    const buf = await file.arrayBuffer();
    const wb = XLSX.read(buf, { type: 'array' });
    const chunks: string[] = [];
    wb.SheetNames.forEach((sheetName) => {
      const ws = wb.Sheets[sheetName];
      const csv = XLSX.utils.sheet_to_csv(ws);
      if (csv.trim()) {
        chunks.push(`### Sheet: ${sheetName}\n${csv.trim()}`);
      }
    });
    const rawText = chunks.join('\n\n');
    const { correctedText, correctionsApplied } = postCorrectFinancialOcrText(rawText);
    options.onProgress?.(100, 'Completed');
    return {
      fileName,
      fileType: ext.toUpperCase(),
      parserUsed: 'SheetJS Multi-Sheet Extractor',
      rawText,
      correctedText,
      correctionsApplied,
      confidence: 100,
      pageCount: wb.SheetNames.length || 1,
      isImageOrScan: false,
      latencyMs: Math.max(1, Date.now() - start),
    };
  }

  // 4. PDF (.pdf) — native text extraction with automatic Canvas-OCR fallback for scanned PDFs
  if (ext === 'pdf' || file.type === 'application/pdf') {
    options.onProgress?.(20, 'Loading PDF text layer...');
    const pdfjs = await import('pdfjs-dist');
    pdfjs.GlobalWorkerOptions.workerSrc = new URL(
      'pdfjs-dist/build/pdf.worker.min.mjs',
      import.meta.url
    ).toString();

    const buf = await file.arrayBuffer();
    const pdf = await pdfjs.getDocument({ data: buf }).promise;
    const textPages: string[] = [];
    for (let p = 1; p <= pdf.numPages; p++) {
      const page = await pdf.getPage(p);
      const tc = await page.getTextContent();
      const pageStr = tc.items
        .map((it) => ('str' in it ? it.str : ''))
        .join(' ')
        .trim();
      if (pageStr) textPages.push(`[Page ${p}]\n${pageStr}`);
    }

    const joined = textPages.join('\n\n').trim();
    if (joined.length >= 40) {
      const { correctedText, correctionsApplied } = postCorrectFinancialOcrText(joined);
      options.onProgress?.(100, 'Completed');
      return {
        fileName,
        fileType: 'PDF',
        parserUsed: 'PDF.js Native Text Layer',
        rawText: joined,
        correctedText,
        correctionsApplied,
        confidence: 99,
        pageCount: pdf.numPages,
        isImageOrScan: false,
        latencyMs: Math.max(1, Date.now() - start),
      };
    }

    // Scanned / Image-only PDF fallback: render up to first 3 pages at 2.0x scale and run Enhanced OCR
    options.onProgress?.(35, 'Scanned PDF detected; rendering high-res Canvas for OCR...');
    const scanLimit = Math.min(3, pdf.numPages);
    let firstOrig = '';
    let firstEnh = '';
    const ocrTexts: string[] = [];
    let confSum = 0;

    for (let p = 1; p <= scanLimit; p++) {
      const page = await pdf.getPage(p);
      const viewport = page.getViewport({ scale: 2.0 });
      const canvas = document.createElement('canvas');
      canvas.width = viewport.width;
      canvas.height = viewport.height;
      await page.render({ canvas, canvasContext: canvas.getContext('2d')!, viewport }).promise;
      const pageDataUrl = canvas.toDataURL('image/png');
      const pre = await preprocessDocumentImage(pageDataUrl, {
        mode: options.enhanceMode || 'enhanced',
        rotationDeg: options.rotationDeg || 0,
      });
      if (p === 1) {
        firstOrig = pre.originalDataUrl;
        firstEnh = pre.processedDataUrl;
      }
      const ocr = await runTesseractOcr(
        pre.processedDataUrl,
        options.ocrLang || 'chi_tra+eng',
        options.onProgress
      );
      ocrTexts.push(`[Scanned Page ${p}]\n${ocr.text.trim()}`);
      confSum += ocr.confidence;
    }

    const rawScanText = ocrTexts.join('\n\n').trim();
    const { correctedText, correctionsApplied } = postCorrectFinancialOcrText(rawScanText);
    options.onProgress?.(100, 'Completed');
    return {
      fileName,
      fileType: 'SCANNED PDF',
      parserUsed: 'PDF.js Canvas + Shadow-Removal + Tesseract OCR',
      rawText: rawScanText,
      correctedText,
      correctionsApplied,
      confidence: Math.round(confSum / scanLimit),
      pageCount: pdf.numPages,
      isImageOrScan: true,
      previewOriginalUrl: firstOrig,
      previewEnhancedUrl: firstEnh,
      latencyMs: Math.max(1, Date.now() - start),
    };
  }

  // 5. Mobile Camera Photos & Images (.jpg, .png, .webp, .bmp)
  if (isImage) {
    options.onProgress?.(12, 'Running shadow removal & adaptive sharpening...');
    const pre = await preprocessDocumentImage(file, {
      mode: options.enhanceMode || 'enhanced',
      rotationDeg: options.rotationDeg || 0,
    });

    let rawText = '';
    let confidence = 90;
    let parserUsed = 'Canvas Shadow-Removal + Tesseract Privacy OCR';

    if (options.useVisionVlm && options.maasConfig?.apiKey?.trim()) {
      try {
        options.onProgress?.(45, `Calling Vision VLM (${options.maasConfig.model})...`);
        rawText = await runVisionVlmOcr(pre.processedDataUrl, options.maasConfig);
        confidence = 97;
        parserUsed = `Canvas Enhancement + ${options.maasConfig.model} Vision VLM`;
      } catch {
        const fallback = await runTesseractOcr(
          pre.processedDataUrl,
          options.ocrLang || 'chi_tra+eng',
          options.onProgress
        );
        rawText = fallback.text;
        confidence = fallback.confidence;
      }
    } else {
      const ocr = await runTesseractOcr(
        pre.processedDataUrl,
        options.ocrLang || 'chi_tra+eng',
        options.onProgress
      );
      rawText = ocr.text;
      confidence = ocr.confidence;
    }

    const { correctedText, correctionsApplied } = postCorrectFinancialOcrText(rawText);
    options.onProgress?.(100, 'Completed');
    return {
      fileName,
      fileType: ext.toUpperCase() || 'IMAGE',
      parserUsed,
      rawText,
      correctedText,
      correctionsApplied,
      confidence,
      pageCount: 1,
      isImageOrScan: true,
      previewOriginalUrl: pre.originalDataUrl,
      previewEnhancedUrl: pre.processedDataUrl,
      latencyMs: Math.max(1, Date.now() - start),
    };
  }

  // Generic UTF-8 fallback
  const fallbackRaw = await file.text();
  const { correctedText, correctionsApplied } = postCorrectFinancialOcrText(fallbackRaw);
  options.onProgress?.(100, 'Completed');
  return {
    fileName,
    fileType: ext.toUpperCase() || 'TEXT',
    parserUsed: 'Fallback UTF-8 Reader',
    rawText: fallbackRaw,
    correctedText,
    correctionsApplied,
    confidence: 95,
    pageCount: 1,
    isImageOrScan: false,
    latencyMs: Math.max(1, Date.now() - start),
  };
}
