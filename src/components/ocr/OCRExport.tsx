import { useState } from 'react';
import { Archive, FileSpreadsheet, FileText } from 'lucide-react';
import {
  buildUniqueSafeFilenames,
  generateCombinedDocxBlob,
  generateOcrSummaryCsv,
  generateOcrZipBlob,
  triggerBlobDownload,
  type ZipFilenameMode,
} from '../../services/ocrExportService.ts';
import type { BatchOcrItem } from '../../services/ocrTypes.ts';

interface OCRExportProps {
  items: BatchOcrItem[];
  disabled?: boolean;
}

export function OCRExport({ items, disabled = false }: OCRExportProps) {
  const [filenameMode, setFilenameMode] = useState<ZipFilenameMode>('numbered');
  const [zipBusy, setZipBusy] = useState(false);
  const [docxBusy, setDocxBusy] = useState(false);
  const [zipProgress, setZipProgress] = useState<{ percent: number; stage: string } | null>(null);
  const [exportError, setExportError] = useState<string | null>(null);

  const completedItems = items.filter((item) => item.status === 'completed');

  if (items.length === 0) return null;

  const handleDownloadZip = async () => {
    setExportError(null);
    setZipBusy(true);
    setZipProgress({ percent: 5, stage: 'Preparing archive...' });
    try {
      const zipBlob = await generateOcrZipBlob(items, {
        filenameMode,
        onProgress: (percent, stage) => setZipProgress({ percent, stage }),
      });
      triggerBlobDownload(zipBlob, 'OCR_Results.zip');
    } catch (err) {
      setExportError(err instanceof Error ? err.message : 'Failed to build ZIP archive.');
    } finally {
      setZipBusy(false);
    }
  };

  const handleDownloadCombinedDocx = async () => {
    setExportError(null);
    setDocxBusy(true);
    try {
      const blob = await generateCombinedDocxBlob(items, items.length);
      triggerBlobDownload(blob, 'Pixel_Batch_Studio_OCR_Report.docx');
    } catch (err) {
      setExportError(err instanceof Error ? err.message : 'Failed to build combined DOCX.');
    } finally {
      setDocxBusy(false);
    }
  };

  const handleDownloadCsv = () => {
    setExportError(null);
    if (completedItems.length === 0) {
      setExportError('No completed OCR results to include in summary CSV.');
      return;
    }
    const filenameMap = buildUniqueSafeFilenames(completedItems, filenameMode);
    const csv = generateOcrSummaryCsv(items, filenameMap);
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8' });
    triggerBlobDownload(blob, 'OCR_Summary.csv');
  };

  return (
    <div className="rounded-xl bg-white/95 dark:bg-[#121719] p-4 sm:p-5 space-y-3 shadow-[0_6px_22px_rgba(20,24,26,0.05)] dark:shadow-[0_12px_30px_rgba(0,0,0,0.34)]">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <p className="text-xs font-semibold text-[#14181A] dark:text-[#F5F0E6]">
            Batch Export Center ({completedItems.length} of {items.length} ready)
          </p>
          <p className="text-[11px] text-[#6E685D] dark:text-[#B5AFA4]">
            All exports include your latest edited Hindi &amp; English text with UTF-8 encoding.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <select
            value={filenameMode}
            onChange={(e) => setFilenameMode(e.target.value as ZipFilenameMode)}
            aria-label="ZIP text file naming format"
            className="rounded-md border border-[#D8CEB8]/70 dark:border-[#D4AF37]/20 bg-[#FAF7F0] dark:bg-[#0A0D0E] px-2.5 py-2 text-xs text-[#14181A] dark:text-[#F5F0E6]"
          >
            <option value="numbered">TXT names: image_001.txt</option>
            <option value="original">TXT names: Original (deduped)</option>
          </select>

          <button
            type="button"
            disabled={disabled || completedItems.length === 0 || zipBusy}
            onClick={handleDownloadZip}
            className="inline-flex items-center gap-1.5 rounded-md bg-[#121719] dark:bg-[#D4AF37] px-4 py-2 text-xs font-medium text-[#F5F0E6] dark:text-[#0A0D0E] hover:bg-[#1E2528] dark:hover:bg-[#E2C05B] disabled:opacity-45 whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Archive className="h-3.5 w-3.5" />
            <span>{zipBusy ? 'Building ZIP...' : 'Export All ZIP'}</span>
          </button>

          <button
            type="button"
            disabled={disabled || completedItems.length === 0 || docxBusy}
            onClick={handleDownloadCombinedDocx}
            className="inline-flex items-center gap-1.5 rounded-md border border-[#D8CEB8]/80 dark:border-[#D4AF37]/25 px-3.5 py-2 text-xs font-medium text-[#14181A] dark:text-[#F5F0E6] hover:border-[#D4AF37] disabled:opacity-45 whitespace-nowrap shrink-0 cursor-pointer"
          >
            <FileText className="h-3.5 w-3.5 text-[#8E6822] dark:text-[#D4AF37]" />
            <span>{docxBusy ? 'Building DOCX...' : 'Export Combined DOCX'}</span>
          </button>

          <button
            type="button"
            disabled={disabled || completedItems.length === 0}
            onClick={handleDownloadCsv}
            className="inline-flex items-center gap-1.5 rounded-md border border-[#D8CEB8]/80 dark:border-[#D4AF37]/25 px-3 py-2 text-xs font-medium text-[#14181A] dark:text-[#F5F0E6] hover:border-[#D4AF37] disabled:opacity-45 whitespace-nowrap shrink-0 cursor-pointer"
          >
            <FileSpreadsheet className="h-3.5 w-3.5 text-[#8E6822] dark:text-[#D4AF37]" />
            <span>Summary CSV</span>
          </button>
        </div>
      </div>

      {zipProgress && zipBusy && (
        <div className="space-y-1">
          <div className="h-2 w-full overflow-hidden rounded-full bg-[#EFE9DA] dark:bg-[#0A0D0E]">
            <div
              style={{ width: `${zipProgress.percent}%` }}
              className="h-full bg-[#121719] dark:bg-[#D4AF37] transition-[width] duration-150"
            />
          </div>
          <p className="text-[11px] font-mono tabular-nums text-[#4B463D] dark:text-[#B5AFA4]">
            {zipProgress.stage} ({zipProgress.percent}%)
          </p>
        </div>
      )}

      {exportError && (
        <p className="text-xs text-red-700 dark:text-red-300">{exportError}</p>
      )}
    </div>
  );
}
