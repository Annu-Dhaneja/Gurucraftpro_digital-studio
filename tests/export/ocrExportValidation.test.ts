// @vitest-environment node
import JSZip from 'jszip';
import { describe, expect, it } from 'vitest';
import {
  buildUniqueSafeFilenames,
  generateCombinedDocxBlob,
  generateOcrSummaryCsv,
  generateOcrZipBlob,
  generateSingleDocxBlob,
} from '../../src/services/ocrExportService.ts';
import type { BatchOcrItem } from '../../src/services/ocrTypes.ts';

function buildBatchItem(
  index: number,
  options: {
    filename?: string;
    status?: BatchOcrItem['status'];
    rawText?: string;
    editedText?: string;
    confidence?: number | null;
    errorMessage?: string | null;
  } = {}
): BatchOcrItem {
  const status = options.status ?? 'completed';
  return {
    id: `item-${index}`,
    file: new File([new Uint8Array([1, 2, 3])], options.filename || `img_${index}.png`, {
      type: 'image/png',
    }),
    filename: options.filename || `img_${index}.png`,
    sizeBytes: 24500,
    mimeType: 'image/png',
    previewUrl: '',
    preprocessedPreviewUrl: null,
    status,
    progress: status === 'completed' ? 100 : 0,
    statusMessage: status === 'completed' ? 'Completed' : 'Failed',
    rawText: options.rawText ?? `Raw Hindi पाठ ${index}`,
    editedText:
      options.editedText ??
      (status === 'completed'
        ? `नमस्ते! मेरा नाम अनु है। Welcome to Pixel Batch Studio.\nEdited Row ${index}: आज की तारीख 30 नवंबर 2026 है।`
        : ''),
    confidence: options.confidence !== undefined ? options.confidence : status === 'completed' ? 91.5 : null,
    blocks: [],
    languageUsed: 'hin+eng',
    preprocessingUsed: true,
    appliedSkewDeg: 0,
    processingMs: status === 'completed' ? 420 : null,
    errorMessage: options.errorMessage ?? (status === 'failed' ? 'Corrupted JPEG data' : null),
    isDuplicateFilename: false,
  };
}

describe('ZIP & DOCX Export Verification Suite (Real JSZip + docx inspection)', () => {
  it('generates and programmatically inspects a 50-item ZIP archive including failed-file isolation and edited Hindi+English text', async () => {
    const items: BatchOcrItem[] = [];
    for (let i = 1; i <= 48; i++) {
      items.push(buildBatchItem(i, { filename: i <= 3 ? 'duplicate_scan.png' : `scan_${i}.png` }));
    }
    // Include 2 genuinely failed items among the 50 uploaded files
    items.push(
      buildBatchItem(49, {
        filename: 'corrupt_scan.jpg',
        status: 'failed',
        rawText: '',
        editedText: '',
        errorMessage: 'Corrupted image header',
      })
    );
    items.push(
      buildBatchItem(50, {
        filename: 'empty_scan.png',
        status: 'failed',
        rawText: '',
        editedText: '',
        errorMessage: 'Empty or unreadable file',
      })
    );

    const zipBlob = await generateOcrZipBlob(items, { filenameMode: 'numbered' });
    expect(zipBlob.size).toBeGreaterThan(5000);

    const zipBuffer = Buffer.from(await zipBlob.arrayBuffer());
    const archive = await JSZip.loadAsync(zipBuffer);
    const keys = Object.keys(archive.files);

    // Must contain exact 48 completed TXT files image_001.txt .. image_048.txt
    for (let i = 1; i <= 48; i++) {
      const expectedName = `image_${String(i).padStart(3, '0')}.txt`;
      expect(keys).toContain(expectedName);
      const txtContent = await archive.file(expectedName)!.async('string');
      expect(txtContent.trim().length).toBeGreaterThan(0);
      expect(txtContent).toContain('नमस्ते! मेरा नाम अनु है।');
      expect(txtContent).toContain('Welcome to Pixel Batch Studio.');
      expect(txtContent).toContain(`Edited Row ${i}: आज की तारीख 30 नवंबर 2026 है।`);
    }

    // Must NOT generate image_049.txt or image_050.txt placeholders for failed files
    expect(keys).not.toContain('image_049.txt');
    expect(keys).not.toContain('image_050.txt');

    // Must contain OCR_Summary.csv and Pixel_Batch_Studio_OCR_Report.docx
    expect(keys).toContain('OCR_Summary.csv');
    expect(keys).toContain('Pixel_Batch_Studio_OCR_Report.docx');

    const csv = await archive.file('OCR_Summary.csv')!.async('string');
    const csvLines = csv.split('\r\n');
    expect(csvLines.length).toBe(51); // 1 header + 50 rows
    expect(csv).toContain('corrupt_scan.jpg');
    expect(csv).toContain('Corrupted image header');
    expect(csv).toContain('empty_scan.png');

    // Inspect embedded DOCX XML structure
    const docxBytes = await archive.file('Pixel_Batch_Studio_OCR_Report.docx')!.async('nodebuffer');
    const docxZip = await JSZip.loadAsync(docxBytes);
    expect(docxZip.file('[Content_Types].xml')).not.toBeNull();
    expect(docxZip.file('_rels/.rels')).not.toBeNull();
    expect(docxZip.file('word/document.xml')).not.toBeNull();

    const docXml = await docxZip.file('word/document.xml')!.async('string');
    expect(docXml).toContain('PIXEL BATCH STUDIO – OCR REPORT');
    expect(docXml).toContain('Total Uploaded: 50');
    expect(docXml).toContain('Completed: 48');
    expect(docXml).toContain('Failed: 2');
    expect(docXml).toContain('duplicate_scan.png');
    expect(docXml).toContain('Image Number: 48');
    expect(docXml).toContain('आज की तारीख 30 नवंबर 2026 है।');
    expect(docXml).not.toContain('corrupt_scan.jpg'); // Failed items are counted in summary, not exported as false results
  });

  it('generates and inspects 50 completed TXT files inside OCR_Results.zip when all 50 images succeed', async () => {
    const items50 = Array.from({ length: 50 }, (_, idx) =>
      buildBatchItem(idx + 1, { filename: `doc_${String(idx + 1).padStart(2, '0')}.png` })
    );
    const zipBlob = await generateOcrZipBlob(items50, { filenameMode: 'numbered' });
    const archive = await JSZip.loadAsync(Buffer.from(await zipBlob.arrayBuffer()));
    const txtKeys = Object.keys(archive.files).filter((k) => k.endsWith('.txt'));
    expect(txtKeys.length).toBe(50);
    expect(txtKeys).toContain('image_001.txt');
    expect(txtKeys).toContain('image_050.txt');
    expect(Object.keys(archive.files)).toContain('OCR_Summary.csv');
    expect(Object.keys(archive.files)).toContain('Pixel_Batch_Studio_OCR_Report.docx');
  });

  it('validates single DOCX generation preserves Hindi Unicode, English text, and paragraph breaks', async () => {
    const blob = await generateSingleDocxBlob({
      filename: 'mixed_doc.png',
      language: 'hin+eng',
      confidence: 94.2,
      text: 'पहला अनुच्छेद: हिंदी पाठ।\nSecond Paragraph: English Content.\nEdited Footer 2026.',
    });
    const docxZip = await JSZip.loadAsync(Buffer.from(await blob.arrayBuffer()));
    const xml = await docxZip.file('word/document.xml')!.async('string');
    expect(xml).toContain('PIXEL BATCH STUDIO – OCR EXTRACTED DOCUMENT');
    expect(xml).toContain('mixed_doc.png');
    expect(xml).toContain('पहला अनुच्छेद: हिंदी पाठ।');
    expect(xml).toContain('Second Paragraph: English Content.');
    expect(xml).toContain('Edited Footer 2026.');
  });

  it('throws clear errors instead of generating empty/corrupted archives when no completed items exist', async () => {
    const failedOnly = [buildBatchItem(1, { status: 'failed' })];
    await expect(generateOcrZipBlob(failedOnly)).rejects.toThrow(/No completed OCR results/i);
    await expect(generateCombinedDocxBlob(failedOnly)).rejects.toThrow(/No completed OCR results/i);

    const filenameMap = buildUniqueSafeFilenames(failedOnly, 'numbered');
    const csv = generateOcrSummaryCsv(failedOnly, filenameMap);
    expect(csv).toContain('failed');
  });
});
