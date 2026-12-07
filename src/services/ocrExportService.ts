import {
  AlignmentType,
  BorderStyle,
  Document,
  HeadingLevel,
  Packer,
  PageBreak,
  Paragraph,
  TextRun,
} from 'docx';
import { jsPDF } from 'jspdf';
import JSZip from 'jszip';
import type { BatchOcrItem, OcrLanguageMode } from './ocrTypes.ts';

export type ZipFilenameMode = 'numbered' | 'original';

export function formatLanguageLabel(lang: OcrLanguageMode): string {
  if (lang === 'hin+eng') return 'Hindi + English (hin+eng)';
  if (lang === 'hin') return 'Hindi (hin)';
  return 'English (eng)';
}

export function sanitizeBaseFilename(filename: string): string {
  const withoutExt = filename.replace(/\.[^.]+$/, '');
  const safe = withoutExt
    .replace(/[<>:"/\\|?*\x00-\x1F]+/g, '_')
    .replace(/\s+/g, '_')
    .replace(/_+/g, '_')
    .replace(/^_+|_+$/g, '');
  return safe.slice(0, 80) || 'ocr_document';
}

export function buildUniqueSafeFilenames(
  items: BatchOcrItem[],
  mode: ZipFilenameMode = 'numbered'
): Map<string, string> {
  const map = new Map<string, string>();
  const used = new Set<string>();

  items.forEach((item, index) => {
    const padNum = String(index + 1).padStart(3, '0');
    let candidate =
      mode === 'numbered'
        ? `image_${padNum}.txt`
        : `${sanitizeBaseFilename(item.filename)}.txt`;

    if (used.has(candidate.toLowerCase())) {
      const base = candidate.replace(/\.txt$/i, '');
      let n = 2;
      while (used.has(`${base}_${n}.txt`.toLowerCase())) {
        n++;
      }
      candidate = `${base}_${n}.txt`;
    }
    used.add(candidate.toLowerCase());
    map.set(item.id, candidate);
  });

  return map;
}

export function triggerBlobDownload(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.style.display = 'none';
  document.body.appendChild(a);
  a.click();
  setTimeout(() => {
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  }, 500);
}

/**
 * Copies text using Clipboard API with textarea selection fallback.
 * Never returns ok=true unless clipboard write genuinely succeeded.
 */
export async function copyTextToClipboard(
  text: string
): Promise<{ ok: boolean; error?: string }> {
  if (!text) {
    return { ok: false, error: 'Nothing to copy — extracted text is empty.' };
  }
  try {
    if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(text);
      return { ok: true };
    }
  } catch {
    // Fall through to execCommand fallback
  }

  try {
    const ta = document.createElement('textarea');
    ta.value = text;
    ta.setAttribute('readonly', '');
    ta.style.position = 'fixed';
    ta.style.top = '-9999px';
    ta.style.left = '-9999px';
    document.body.appendChild(ta);
    ta.focus();
    ta.select();
    const ok = document.execCommand('copy');
    document.body.removeChild(ta);
    if (ok) return { ok: true };
  } catch {
    // ignore
  }
  return {
    ok: false,
    error: 'Clipboard access was blocked by the browser. Use Select All and copy manually.',
  };
}

export function downloadTxtFile(filename: string, content: string): void {
  const safeName = `${sanitizeBaseFilename(filename)}.txt`;
  // Prefix UTF-8 BOM so Hindi Unicode opens reliably in desktop editors as well as web tools
  const blob = new Blob(['\uFEFF', content], { type: 'text/plain;charset=utf-8' });
  triggerBlobDownload(blob, safeName);
}

function buildTextParagraphs(content: string): Paragraph[] {
  const lines = content.replace(/\r\n/g, '\n').split('\n');
  if (lines.length === 0 || (lines.length === 1 && lines[0] === '')) {
    return [
      new Paragraph({
        children: [
          new TextRun({
            text: '[No text detected in this image]',
            italics: true,
            color: '666666',
            font: 'Nirmala UI',
            size: 22,
          }),
        ],
        spacing: { after: 120 },
      }),
    ];
  }
  return lines.map(
    (line) =>
      new Paragraph({
        children: [
          new TextRun({
            text: line || ' ',
            font: 'Nirmala UI',
            size: 22,
          }),
        ],
        spacing: { after: 100, line: 300 },
      })
  );
}

export async function generateSingleDocxBlob(params: {
  filename: string;
  language: OcrLanguageMode;
  confidence: number | null;
  text: string;
}): Promise<Blob> {
  const doc = new Document({
    sections: [
      {
        children: [
          new Paragraph({
            heading: HeadingLevel.HEADING_1,
            alignment: AlignmentType.LEFT,
            children: [
              new TextRun({
                text: 'PIXEL BATCH STUDIO – OCR EXTRACTED DOCUMENT',
                bold: true,
                size: 30,
                font: 'Nirmala UI',
                color: '25143D',
              }),
            ],
            spacing: { after: 200 },
          }),
          new Paragraph({
            children: [
              new TextRun({
                text: `Original Filename: ${params.filename}`,
                bold: true,
                size: 21,
                font: 'Nirmala UI',
              }),
            ],
            spacing: { after: 80 },
          }),
          new Paragraph({
            children: [
              new TextRun({
                text: `Language: ${formatLanguageLabel(params.language)}${
                  params.confidence !== null ? `  |  OCR Confidence: ${params.confidence}%` : ''
                }`,
                size: 20,
                color: '555555',
                font: 'Nirmala UI',
              }),
            ],
            spacing: { after: 220 },
            border: {
              bottom: { style: BorderStyle.SINGLE, size: 6, color: 'C6A46A' },
            },
          }),
          new Paragraph({
            children: [
              new TextRun({
                text: 'Extracted Text:',
                bold: true,
                size: 22,
                font: 'Nirmala UI',
              }),
            ],
            spacing: { before: 160, after: 140 },
          }),
          ...buildTextParagraphs(params.text),
        ],
      },
    ],
  });

  return Packer.toBlob(doc);
}

export async function generateCombinedDocxBlob(
  items: BatchOcrItem[],
  allItemsTotalCount = items.length
): Promise<Blob> {
  const completedItems = items.filter((item) => item.status === 'completed');
  if (completedItems.length === 0) {
    throw new Error('No completed OCR results are available to generate a DOCX report.');
  }

  const failedCount = items.filter((i) => i.status === 'failed').length;
  const confidences = completedItems
    .map((i) => i.confidence)
    .filter((c): c is number => typeof c === 'number');
  const avgConfidence =
    confidences.length > 0
      ? Math.round((confidences.reduce((a, b) => a + b, 0) / confidences.length) * 10) / 10
      : null;

  const children: Paragraph[] = [
    new Paragraph({
      heading: HeadingLevel.HEADING_1,
      children: [
        new TextRun({
          text: 'PIXEL BATCH STUDIO – OCR REPORT',
          bold: true,
          size: 32,
          font: 'Nirmala UI',
          color: '25143D',
        }),
      ],
      spacing: { after: 160 },
    }),
    new Paragraph({
      children: [
        new TextRun({
          text: `Generated: ${new Date().toLocaleString()}   |   Total Uploaded: ${allItemsTotalCount}   |   Completed: ${completedItems.length}   |   Failed: ${failedCount}${
            avgConfidence !== null ? `   |   Average Confidence: ${avgConfidence}%` : ''
          }`,
          size: 20,
          color: '4B4A45',
          font: 'Nirmala UI',
        }),
      ],
      spacing: { after: 280 },
      border: {
        bottom: { style: BorderStyle.SINGLE, size: 8, color: 'C6A46A' },
      },
    }),
  ];

  completedItems.forEach((item, idx) => {
    if (idx > 0) {
      children.push(new Paragraph({ children: [new PageBreak()] }));
    }

    children.push(
      new Paragraph({
        heading: HeadingLevel.HEADING_2,
        children: [
          new TextRun({
            text: `Image Number: ${idx + 1}`,
            bold: true,
            size: 26,
            font: 'Nirmala UI',
            color: '25143D',
          }),
        ],
        spacing: { before: 120, after: 80 },
      }),
      new Paragraph({
        children: [
          new TextRun({
            text: `Original Filename: ${item.filename}`,
            bold: true,
            size: 21,
            font: 'Nirmala UI',
          }),
        ],
        spacing: { after: 60 },
      }),
      new Paragraph({
        children: [
          new TextRun({
            text: `Language: ${formatLanguageLabel(item.languageUsed)}${
              item.confidence !== null ? `   |   OCR Confidence: ${item.confidence}%` : ''
            }`,
            size: 20,
            color: '59554E',
            font: 'Nirmala UI',
          }),
        ],
        spacing: { after: 180 },
      }),
      new Paragraph({
        children: [
          new TextRun({
            text: 'Extracted Text:',
            bold: true,
            size: 22,
            font: 'Nirmala UI',
          }),
        ],
        spacing: { after: 120 },
      }),
      ...buildTextParagraphs(item.editedText),
      new Paragraph({
        children: [
          new TextRun({
            text: '--------------------------------',
            color: '999999',
            size: 20,
          }),
        ],
        spacing: { before: 200, after: 120 },
      })
    );
  });

  const doc = new Document({
    sections: [{ children }],
  });

  return Packer.toBlob(doc);
}

function escapeCsvCell(value: string | number | null | undefined): string {
  const s = value === null || value === undefined ? '' : String(value);
  if (/[",\r\n]/.test(s)) {
    return `"${s.replace(/"/g, '""')}"`;
  }
  return s;
}

export function generateOcrSummaryCsv(
  items: BatchOcrItem[],
  filenameMap: Map<string, string>
): string {
  const headers = [
    'Image Number',
    'Original Filename',
    'Duplicate Name Detected',
    'TXT Export Filename',
    'Status',
    'Language',
    'OCR Confidence (%)',
    'Character Count',
    'Word Count',
    'Processing Time (ms)',
    'Error Message',
  ];
  const rows = [headers.map(escapeCsvCell).join(',')];

  let completedIdx = 0;
  items.forEach((item, idx) => {
    const isCompleted = item.status === 'completed';
    if (isCompleted) completedIdx++;
    const words = item.editedText.trim() ? item.editedText.trim().split(/\s+/).length : 0;
    const row = [
      idx + 1,
      item.filename,
      item.isDuplicateFilename ? 'Yes' : 'No',
      isCompleted ? filenameMap.get(item.id) || `image_${String(completedIdx).padStart(3, '0')}.txt` : '',
      item.status,
      item.languageUsed,
      item.confidence !== null ? item.confidence : '',
      item.editedText.length,
      words,
      item.processingMs ?? '',
      item.errorMessage ?? '',
    ];
    rows.push(row.map(escapeCsvCell).join(','));
  });

  return `\uFEFF${rows.join('\r\n')}`;
}

export async function generateOcrZipBlob(
  allItems: BatchOcrItem[],
  options: {
    filenameMode?: ZipFilenameMode;
    onProgress?: (percent: number, stage: string) => void;
  } = {}
): Promise<Blob> {
  const completedItems = allItems.filter((item) => item.status === 'completed');
  if (completedItems.length === 0) {
    throw new Error('No completed OCR results available to archive.');
  }

  const filenameMode = options.filenameMode || 'numbered';
  options.onProgress?.(10, 'Preparing UTF-8 text files...');

  const zip = new JSZip();
  const filenameMap = buildUniqueSafeFilenames(completedItems, filenameMode);

  completedItems.forEach((item) => {
    const txtFilename = filenameMap.get(item.id) || 'ocr_output.txt';
    // Include editedText (source of truth after user edits) with UTF-8 BOM
    zip.file(txtFilename, `\uFEFF${item.editedText}`);
  });

  options.onProgress?.(35, 'Generating combined DOCX report...');
  const docxBlob = await generateCombinedDocxBlob(allItems, allItems.length);
  zip.file('Pixel_Batch_Studio_OCR_Report.docx', docxBlob);

  options.onProgress?.(55, 'Writing OCR_Summary.csv...');
  const csvContent = generateOcrSummaryCsv(allItems, filenameMap);
  zip.file('OCR_Summary.csv', csvContent);

  options.onProgress?.(65, 'Compressing OCR_Results.zip...');
  const zipBlob = await zip.generateAsync(
    {
      type: 'blob',
      compression: 'DEFLATE',
      compressionOptions: { level: 6 },
    },
    (meta) => {
      const pct = Math.min(99, 65 + Math.round((meta.percent || 0) * 0.34));
      options.onProgress?.(pct, 'Compressing OCR_Results.zip...');
    }
  );

  options.onProgress?.(100, 'Archive ready');
  return zipBlob;
}

/**
 * Exports Unicode Hindi + English text to a genuine multi-page PDF via high-DPI Canvas rendering
 * so Devanagari script glyphs and matras render accurately without missing glyph boxes.
 */
export function exportTextAsPdf(params: {
  filename: string;
  title: string;
  text: string;
}): void {
  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
  const pageWidthPx = 1240;
  const pageHeightPx = 1754;
  const marginX = 96;
  const marginTop = 110;
  const marginBottom = 100;
  const maxWidth = pageWidthPx - marginX * 2;
  const lineHeight = 38;

  const measureCanvas = document.createElement('canvas');
  measureCanvas.width = pageWidthPx;
  measureCanvas.height = pageHeightPx;
  const mctx = measureCanvas.getContext('2d');
  if (!mctx) {
    throw new Error('Unable to initialize canvas for PDF rendering.');
  }

  mctx.font = '24px "Noto Sans Devanagari", "Outfit", sans-serif';

  // Wrap paragraphs cleanly
  const wrappedLines: string[] = [];
  const rawParagraphs = (params.text || '[Empty]').replace(/\r\n/g, '\n').split('\n');
  for (const para of rawParagraphs) {
    if (!para) {
      wrappedLines.push('');
      continue;
    }
    const words = para.split(/(\s+)/);
    let currentLine = '';
    for (const token of words) {
      const test = currentLine + token;
      if (mctx.measureText(test).width > maxWidth && currentLine.trim().length > 0) {
        wrappedLines.push(currentLine.trimEnd());
        currentLine = token.trimStart();
      } else {
        currentLine = test;
      }
    }
    if (currentLine.length > 0) {
      wrappedLines.push(currentLine.trimEnd());
    }
  }

  const linesPerPage = Math.max(
    1,
    Math.floor((pageHeightPx - marginTop - marginBottom - 90) / lineHeight)
  );
  const totalPages = Math.max(1, Math.ceil(wrappedLines.length / linesPerPage));

  for (let p = 0; p < totalPages; p++) {
    if (p > 0) doc.addPage();
    const pageCanvas = document.createElement('canvas');
    pageCanvas.width = pageWidthPx;
    pageCanvas.height = pageHeightPx;
    const ctx = pageCanvas.getContext('2d')!;
    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(0, 0, pageWidthPx, pageHeightPx);

    ctx.fillStyle = '#25143D';
    ctx.font = '600 28px "Outfit", "Noto Sans Devanagari", sans-serif';
    ctx.fillText(params.title, marginX, marginTop);

    ctx.fillStyle = '#7A746C';
    ctx.font = '18px "Outfit", sans-serif';
    ctx.fillText(`Page ${p + 1} of ${totalPages}  ·  ${params.filename}`, marginX, marginTop + 32);

    ctx.strokeStyle = '#C6A46A';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(marginX, marginTop + 50);
    ctx.lineTo(pageWidthPx - marginX, marginTop + 50);
    ctx.stroke();

    ctx.fillStyle = '#1E1D24';
    ctx.font = '24px "Noto Sans Devanagari", "Outfit", sans-serif';
    const slice = wrappedLines.slice(p * linesPerPage, (p + 1) * linesPerPage);
    let y = marginTop + 96;
    for (const line of slice) {
      if (line) ctx.fillText(line, marginX, y);
      y += lineHeight;
    }

    const dataUrl = pageCanvas.toDataURL('image/jpeg', 0.92);
    doc.addImage(dataUrl, 'JPEG', 0, 0, 210, 297);
  }

  doc.save(`${sanitizeBaseFilename(params.filename)}.pdf`);
}
