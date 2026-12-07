import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  Eye,
  FileText,
  Layers,
  Play,
  RotateCw,
  ShieldCheck,
  X,
} from 'lucide-react';
import { BatchOCRQueue } from '../components/ocr/BatchOCRQueue.tsx';
import { OCRExport } from '../components/ocr/OCRExport.tsx';
import { OCRLanguageSelector } from '../components/ocr/OCRLanguageSelector.tsx';
import { OCRProcessor } from '../components/ocr/OCRProcessor.tsx';
import { OCRProgress } from '../components/ocr/OCRProgress.tsx';
import { OCRTextEditor } from '../components/ocr/OCRTextEditor.tsx';
import { OCRUpload } from '../components/ocr/OCRUpload.tsx';
import { processBatchOcrQueue } from '../services/batchOcrService.ts';
import { revokeObjectUrlSafe } from '../services/ocrPreprocessing.ts';
import {
  DEFAULT_LOCAL_LANG_PATH,
  ensureSharedSingleWorker,
  runSingleImageOcr,
  terminateSharedSingleWorker,
} from '../services/ocrService.ts';
import {
  DEFAULT_PREPROCESS_OPTIONS,
  type BatchOcrItem,
  type BatchProgressSnapshot,
  type OcrLanguageMode,
  type OcrModelStatus,
  type PreprocessOptions,
} from '../services/ocrTypes.ts';

type StudioMode = 'single' | 'batch';

function markDuplicates(list: BatchOcrItem[]): BatchOcrItem[] {
  const counts = new Map<string, number>();
  for (const item of list) {
    const key = item.filename.toLowerCase();
    counts.set(key, (counts.get(key) || 0) + 1);
  }
  return list.map((item) => ({
    ...item,
    isDuplicateFilename: (counts.get(item.filename.toLowerCase()) || 0) > 1,
  }));
}

export function OCRStudioPage() {
  const [mode, setMode] = useState<StudioMode>('single');
  const [language, setLanguage] = useState<OcrLanguageMode>('hin+eng');
  const [langPath, setLangPath] = useState<string>(DEFAULT_LOCAL_LANG_PATH);
  const [preprocessOptions, setPreprocessOptions] = useState<PreprocessOptions>(
    DEFAULT_PREPROCESS_OPTIONS
  );

  const [items, setItems] = useState<BatchOcrItem[]>([]);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [singleCompareView, setSingleCompareView] = useState<'original' | 'preprocessed'>('original');
  const [showSingleBlocks, setShowSingleBlocks] = useState(false);

  const [modelStatus, setModelStatus] = useState<OcrModelStatus>({
    state: 'idle',
    language: 'hin+eng',
    progressPercent: 0,
    statusText: 'Idle',
    errorMessage: null,
    cachedInBrowser: true,
  });

  const [concurrency, setConcurrency] = useState<number>(2);
  const [isRunning, setIsRunning] = useState(false);
  const [isCancelled, setIsCancelled] = useState(false);
  const [startedAt, setStartedAt] = useState<number | null>(null);
  const [elapsedMs, setElapsedMs] = useState<number>(0);
  const [batchModelStatusLine, setBatchModelStatusLine] = useState<string>('');
  const abortControllerRef = useRef<AbortController | null>(null);

  // Clean up workers and blob URLs cleanly when leaving page
  const itemsRef = useRef<BatchOcrItem[]>(items);
  itemsRef.current = items;

  useEffect(() => {
    return () => {
      abortControllerRef.current?.abort();
      void terminateSharedSingleWorker();
      for (const item of itemsRef.current) {
        revokeObjectUrlSafe(item.previewUrl);
        revokeObjectUrlSafe(item.preprocessedPreviewUrl);
      }
    };
  }, []);

  useEffect(() => {
    if (!isRunning || !startedAt) return;
    const timer = window.setInterval(() => {
      setElapsedMs(Date.now() - startedAt);
    }, 300);
    return () => window.clearInterval(timer);
  }, [isRunning, startedAt]);

  const handleLanguageChange = (nextLang: OcrLanguageMode) => {
    setLanguage(nextLang);
    setModelStatus({
      state: 'idle',
      language: nextLang,
      progressPercent: 0,
      statusText: 'Idle',
      errorMessage: null,
      cachedInBrowser: true,
    });
  };

  const handlePreloadOrRetryModel = useCallback(async () => {
    setModelStatus({
      state: 'loading',
      language,
      progressPercent: 5,
      statusText: `Loading ${language} traineddata...`,
      errorMessage: null,
      cachedInBrowser: false,
    });
    try {
      await ensureSharedSingleWorker(
        language,
        (pct, status) => {
          setModelStatus({
            state: 'loading',
            language,
            progressPercent: pct,
            statusText: status,
            errorMessage: null,
            cachedInBrowser: false,
          });
        },
        langPath
      );
      setModelStatus({
        state: 'ready',
        language,
        progressPercent: 100,
        statusText: 'Ready',
        errorMessage: null,
        cachedInBrowser: true,
      });
    } catch (err) {
      setModelStatus({
        state: 'error',
        language,
        progressPercent: 0,
        statusText: 'Model load failed',
        errorMessage:
          err instanceof Error
            ? err.message
            : `Failed to download or initialize ${language} language model.`,
        cachedInBrowser: false,
      });
    }
  }, [language, langPath]);

  const handleAddFiles = (files: File[]) => {
    const newEntries: BatchOcrItem[] = files.map((file) => ({
      id: `${Date.now()}-${Math.random().toString(36).slice(2, 9)}`,
      file,
      filename: file.name,
      sizeBytes: file.size,
      mimeType: file.type || 'image/*',
      previewUrl: URL.createObjectURL(file),
      preprocessedPreviewUrl: null,
      status: 'pending',
      progress: 0,
      statusMessage: 'Pending',
      rawText: '',
      editedText: '',
      confidence: null,
      blocks: [],
      languageUsed: language,
      preprocessingUsed: preprocessOptions.enabled,
      appliedSkewDeg: null,
      processingMs: null,
      errorMessage: null,
      isDuplicateFilename: false,
    }));

    setItems((prev) => {
      const merged = markDuplicates([...prev, ...newEntries]);
      if (!selectedId && newEntries[0]) {
        setSelectedId(newEntries[0].id);
      }
      if (merged.length > 1) {
        setMode('batch');
      } else if (merged.length === 1) {
        setSelectedId(merged[0].id);
      }
      return merged;
    });
  };

  const handleRemoveItem = (id: string) => {
    setItems((prev) => {
      const target = prev.find((i) => i.id === id);
      if (target) {
        revokeObjectUrlSafe(target.previewUrl);
        revokeObjectUrlSafe(target.preprocessedPreviewUrl);
      }
      const next = markDuplicates(prev.filter((i) => i.id !== id));
      if (selectedId === id) {
        setSelectedId(next[0]?.id || null);
      }
      return next;
    });
  };

  const handleClearAll = () => {
    for (const item of items) {
      revokeObjectUrlSafe(item.previewUrl);
      revokeObjectUrlSafe(item.preprocessedPreviewUrl);
    }
    setItems([]);
    setSelectedId(null);
    setElapsedMs(0);
    setStartedAt(null);
    setIsCancelled(false);
  };

  const patchItem = useCallback((id: string, patch: Partial<BatchOcrItem>) => {
    setItems((prev) => prev.map((it) => (it.id === id ? { ...it, ...patch } : it)));
  }, []);

  const selectedItem = useMemo(
    () => items.find((i) => i.id === selectedId) || items[0] || null,
    [items, selectedId]
  );

  const selectedBatchItem = useMemo(
    () => (selectedId ? items.find((i) => i.id === selectedId) || null : null),
    [items, selectedId]
  );

  const runSingleItemExtraction = async (
    target: BatchOcrItem,
    overrideOptions?: PreprocessOptions
  ) => {
    if (isRunning) return;
    const opts = overrideOptions || preprocessOptions;
    setIsRunning(true);
    setIsCancelled(false);
    const runStart = Date.now();
    setStartedAt(runStart);
    setElapsedMs(0);

    revokeObjectUrlSafe(target.preprocessedPreviewUrl);
    patchItem(target.id, {
      status: 'preprocessing',
      progress: 10,
      statusMessage: 'Starting OCR...',
      errorMessage: null,
      preprocessedPreviewUrl: null,
    });

    try {
      const res = await runSingleImageOcr({
        file: target.file,
        language,
        preprocessOptions: opts,
        langPath,
        onStageProgress: (stage, pct, msg) => {
          if (stage === 'model') {
            setModelStatus({
              state: 'loading',
              language,
              progressPercent: pct,
              statusText: msg,
              errorMessage: null,
              cachedInBrowser: false,
            });
          } else {
            setModelStatus((prev) => ({
              ...prev,
              state: 'ready',
              language,
              progressPercent: 100,
              statusText: 'Ready',
              errorMessage: null,
              cachedInBrowser: true,
            }));
          }
          patchItem(target.id, {
            status: stage === 'preprocessing' ? 'preprocessing' : 'recognizing',
            progress: pct,
            statusMessage: msg,
          });
        },
      });

      patchItem(target.id, {
        status: 'completed',
        progress: 100,
        statusMessage: 'Completed',
        rawText: res.ocr.text,
        editedText: res.ocr.text,
        confidence: res.ocr.confidence,
        blocks: res.ocr.blocks,
        languageUsed: language,
        preprocessingUsed: opts.enabled,
        preprocessedPreviewUrl: res.preprocessedPreviewUrl,
        appliedSkewDeg: res.appliedSkewDeg,
        processingMs: res.ocr.processingMs,
        errorMessage: null,
      });
      setModelStatus({
        state: 'ready',
        language,
        progressPercent: 100,
        statusText: 'Ready',
        errorMessage: null,
        cachedInBrowser: true,
      });
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'OCR extraction failed.';
      if (msg.toLowerCase().includes('language model') || msg.toLowerCase().includes('traineddata')) {
        setModelStatus({
          state: 'error',
          language,
          progressPercent: 0,
          statusText: 'Model load failed',
          errorMessage: msg,
          cachedInBrowser: false,
        });
      }
      patchItem(target.id, {
        status: 'failed',
        progress: 0,
        statusMessage: 'Failed',
        errorMessage: msg,
      });
    } finally {
      setElapsedMs(Date.now() - runStart);
      setIsRunning(false);
    }
  };

  const runBatchItems = async (subset: BatchOcrItem[]) => {
    if (isRunning || subset.length === 0) return;

    const controller = new AbortController();
    abortControllerRef.current = controller;
    setIsRunning(true);
    setIsCancelled(false);
    const runStart = Date.now();
    setStartedAt(runStart);
    setElapsedMs(0);

    // Reset target items to pending cleanly before starting
    const subsetIds = new Set(subset.map((x) => x.id));
    setItems((prev) =>
      prev.map((item) =>
        subsetIds.has(item.id)
          ? {
              ...item,
              status: 'pending',
              progress: 0,
              statusMessage: 'Queued',
              errorMessage: null,
            }
          : item
      )
    );

    try {
      await processBatchOcrQueue(subset, {
        language,
        preprocessOptions,
        concurrency,
        langPath,
        signal: controller.signal,
        onModelStatus: (statusText, pct) => {
          setBatchModelStatusLine(`${statusText}`);
          setModelStatus({
            state: pct >= 100 ? 'ready' : 'loading',
            language,
            progressPercent: pct,
            statusText,
            errorMessage: null,
            cachedInBrowser: pct >= 100,
          });
        },
        onItemUpdate: patchItem,
      });
      if (!controller.signal.aborted) {
        setModelStatus({
          state: 'ready',
          language,
          progressPercent: 100,
          statusText: 'Ready',
          errorMessage: null,
          cachedInBrowser: true,
        });
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Batch worker initialization failed.';
      setModelStatus({
        state: 'error',
        language,
        progressPercent: 0,
        statusText: 'Model load failed',
        errorMessage: msg,
        cachedInBrowser: false,
      });
    } finally {
      setElapsedMs(Date.now() - runStart);
      setIsRunning(false);
      abortControllerRef.current = null;
    }
  };

  const handleCancelBatch = () => {
    setIsCancelled(true);
    abortControllerRef.current?.abort();
  };

  const progressSnapshot: BatchProgressSnapshot = useMemo(() => {
    let completed = 0;
    let failed = 0;
    let cancelled = 0;
    let remaining = 0;
    let progressSum = 0;
    const activeIds: string[] = [];
    const activeFilenames: string[] = [];

    for (const item of items) {
      if (item.status === 'completed') {
        completed++;
        progressSum += 100;
      } else if (item.status === 'failed') {
        failed++;
        progressSum += 100;
      } else if (item.status === 'cancelled') {
        cancelled++;
      } else if (item.status === 'preprocessing' || item.status === 'recognizing') {
        remaining++;
        activeIds.push(item.id);
        activeFilenames.push(item.filename);
        progressSum += item.progress;
      } else {
        remaining++;
      }
    }

    const total = items.length;
    const overallPercent = total > 0 ? Math.round(progressSum / total) : 0;

    return {
      isRunning,
      isCancelled,
      total,
      completed,
      failed,
      cancelled,
      remaining,
      activeIds,
      activeFilenames,
      overallPercent,
      startedAt,
      elapsedMs,
    };
  }, [items, isRunning, isCancelled, startedAt, elapsedMs]);

  return (
    <div className="w-full">
      {/* Studio Workspace Header */}
      <section className="royal-band-charcoal">
        <div className="w-full max-w-full px-4 sm:px-6 lg:px-8 py-10 flex flex-col gap-4 md:flex-row md:items-end md:justify-between">
          <div className="space-y-1.5">
            <p className="text-xs font-semibold uppercase tracking-[0.2em] text-[#8E6822] dark:text-[#D4AF37]">
              Pixel Batch Studio · Client-Side OCR Engine
            </p>
            <h1 className="font-display text-3xl sm:text-4xl font-semibold text-[#14181A] dark:text-[#F5F0E6] text-balance">
              Hindi + English OCR &amp; Batch Text Extractor
            </h1>
            <p className="max-w-2xl text-sm text-[#4B463D] dark:text-[#B5AFA4]">
              Extract genuine Hindi (देवनागरी), English, and mixed-script text from scans and screenshots with editable Unicode output, Canvas preprocessing, and batch ZIP / DOCX export for up to 50 images.
            </p>
          </div>

          <div
            role="tablist"
            aria-label="OCR Workspace Mode"
            className="inline-flex items-center gap-1 rounded-xl bg-white/95 dark:bg-[#121719] p-1 shrink-0 self-start md:self-auto shadow-sm"
          >
            <button
              type="button"
              role="tab"
              aria-selected={mode === 'single'}
              onClick={() => setMode('single')}
              className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-2 text-xs font-medium whitespace-nowrap shrink-0 cursor-pointer ${
                mode === 'single'
                  ? 'bg-[#121719] text-[#F5F0E6] dark:bg-[#D4AF37] dark:text-[#0A0D0E]'
                  : 'text-[#4B463D] dark:text-[#B5AFA4] hover:text-[#14181A] dark:hover:text-[#F5F0E6]'
              }`}
            >
              <FileText className="h-3.5 w-3.5" />
              <span>Single Image &amp; Editor</span>
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={mode === 'batch'}
              onClick={() => setMode('batch')}
              className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-2 text-xs font-medium whitespace-nowrap shrink-0 cursor-pointer ${
                mode === 'batch'
                  ? 'bg-[#121719] text-[#F5F0E6] dark:bg-[#D4AF37] dark:text-[#0A0D0E]'
                  : 'text-[#4B463D] dark:text-[#B5AFA4] hover:text-[#14181A] dark:hover:text-[#F5F0E6]'
              }`}
            >
              <Layers className="h-3.5 w-3.5" />
              <span>Batch OCR ({items.length}/50)</span>
            </button>
          </div>
        </div>
      </section>

      <div className="w-full max-w-full px-4 sm:px-6 lg:px-8 py-8 space-y-6">
        {/* Privacy & Accuracy Notice */}
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl bg-[#EFE9DA]/65 dark:bg-[#0F1315] px-4 py-3 text-xs text-[#4B463D] dark:text-[#B5AFA4]">
          <div className="flex items-center gap-2">
            <ShieldCheck className="h-4 w-4 shrink-0 text-emerald-700 dark:text-emerald-400" />
            <span>
              100% browser-local processing via Tesseract.js Web Workers — your documents never leave your device.
            </span>
          </div>
          <span className="text-[11px]">
            Recognition accuracy depends on scan sharpness, font clarity, and image lighting.
          </span>
        </div>

      {/* Shared Configuration Controls */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <OCRLanguageSelector
          language={language}
          onChange={handleLanguageChange}
          modelStatus={modelStatus}
          langPath={langPath}
          onLangPathChange={setLangPath}
          onPreloadOrRetry={handlePreloadOrRetryModel}
          disabled={isRunning}
        />

        <OCRProcessor
          options={preprocessOptions}
          onChange={setPreprocessOptions}
          previewFile={selectedItem?.file || null}
          previewUrl={selectedItem?.previewUrl || null}
          disabled={isRunning}
        />
      </div>

      {/* Multi-Image Uploader */}
      <OCRUpload
        items={items}
        maxImages={50}
        disabled={isRunning}
        onAddFiles={handleAddFiles}
        onRemoveItem={handleRemoveItem}
        onClearAll={handleClearAll}
        onSelectItem={(id) => setSelectedId(id)}
        selectedItemId={selectedItem?.id || null}
      />

      {/* Mode 1: Single Image Side-by-Side Preview + Full Editable Text Converter */}
      {mode === 'single' && selectedItem && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl bg-white/95 dark:bg-[#121719] p-4 shadow-[0_6px_22px_rgba(20,24,26,0.05)] dark:shadow-[0_12px_30px_rgba(0,0,0,0.34)]">
            <div className="min-w-0">
              <p className="text-sm font-semibold text-[#14181A] dark:text-[#F5F0E6] truncate">
                Active Image: {selectedItem.filename}
              </p>
              <p className="text-xs font-mono tabular-nums text-[#6E685D] dark:text-[#B5AFA4]">
                Status: {selectedItem.statusMessage}
                {selectedItem.confidence !== null && ` · Confidence: ${selectedItem.confidence}%`}
                {selectedItem.processingMs !== null && ` · ${(selectedItem.processingMs / 1000).toFixed(1)}s`}
                {selectedItem.appliedSkewDeg ? ` · Deskewed ${selectedItem.appliedSkewDeg.toFixed(1)}°` : ''}
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2 shrink-0">
              <button
                type="button"
                disabled={isRunning}
                onClick={() => runSingleItemExtraction(selectedItem)}
                className="inline-flex items-center gap-2 rounded-lg bg-[#121719] dark:bg-[#D4AF37] px-5 py-2.5 text-xs font-medium text-[#F5F0E6] dark:text-[#0A0D0E] hover:bg-[#1E2528] dark:hover:bg-[#E2C05B] disabled:opacity-50 whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Play className="h-3.5 w-3.5" />
                <span>
                  {isRunning
                    ? `Recognizing (${selectedItem.progress}%)...`
                    : selectedItem.status === 'completed'
                      ? 'Re-run OCR'
                      : 'Extract Text (OCR)'}
                </span>
              </button>

              {selectedItem.status === 'failed' && (
                <button
                  type="button"
                  disabled={isRunning}
                  onClick={() => {
                    const forced = { ...preprocessOptions, enabled: true, thresholdEnabled: true };
                    setPreprocessOptions(forced);
                    void runSingleItemExtraction(selectedItem, forced);
                  }}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-[#D4AF37] px-3.5 py-2.5 text-xs font-medium text-[#8E6822] dark:text-[#D4AF37] whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <RotateCw className="h-3.5 w-3.5" />
                  <span>Retry with Binarization</span>
                </button>
              )}
            </div>
          </div>

          {selectedItem.errorMessage && (
            <div className="flex items-start gap-2 rounded-lg border border-red-500/40 bg-red-500/10 p-4 text-xs text-red-700 dark:text-red-300">
              <AlertTriangle className="h-4 w-4 shrink-0 mt-0.5" />
              <span>{selectedItem.errorMessage}</span>
            </div>
          )}

          {selectedItem.status === 'completed' &&
            selectedItem.confidence !== null &&
            selectedItem.confidence < 65 && (
              <div className="flex items-start gap-2 rounded-lg border border-amber-500/40 bg-amber-500/10 p-4 text-xs text-amber-800 dark:text-amber-200">
                <AlertTriangle className="h-4 w-4 shrink-0 mt-0.5" />
                <span>
                  Low OCR confidence ({selectedItem.confidence}%). Review the extracted text alongside the original image or enable Threshold / Deskew preprocessing and re-run.
                </span>
              </div>
            )}

          {/* Side-by-Side Original Preview vs Editable Text Converter */}
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-12 items-start">
            <div className="lg:col-span-5 rounded-xl bg-white/95 dark:bg-[#121719] p-4 space-y-3 shadow-[0_6px_22px_rgba(20,24,26,0.05)] dark:shadow-[0_12px_30px_rgba(0,0,0,0.34)]">
              <div className="flex items-center justify-between gap-2">
                <p className="text-xs font-semibold text-[#14181A] dark:text-[#F5F0E6]">
                  Image Preview
                </p>
                {selectedItem.preprocessedPreviewUrl && (
                  <div className="inline-flex rounded border border-[#E5DEC9] dark:border-[#D4AF37]/25 p-0.5 text-[11px]">
                    <button
                      type="button"
                      onClick={() => setSingleCompareView('original')}
                      className={`rounded px-2 py-1 cursor-pointer ${
                        singleCompareView === 'original'
                          ? 'bg-[#121719] text-white dark:bg-[#D4AF37] dark:text-[#0A0D0E]'
                          : ''
                      }`}
                    >
                      Original
                    </button>
                    <button
                      type="button"
                      onClick={() => setSingleCompareView('preprocessed')}
                      className={`rounded px-2 py-1 cursor-pointer ${
                        singleCompareView === 'preprocessed'
                          ? 'bg-[#121719] text-white dark:bg-[#D4AF37] dark:text-[#0A0D0E]'
                          : ''
                      }`}
                    >
                      Preprocessed
                    </button>
                  </div>
                )}
              </div>

              <div className="overflow-hidden rounded border border-[#E5DEC9] dark:border-[#D4AF37]/20 bg-[#FAF7F0] dark:bg-[#0A0D0E]">
                <img
                  src={
                    singleCompareView === 'preprocessed' && selectedItem.preprocessedPreviewUrl
                      ? selectedItem.preprocessedPreviewUrl
                      : selectedItem.previewUrl
                  }
                  alt={selectedItem.filename}
                  className="max-h-[540px] w-full object-contain"
                />
              </div>

              {selectedItem.blocks.length > 0 && (
                <div className="border-t border-[#EFE9DA] dark:border-[#D4AF37]/15 pt-3">
                  <button
                    type="button"
                    onClick={() => setShowSingleBlocks((v) => !v)}
                    className="inline-flex items-center gap-1.5 text-xs font-medium text-[#8E6822] dark:text-[#D4AF37] hover:underline cursor-pointer"
                  >
                    <Eye className="h-3.5 w-3.5" />
                    <span>
                      {showSingleBlocks
                        ? 'Hide Block Confidence Breakdown'
                        : `Show Block Confidence (${selectedItem.blocks.length} blocks)`}
                    </span>
                  </button>
                  {showSingleBlocks && (
                    <div className="mt-2 space-y-1.5 max-h-48 overflow-y-auto">
                      {selectedItem.blocks.map((b) => (
                        <div
                          key={b.index}
                          className="flex items-start justify-between gap-2 text-[11px] text-[#4B463D] dark:text-[#B5AFA4]"
                        >
                          <span className="font-ocr truncate flex-1">
                            #{b.index}: {b.text}
                          </span>
                          <span className="font-mono tabular-nums font-semibold shrink-0">
                            {b.confidence}%
                          </span>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}
            </div>

            <div className="lg:col-span-7">
              <OCRTextEditor
                filename={selectedItem.filename}
                language={selectedItem.languageUsed}
                confidence={selectedItem.confidence}
                value={selectedItem.editedText}
                rawText={selectedItem.rawText}
                onChange={(nextText) => patchItem(selectedItem.id, { editedText: nextText })}
              />
            </div>
          </div>
        </div>
      )}

      {/* Mode 2: Batch OCR Queue (10 to 50 Images) + Progress + Export + Inline Selected Editor */}
      {mode === 'batch' && items.length > 0 && (
        <div className="space-y-5">
          <OCRProgress
            snapshot={progressSnapshot}
            modelStatusLine={batchModelStatusLine}
            onCancel={handleCancelBatch}
            onRetryFailed={() => {
              const failedOrCancelled = items.filter(
                (i) => i.status === 'failed' || i.status === 'cancelled'
              );
              void runBatchItems(failedOrCancelled);
            }}
          />

          <OCRExport items={items} disabled={isRunning} />

          <BatchOCRQueue
            items={items}
            selectedItemId={selectedItem?.id || null}
            isRunning={isRunning}
            concurrency={concurrency}
            onConcurrencyChange={setConcurrency}
            onStartBatch={() => {
              const pendingOrAll =
                progressSnapshot.completed === items.length
                  ? items
                  : items.filter((i) => i.status !== 'completed');
              void runBatchItems(pendingOrAll.length ? pendingOrAll : items);
            }}
            onEditItem={(id) => setSelectedId(id)}
            onRetrySingle={(id) => {
              const target = items.find((i) => i.id === id);
              if (!target) return;
              const withPrep = { ...preprocessOptions, enabled: true };
              setPreprocessOptions(withPrep);
              void runSingleItemExtraction(target, withPrep);
            }}
          />

          {/* Selected Batch Image Independent Text Editor */}
          {selectedBatchItem && (selectedBatchItem.status === 'completed' || selectedBatchItem.editedText) && (
            <div className="pt-5 space-y-3">
              <div className="flex items-center justify-between">
                <h2 className="font-display text-2xl font-semibold text-[#14181A] dark:text-[#F5F0E6]">
                  Independent Result Editor
                </h2>
                <button
                  type="button"
                  onClick={() => setSelectedId(null)}
                  className="inline-flex items-center gap-1 text-xs text-[#6E685D] dark:text-[#B5AFA4] hover:underline cursor-pointer"
                >
                  <X className="h-3.5 w-3.5" />
                  <span>Close Editor</span>
                </button>
              </div>

              <div className="grid grid-cols-1 gap-6 lg:grid-cols-12 items-start">
                <div className="lg:col-span-4 rounded-xl bg-white/95 dark:bg-[#121719] p-4 shadow-[0_6px_22px_rgba(20,24,26,0.05)] dark:shadow-[0_12px_30px_rgba(0,0,0,0.34)]">
                  <p className="text-xs font-medium mb-2 truncate">{selectedBatchItem.filename}</p>
                  <img
                    src={selectedBatchItem.previewUrl}
                    alt={selectedBatchItem.filename}
                    className="max-h-96 w-full rounded-lg object-contain bg-[#FAF7F0] dark:bg-[#0A0D0E]"
                  />
                </div>
                <div className="lg:col-span-8">
                  <OCRTextEditor
                    filename={selectedBatchItem.filename}
                    language={selectedBatchItem.languageUsed}
                    confidence={selectedBatchItem.confidence}
                    value={selectedBatchItem.editedText}
                    rawText={selectedBatchItem.rawText}
                    onChange={(nextText) => patchItem(selectedBatchItem.id, { editedText: nextText })}
                  />
                </div>
              </div>
            </div>
          )}
        </div>
      )}
      </div>
    </div>
  );
}
