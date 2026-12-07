import { useEffect, useRef, useState, type PointerEvent } from 'react';
import { Crop, Eye, RotateCcw, SlidersHorizontal, X } from 'lucide-react';
import { preprocessImageForOcr, revokeObjectUrlSafe } from '../../services/ocrPreprocessing.ts';
import { DEFAULT_PREPROCESS_OPTIONS, type CropRegion, type PreprocessOptions } from '../../services/ocrTypes.ts';

interface OCRProcessorProps {
  options: PreprocessOptions;
  onChange: (next: PreprocessOptions) => void;
  previewFile?: File | null;
  previewUrl?: string | null;
  disabled?: boolean;
}

export function OCRProcessor({
  options,
  onChange,
  previewFile,
  previewUrl,
  disabled = false,
}: OCRProcessorProps) {
  const [expanded, setExpanded] = useState(false);
  const [previewBusy, setPreviewBusy] = useState(false);
  const [compareOpen, setCompareOpen] = useState(false);
  const [preprocessedPreview, setPreprocessedPreview] = useState<{
    url: string;
    steps: string[];
  } | null>(null);

  // Interactive crop state
  const [cropModalOpen, setCropModalOpen] = useState(false);
  const [draftCrop, setDraftCrop] = useState<CropRegion | null>(options.cropRegion);
  const cropImgRef = useRef<HTMLImageElement | null>(null);
  const dragOriginRef = useRef<{ x: number; y: number } | null>(null);

  useEffect(() => {
    return () => {
      revokeObjectUrlSafe(preprocessedPreview?.url);
    };
  }, [preprocessedPreview?.url]);

  const handleGeneratePreview = async () => {
    if (!previewFile) return;
    setPreviewBusy(true);
    try {
      const res = await preprocessImageForOcr(previewFile, options);
      setPreprocessedPreview((prev) => {
        revokeObjectUrlSafe(prev?.url);
        return { url: res.previewUrl, steps: res.stepsApplied };
      });
      setCompareOpen(true);
    } finally {
      setPreviewBusy(false);
    }
  };

  const getRelativePoint = (e: PointerEvent<HTMLDivElement>): { x: number; y: number } | null => {
    const imgEl = cropImgRef.current;
    if (!imgEl) return null;
    const rect = imgEl.getBoundingClientRect();
    if (!rect.width || !rect.height) return null;
    const x = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
    const y = Math.max(0, Math.min(1, (e.clientY - rect.top) / rect.height));
    return { x, y };
  };

  const toggleOption = (key: keyof PreprocessOptions) => {
    onChange({ ...options, [key]: !options[key] });
  };

  return (
    <div className="rounded-xl bg-white/95 dark:bg-[#121719] p-4 sm:p-5 space-y-3 shadow-[0_6px_22px_rgba(20,24,26,0.05)] dark:shadow-[0_12px_30px_rgba(0,0,0,0.34)]">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <button
            type="button"
            role="switch"
            aria-checked={options.enabled}
            aria-label="Enable image preprocessing for OCR"
            disabled={disabled}
            onClick={() => onChange({ ...options, enabled: !options.enabled })}
            className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full border transition-colors cursor-pointer disabled:opacity-50 ${
              options.enabled
                ? 'border-emerald-500 bg-emerald-600'
                : 'border-[#D8CEB8] dark:border-[#D4AF37]/35 bg-[#D8CEB8] dark:bg-[#242A2D]'
            }`}
          >
            <span
              className={`inline-block h-4 w-4 rounded-full bg-white shadow transition-transform ${
                options.enabled ? 'translate-x-6' : 'translate-x-1'
              }`}
            />
          </button>
          <div>
            <p className="text-xs font-semibold text-[#14181A] dark:text-[#F5F0E6]">
              Canvas Preprocessing Pipeline
            </p>
            <p className="text-[11px] text-[#6E685D] dark:text-[#B5AFA4]">
              {options.enabled
                ? 'Enhances contrast, resolution, and clarity on a working copy (original untouched)'
                : 'Disabled — raw uploaded images sent directly to Tesseract.js'}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {previewFile && previewUrl && (
            <>
              <button
                type="button"
                disabled={disabled}
                onClick={() => {
                  setDraftCrop(options.cropRegion);
                  setCropModalOpen(true);
                }}
                className="inline-flex items-center gap-1.5 rounded-md border border-[#D8CEB8] dark:border-[#D4AF37]/35 px-3 py-1.5 text-xs font-medium text-[#14181A] dark:text-[#F5F0E6] hover:border-[#D4AF37] cursor-pointer whitespace-nowrap shrink-0"
              >
                <Crop className="h-3.5 w-3.5 text-[#8E6822] dark:text-[#D4AF37]" />
                <span>{options.cropRegion ? 'Edit Crop Region' : 'Crop Text Region'}</span>
              </button>
              <button
                type="button"
                disabled={disabled || previewBusy}
                onClick={handleGeneratePreview}
                className="inline-flex items-center gap-1.5 rounded-md border border-[#D8CEB8] dark:border-[#D4AF37]/35 px-3 py-1.5 text-xs font-medium text-[#14181A] dark:text-[#F5F0E6] hover:border-[#D4AF37] cursor-pointer whitespace-nowrap shrink-0"
              >
                <Eye className="h-3.5 w-3.5 text-[#8E6822] dark:text-[#D4AF37]" />
                <span>{previewBusy ? 'Rendering...' : 'Preview Preprocessed'}</span>
              </button>
            </>
          )}
          <button
            type="button"
            onClick={() => setExpanded((v) => !v)}
            aria-expanded={expanded}
            className="inline-flex items-center gap-1.5 rounded-md border border-[#D8CEB8] dark:border-[#D4AF37]/35 px-3 py-1.5 text-xs font-medium text-[#4B463D] dark:text-[#B5AFA4] hover:border-[#D4AF37] cursor-pointer whitespace-nowrap shrink-0"
          >
            <SlidersHorizontal className="h-3.5 w-3.5" />
            <span>{expanded ? 'Hide Controls' : 'Tune Filters'}</span>
          </button>
        </div>
      </div>

      {expanded && (
        <div className="rounded-lg bg-[#FAF7F0]/70 dark:bg-[#0A0D0E]/70 p-4 space-y-4">
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4 text-xs">
            {[
              { key: 'autoOrient' as const, label: 'Auto Orientation (EXIF)' },
              { key: 'grayscale' as const, label: 'Grayscale Conversion' },
              { key: 'resizeForOcr' as const, label: 'Smart Resize for OCR' },
              { key: 'sharpen' as const, label: 'Edge Sharpening' },
              { key: 'thresholdEnabled' as const, label: 'Binarize (Otsu Threshold)' },
              { key: 'denoise' as const, label: 'Noise Reduction (3×3)' },
              { key: 'deskew' as const, label: 'Auto Deskew Alignment' },
            ].map((item) => (
              <label
                key={item.key}
                className={`flex items-center gap-2 rounded-md bg-white/90 dark:bg-[#121719] px-3 py-2 cursor-pointer ${
                  !options.enabled && item.key !== 'autoOrient' ? 'opacity-50' : ''
                }`}
              >
                <input
                  type="checkbox"
                  disabled={disabled || (!options.enabled && item.key !== 'autoOrient')}
                  checked={Boolean(options[item.key])}
                  onChange={() => toggleOption(item.key)}
                  className="accent-[#C89D54] dark:accent-[#D4AF37]"
                />
                <span>{item.label}</span>
              </label>
            ))}
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3 text-xs">
            <div>
              <div className="flex justify-between mb-1">
                <span>Brightness</span>
                <span className="font-mono tabular-nums">{options.brightness > 0 ? `+${options.brightness}` : options.brightness}</span>
              </div>
              <input
                type="range"
                min={-40}
                max={40}
                step={2}
                disabled={disabled || !options.enabled}
                value={options.brightness}
                onChange={(e) => onChange({ ...options, brightness: Number(e.target.value) })}
                className="w-full accent-[#C89D54] dark:accent-[#D4AF37]"
              />
            </div>

            <div>
              <div className="flex justify-between mb-1">
                <span>Contrast</span>
                <span className="font-mono tabular-nums">{options.contrast > 0 ? `+${options.contrast}` : options.contrast}</span>
              </div>
              <input
                type="range"
                min={-40}
                max={60}
                step={2}
                disabled={disabled || !options.enabled}
                value={options.contrast}
                onChange={(e) => onChange({ ...options, contrast: Number(e.target.value) })}
                className="w-full accent-[#C89D54] dark:accent-[#D4AF37]"
              />
            </div>

            <div className="flex items-end justify-between gap-2">
              {options.cropRegion && (
                <button
                  type="button"
                  onClick={() => onChange({ ...options, cropRegion: null })}
                  className="rounded-md border border-[#D8CEB8] dark:border-[#D4AF37]/35 px-3 py-1.5 text-xs hover:border-red-500/60 cursor-pointer"
                >
                  Clear Crop Region
                </button>
              )}
              <button
                type="button"
                disabled={disabled}
                onClick={() => onChange({ ...DEFAULT_PREPROCESS_OPTIONS })}
                className="ml-auto inline-flex items-center gap-1.5 rounded-md border border-[#D8CEB8] dark:border-[#D4AF37]/35 px-3 py-1.5 text-xs hover:border-[#D4AF37] cursor-pointer"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                <span>Reset Defaults</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Side-by-side Original vs Preprocessed Comparison */}
      {compareOpen && previewUrl && preprocessedPreview && (
        <div className="rounded-lg bg-[#FAF7F0]/70 dark:bg-[#0A0D0E]/70 p-4 space-y-3">
          <div className="flex items-center justify-between">
            <p className="text-xs font-medium text-[#14181A] dark:text-[#F5F0E6]">
              Preprocessed Copy Preview · {preprocessedPreview.steps.join(' · ')}
            </p>
            <button
              type="button"
              onClick={() => setCompareOpen(false)}
              className="text-xs text-[#6E685D] dark:text-[#B5AFA4] hover:underline cursor-pointer"
            >
              Close Preview
            </button>
          </div>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <p className="text-[11px] text-[#6E685D] dark:text-[#B5AFA4] mb-1">Original Uploaded Image (Unmodified)</p>
              <img
                src={previewUrl}
                alt="Original uploaded image"
                className="max-h-60 w-full rounded-lg object-contain bg-[#EFE9DA] dark:bg-[#121719]"
              />
            </div>
            <div>
              <p className="text-[11px] text-[#6E685D] dark:text-[#B5AFA4] mb-1">Preprocessed Working Copy for OCR</p>
              <img
                src={preprocessedPreview.url}
                alt="Preprocessed copy for OCR"
                className="max-h-60 w-full rounded-lg object-contain bg-[#EFE9DA] dark:bg-[#121719]"
              />
            </div>
          </div>
        </div>
      )}

      {/* Interactive Crop Selected Text Region Modal */}
      {cropModalOpen && previewUrl && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4"
          role="dialog"
          aria-modal="true"
          aria-label="Crop text region"
        >
          <div className="w-full max-w-3xl rounded-xl border border-[#D4AF37]/40 bg-white dark:bg-[#121719] p-5 space-y-4">
            <div className="flex items-center justify-between">
              <div>
                <h3 className="font-display text-xl font-semibold text-[#14181A] dark:text-[#F5F0E6]">
                  Crop Selected Text Region
                </h3>
                <p className="text-xs text-[#4B463D] dark:text-[#B5AFA4]">
                  Click and drag across the image to isolate the region sent to OCR. Your original file remains intact.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setCropModalOpen(false)}
                aria-label="Close crop dialog"
                className="inline-flex h-8 w-8 items-center justify-center rounded-md border border-[#D8CEB8] dark:border-[#D4AF37]/30 cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="flex justify-center rounded-lg border border-[#E5DEC9] dark:border-[#D4AF37]/25 bg-[#FAF7F0] dark:bg-[#0A0D0E] p-3">
              <div
                onPointerDown={(e) => {
                  const pt = getRelativePoint(e);
                  if (!pt) return;
                  dragOriginRef.current = pt;
                  setDraftCrop({ x: pt.x, y: pt.y, width: 0.01, height: 0.01 });
                }}
                onPointerMove={(e) => {
                  if (!dragOriginRef.current) return;
                  const pt = getRelativePoint(e);
                  if (!pt) return;
                  const o = dragOriginRef.current;
                  setDraftCrop({
                    x: Math.min(o.x, pt.x),
                    y: Math.min(o.y, pt.y),
                    width: Math.max(0.02, Math.abs(pt.x - o.x)),
                    height: Math.max(0.02, Math.abs(pt.y - o.y)),
                  });
                }}
                onPointerUp={() => {
                  dragOriginRef.current = null;
                }}
                className="relative inline-block cursor-crosshair select-none touch-none"
              >
                <img
                  ref={cropImgRef}
                  src={previewUrl}
                  alt="Select crop region"
                  draggable={false}
                  className="max-h-[55vh] w-auto object-contain"
                />
                {draftCrop && (
                  <div
                    style={{
                      left: `${draftCrop.x * 100}%`,
                      top: `${draftCrop.y * 100}%`,
                      width: `${draftCrop.width * 100}%`,
                      height: `${draftCrop.height * 100}%`,
                    }}
                    className="pointer-events-none absolute border-2 border-[#D4AF37] bg-[#D4AF37]/20"
                  />
                )}
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2">
              <button
                type="button"
                onClick={() => {
                  setDraftCrop(null);
                  onChange({ ...options, cropRegion: null });
                  setCropModalOpen(false);
                }}
                className="rounded-md border border-[#D8CEB8] dark:border-[#D4AF37]/35 px-4 py-2 text-xs font-medium cursor-pointer"
              >
                Reset Full Image
              </button>
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => setCropModalOpen(false)}
                  className="rounded-md border border-[#D8CEB8] dark:border-[#D4AF37]/35 px-4 py-2 text-xs font-medium cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={() => {
                    onChange({ ...options, cropRegion: draftCrop });
                    setCropModalOpen(false);
                  }}
                  className="rounded-md bg-[#121719] dark:bg-[#D4AF37] px-4 py-2 text-xs font-medium text-[#F5F0E6] dark:text-[#0A0D0E] cursor-pointer"
                >
                  Apply Crop Region
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
