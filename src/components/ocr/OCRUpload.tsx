import { useRef, useState, type DragEvent } from 'react';
import { AlertCircle, ImagePlus, Trash2, Upload, X } from 'lucide-react';
import { validateOcrImageFile } from '../../services/ocrService.ts';
import type { BatchOcrItem } from '../../services/ocrTypes.ts';

interface OCRUploadProps {
  items: BatchOcrItem[];
  maxImages?: number;
  disabled?: boolean;
  onAddFiles: (files: File[]) => void;
  onRemoveItem: (id: string) => void;
  onClearAll: () => void;
  onSelectItem?: (id: string) => void;
  selectedItemId?: string | null;
}

export function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export function OCRUpload({
  items,
  maxImages = 50,
  disabled = false,
  onAddFiles,
  onRemoveItem,
  onClearAll,
  onSelectItem,
  selectedItemId,
}: OCRUploadProps) {
  const inputRef = useRef<HTMLInputElement | null>(null);
  const [dragging, setDragging] = useState(false);
  const [uploadNotice, setUploadNotice] = useState<string | null>(null);

  const handleIncomingFiles = (fileList: FileList | null) => {
    if (!fileList || fileList.length === 0) return;
    setUploadNotice(null);

    const incoming = Array.from(fileList);
    const validFiles: File[] = [];
    const rejectedMessages: string[] = [];

    for (const file of incoming) {
      const check = validateOcrImageFile(file);
      if (!check.valid) {
        rejectedMessages.push(check.reason || `${file.name} is not supported.`);
      } else {
        validFiles.push(file);
      }
    }

    const availableSlots = Math.max(0, maxImages - items.length);
    let accepted = validFiles;
    if (validFiles.length > availableSlots) {
      accepted = validFiles.slice(0, availableSlots);
      rejectedMessages.push(
        `Batch limit is ${maxImages} images. ${validFiles.length - availableSlots} file(s) were skipped.`
      );
    }

    if (accepted.length > 0) {
      onAddFiles(accepted);
    }

    if (rejectedMessages.length > 0) {
      setUploadNotice(rejectedMessages.slice(0, 3).join(' '));
    }
  };

  const handleDrop = (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    e.stopPropagation();
    setDragging(false);
    if (disabled) return;
    handleIncomingFiles(e.dataTransfer?.files || null);
  };

  return (
    <div className="space-y-4">
      <div
        onDragOver={(e) => {
          e.preventDefault();
          if (!disabled) setDragging(true);
        }}
        onDragLeave={() => setDragging(false)}
        onDrop={handleDrop}
        className={`rounded-xl border-2 border-dashed p-6 sm:p-8 text-center transition-colors shadow-[0_6px_22px_rgba(20,24,26,0.04)] dark:shadow-[0_12px_30px_rgba(0,0,0,0.3)] ${
          dragging
            ? 'border-[#D4AF37] bg-[#D4AF37]/10'
            : 'border-[#D8CEB8]/80 dark:border-[#D4AF37]/30 bg-white/95 dark:bg-[#121719]'
        } ${disabled ? 'opacity-60 pointer-events-none' : ''}`}
      >
        <input
          ref={inputRef}
          type="file"
          multiple
          accept=".jpg,.jpeg,.png,.webp,.bmp,image/jpeg,image/png,image/webp,image/bmp"
          disabled={disabled}
          onChange={(e) => {
            handleIncomingFiles(e.target.files);
            e.target.value = '';
          }}
          className="sr-only"
          aria-label="Upload images for OCR"
        />

        <div className="mx-auto flex max-w-lg flex-col items-center gap-3">
          <div className="flex h-12 w-12 items-center justify-center rounded-lg border border-[#D4AF37]/40 bg-[#FAF7F0] dark:bg-[#0A0D0E] text-[#8E6822] dark:text-[#D4AF37]">
            <Upload className="h-5 w-5" />
          </div>
          <div>
            <p className="font-display text-xl font-semibold text-[#14181A] dark:text-[#F5F0E6]">
              Drop images here or browse files
            </p>
            <p className="mt-1 text-xs text-[#4B463D] dark:text-[#B5AFA4]">
              Supports JPG, JPEG, PNG, WEBP, and BMP · Upload 1 to {maxImages} images locally in your browser
            </p>
          </div>

          <div className="flex flex-wrap items-center justify-center gap-2.5 pt-1">
            <button
              type="button"
              disabled={disabled || items.length >= maxImages}
              onClick={() => inputRef.current?.click()}
              className="inline-flex items-center gap-2 rounded-md bg-[#121719] dark:bg-[#D4AF37] px-4 py-2 text-xs font-medium text-[#F5F0E6] dark:text-[#0A0D0E] hover:bg-[#1E2528] dark:hover:bg-[#E2C05B] disabled:opacity-50 whitespace-nowrap shrink-0 cursor-pointer"
            >
              <ImagePlus className="h-4 w-4" />
              <span>Select Images ({items.length}/{maxImages})</span>
            </button>

            {items.length > 0 && (
              <button
                type="button"
                disabled={disabled}
                onClick={() => {
                  setUploadNotice(null);
                  onClearAll();
                }}
                className="inline-flex items-center gap-1.5 rounded-md border border-[#D8CEB8] dark:border-[#D4AF37]/35 px-3.5 py-2 text-xs font-medium text-[#4B463D] dark:text-[#B5AFA4] hover:border-red-500/60 hover:text-red-600 dark:hover:text-red-400 disabled:opacity-50 whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Trash2 className="h-3.5 w-3.5" />
                <span>Clear All</span>
              </button>
            )}
          </div>
        </div>
      </div>

      {uploadNotice && (
        <div
          role="alert"
          className="flex items-start justify-between gap-3 rounded-md border border-amber-500/40 bg-amber-500/10 px-4 py-3 text-xs text-amber-900 dark:text-amber-200"
        >
          <div className="flex items-start gap-2">
            <AlertCircle className="h-4 w-4 shrink-0 mt-0.5 text-amber-600 dark:text-amber-400" />
            <span>{uploadNotice}</span>
          </div>
          <button
            type="button"
            onClick={() => setUploadNotice(null)}
            aria-label="Dismiss upload notice"
            className="text-amber-700 dark:text-amber-300 hover:opacity-75 cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      )}

      {items.length > 0 && (
        <div className="rounded-xl bg-white/95 dark:bg-[#121719] p-4 sm:p-5 shadow-[0_6px_22px_rgba(20,24,26,0.05)] dark:shadow-[0_12px_30px_rgba(0,0,0,0.34)]">
          <div className="flex items-center justify-between gap-2 pb-2">
            <p className="text-xs font-semibold text-[#14181A] dark:text-[#F5F0E6]">
              Queued Images ({items.length} of {maxImages})
            </p>
            <p className="text-[11px] font-mono tabular-nums text-[#6E685D] dark:text-[#B5AFA4]">
              Total size: {formatBytes(items.reduce((sum, i) => sum + i.sizeBytes, 0))}
            </p>
          </div>

          <div className="mt-2 grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6 max-h-72 overflow-y-auto pr-1">
            {items.map((item, idx) => {
              const selected = selectedItemId === item.id;
              return (
                <div
                  key={item.id}
                  onClick={() => onSelectItem?.(item.id)}
                  className={`group relative flex flex-col overflow-hidden rounded-lg text-left transition-colors ${
                    onSelectItem ? 'cursor-pointer' : ''
                  } ${
                    selected
                      ? 'bg-[#FAF7F0] dark:bg-[#171D20] ring-1 ring-[#D4AF37]/50'
                      : 'bg-[#FAF7F0]/70 dark:bg-[#0A0D0E]/75 hover:bg-[#FAF7F0] dark:hover:bg-[#171D20]'
                  }`}
                >
                  <div className="relative aspect-[4/3] w-full overflow-hidden bg-[#EFE9DA] dark:bg-[#171D20]">
                    <img
                      src={item.previewUrl}
                      alt={item.filename}
                      className="h-full w-full object-cover"
                    />
                    <button
                      type="button"
                      disabled={disabled}
                      onClick={(e) => {
                        e.stopPropagation();
                        onRemoveItem(item.id);
                      }}
                      aria-label={`Remove ${item.filename}`}
                      className="absolute right-1.5 top-1.5 inline-flex h-6 w-6 items-center justify-center rounded bg-black/70 text-white hover:bg-red-600 disabled:opacity-40 cursor-pointer"
                    >
                      <X className="h-3.5 w-3.5" />
                    </button>
                  </div>
                  <div className="p-2">
                    <p className="truncate text-[11px] font-medium text-[#14181A] dark:text-[#F5F0E6]" title={item.filename}>
                      {idx + 1}. {item.filename}
                    </p>
                    <p className="mt-0.5 text-[10px] font-mono tabular-nums text-[#6E685D] dark:text-[#B5AFA4] truncate">
                      {formatBytes(item.sizeBytes)}
                      {item.isDuplicateFilename ? ' · Duplicate name' : ''}
                    </p>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}
