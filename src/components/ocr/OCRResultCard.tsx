import { useState } from 'react';
import {
  AlertTriangle,
  Check,
  ChevronDown,
  Copy,
  Download,
  Edit3,
  Eye,
  RotateCw,
} from 'lucide-react';
import { copyTextToClipboard, downloadTxtFile } from '../../services/ocrExportService.ts';
import type { BatchOcrItem } from '../../services/ocrTypes.ts';
import { formatBytes } from './OCRUpload.tsx';

interface OCRResultCardProps {
  item: BatchOcrItem;
  index: number;
  isSelected: boolean;
  onEdit: (id: string) => void;
  onRetryWithPreprocessing: (id: string) => void;
}

export function OCRResultCard({
  item,
  index,
  isSelected,
  onEdit,
  onRetryWithPreprocessing,
}: OCRResultCardProps) {
  const [showCompare, setShowCompare] = useState(false);
  const [showBlocks, setShowBlocks] = useState(false);
  const [copyFeedback, setCopyFeedback] = useState<string | null>(null);

  const isLowConfidence =
    item.status === 'completed' && item.confidence !== null && item.confidence < 65;

  const handleCopy = async () => {
    const res = await copyTextToClipboard(item.editedText);
    if (res.ok) {
      setCopyFeedback('Copied');
      setTimeout(() => setCopyFeedback(null), 2000);
    } else {
      setCopyFeedback('Blocked');
      setTimeout(() => setCopyFeedback(null), 2500);
    }
  };

  const statusColorClass =
    item.status === 'completed'
      ? 'text-emerald-700 dark:text-emerald-400'
      : item.status === 'failed'
        ? 'text-red-700 dark:text-red-400'
        : item.status === 'recognizing' || item.status === 'preprocessing'
          ? 'text-[#8E6822] dark:text-[#D4AF37]'
          : 'text-[#6E685D] dark:text-[#B5AFA4]';

  return (
    <div
      className={`rounded-xl p-4 transition-colors shadow-[0_6px_22px_rgba(20,24,26,0.05)] dark:shadow-[0_12px_30px_rgba(0,0,0,0.34)] ${
        isSelected
          ? 'bg-[#FAF7F0] dark:bg-[#171D20] ring-1 ring-[#D4AF37]/50'
          : 'bg-white/95 dark:bg-[#121719]'
      }`}
    >
      <div className="flex flex-col gap-4 md:flex-row">
        {/* Thumbnail */}
        <div className="w-full md:w-36 shrink-0 space-y-1.5">
          <div className="aspect-[4/3] overflow-hidden rounded-lg bg-[#EFE9DA] dark:bg-[#0A0D0E]">
            <img
              src={item.previewUrl}
              alt={item.filename}
              className="h-full w-full object-cover"
            />
          </div>
          {item.preprocessedPreviewUrl && (
            <button
              type="button"
              onClick={() => setShowCompare((v) => !v)}
              className="inline-flex w-full items-center justify-center gap-1 rounded border border-[#D8CEB8] dark:border-[#D4AF37]/30 px-2 py-1 text-[11px] hover:border-[#D4AF37] cursor-pointer"
            >
              <Eye className="h-3 w-3" />
              <span>{showCompare ? 'Hide Compare' : 'Compare'}</span>
            </button>
          )}
        </div>

        {/* Details & Actions */}
        <div className="flex-1 min-w-0 space-y-2.5">
          <div className="flex flex-wrap items-start justify-between gap-2">
            <div className="min-w-0">
              <p className="text-sm font-semibold text-[#14181A] dark:text-[#F5F0E6] truncate">
                {index + 1}. {item.filename}
              </p>
              <p className="mt-0.5 text-[11px] font-mono tabular-nums text-[#6E685D] dark:text-[#B5AFA4]">
                {formatBytes(item.sizeBytes)}
                {' · '}
                <span className={`font-sans font-medium ${statusColorClass}`}>
                  {item.statusMessage}
                </span>
                {item.confidence !== null && ` · Confidence: ${item.confidence}%`}
                {item.processingMs !== null && ` · ${(item.processingMs / 1000).toFixed(1)}s`}
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-1.5 shrink-0">
              {item.status === 'completed' && (
                <>
                  <button
                    type="button"
                    onClick={() => onEdit(item.id)}
                    className="inline-flex items-center gap-1 rounded-md bg-[#121719] dark:bg-[#D4AF37] px-2.5 py-1.5 text-xs font-medium text-[#F5F0E6] dark:text-[#0A0D0E] whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    <Edit3 className="h-3.5 w-3.5" />
                    <span>Edit Text</span>
                  </button>
                  <button
                    type="button"
                    onClick={handleCopy}
                    disabled={!item.editedText}
                    className="inline-flex items-center gap-1 rounded-md border border-[#D8CEB8] dark:border-[#D4AF37]/35 px-2.5 py-1.5 text-xs font-medium hover:border-[#D4AF37] disabled:opacity-40 whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    {copyFeedback === 'Copied' ? (
                      <Check className="h-3.5 w-3.5 text-emerald-600" />
                    ) : (
                      <Copy className="h-3.5 w-3.5" />
                    )}
                    <span>{copyFeedback || 'Copy Text'}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => downloadTxtFile(item.filename, item.editedText)}
                    disabled={!item.editedText}
                    className="inline-flex items-center gap-1 rounded-md border border-[#D8CEB8] dark:border-[#D4AF37]/35 px-2.5 py-1.5 text-xs font-medium hover:border-[#D4AF37] disabled:opacity-40 whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    <Download className="h-3.5 w-3.5" />
                    <span>Download TXT</span>
                  </button>
                </>
              )}

              {(item.status === 'failed' || item.status === 'cancelled' || isLowConfidence) && (
                <button
                  type="button"
                  onClick={() => onRetryWithPreprocessing(item.id)}
                  className="inline-flex items-center gap-1 rounded-md border border-[#D4AF37]/60 px-2.5 py-1.5 text-xs font-medium text-[#8E6822] dark:text-[#D4AF37] hover:bg-[#D4AF37]/10 whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <RotateCw className="h-3.5 w-3.5" />
                  <span>Retry with Preprocessing</span>
                </button>
              )}
            </div>
          </div>

          {/* Real Progress Bar while processing */}
          {(item.status === 'preprocessing' || item.status === 'recognizing') && (
            <div className="h-1.5 w-full overflow-hidden rounded-full bg-[#EFE9DA] dark:bg-[#0A0D0E]">
              <div
                style={{ width: `${item.progress}%` }}
                className="h-full bg-[#121719] dark:bg-[#D4AF37] transition-[width] duration-200"
              />
            </div>
          )}

          {/* Error Notice */}
          {item.errorMessage && (
            <div className="flex items-start gap-2 rounded border border-red-500/40 bg-red-500/10 px-3 py-2 text-xs text-red-700 dark:text-red-300">
              <AlertTriangle className="h-4 w-4 shrink-0 mt-0.5" />
              <span>{item.errorMessage}</span>
            </div>
          )}

          {/* Low Confidence Warning */}
          {isLowConfidence && (
            <div className="flex items-start gap-2 rounded border border-amber-500/40 bg-amber-500/10 px-3 py-2 text-xs text-amber-800 dark:text-amber-200">
              <AlertTriangle className="h-4 w-4 shrink-0 mt-0.5" />
              <span>
                Low OCR confidence ({item.confidence}%). Image contrast, blur, or skew may affect text accuracy—review manually or retry with binarization enabled.
              </span>
            </div>
          )}

          {/* Extracted Text Snippet */}
          {item.status === 'completed' && (
            <div className="rounded-lg bg-[#FAF7F0]/80 dark:bg-[#0A0D0E] p-3">
              <pre className="font-ocr whitespace-pre-wrap break-words text-xs leading-6 text-[#14181A] dark:text-[#F5F0E6] max-h-36 overflow-y-auto">
                {item.editedText || '[No text detected in image]'}
              </pre>
            </div>
          )}

          {/* Block-Level Confidence Disclosure */}
          {item.blocks.length > 0 && (
            <div>
              <button
                type="button"
                onClick={() => setShowBlocks((v) => !v)}
                className="inline-flex items-center gap-1 text-[11px] font-medium text-[#8E6822] dark:text-[#D4AF37] hover:underline cursor-pointer"
              >
                <span>Block Confidence ({item.blocks.length} block{item.blocks.length > 1 ? 's' : ''})</span>
                <ChevronDown className={`h-3 w-3 transition-transform ${showBlocks ? 'rotate-180' : ''}`} />
              </button>
              {showBlocks && (
                <div className="mt-2 space-y-1.5 max-h-40 overflow-y-auto rounded-lg bg-[#FAF7F0]/60 dark:bg-[#0A0D0E]/60 p-2.5">
                  {item.blocks.map((b) => (
                    <div
                      key={b.index}
                      className="flex items-start justify-between gap-3 text-[11px] text-[#4B463D] dark:text-[#B5AFA4]"
                    >
                      <span className="font-ocr truncate flex-1">
                        Block {b.index}: {b.text}
                      </span>
                      <span className="font-mono tabular-nums shrink-0 font-medium">
                        {b.confidence}%
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>
      </div>

      {/* Inline Side-by-Side Image Comparison */}
      {showCompare && item.preprocessedPreviewUrl && (
        <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2 rounded-lg bg-[#FAF7F0]/70 dark:bg-[#0A0D0E]/70 p-3">
          <div>
            <p className="text-[11px] text-[#6E685D] dark:text-[#B5AFA4] mb-1">Original Image</p>
            <img
              src={item.previewUrl}
              alt={`Original ${item.filename}`}
              className="max-h-56 w-full rounded-lg object-contain bg-[#EFE9DA] dark:bg-[#121719]"
            />
          </div>
          <div>
            <p className="text-[11px] text-[#6E685D] dark:text-[#B5AFA4] mb-1">Preprocessed Working Copy</p>
            <img
              src={item.preprocessedPreviewUrl}
              alt={`Preprocessed ${item.filename}`}
              className="max-h-56 w-full rounded-lg object-contain bg-[#EFE9DA] dark:bg-[#121719]"
            />
          </div>
        </div>
      )}
    </div>
  );
}
