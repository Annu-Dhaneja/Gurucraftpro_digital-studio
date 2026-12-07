import type { Worker } from 'tesseract.js';
import { preprocessImageForOcr, revokeObjectUrlSafe } from './ocrPreprocessing.ts';
import {
  createConfiguredOcrWorker,
  DEFAULT_LOCAL_LANG_PATH,
  recognizeBlobWithWorker,
  validateOcrImageFile,
} from './ocrService.ts';
import type {
  BatchOcrItem,
  OcrLanguageMode,
  PreprocessOptions,
} from './ocrTypes.ts';

export interface BatchProcessCallbacks {
  language: OcrLanguageMode;
  preprocessOptions: PreprocessOptions;
  concurrency?: number;
  langPath?: string;
  signal: AbortSignal;
  onModelStatus?: (status: string, percent: number) => void;
  onItemUpdate: (id: string, patch: Partial<BatchOcrItem>) => void;
}

/**
 * Runs a controlled-concurrency OCR queue across 10–50+ images using a reusable pool of
 * Tesseract.js workers so traineddata is loaded once per slot and memory stays bounded.
 */
export async function processBatchOcrQueue(
  targetItems: BatchOcrItem[],
  {
    language,
    preprocessOptions,
    concurrency = 2,
    langPath = DEFAULT_LOCAL_LANG_PATH,
    signal,
    onModelStatus,
    onItemUpdate,
  }: BatchProcessCallbacks
): Promise<{
  completedCount: number;
  failedCount: number;
  cancelledCount: number;
}> {
  if (targetItems.length === 0) {
    return { completedCount: 0, failedCount: 0, cancelledCount: 0 };
  }

  const slotCount = Math.max(1, Math.min(concurrency, targetItems.length, 3));
  const workers: Worker[] = [];
  let completedCount = 0;
  let failedCount = 0;
  let cancelledCount = 0;

  const terminatePool = async () => {
    await Promise.all(
      workers.map((w) =>
        w.terminate().catch(() => {
          // ignore cleanup failure
        })
      )
    );
    workers.length = 0;
  };

  const onAbort = () => {
    void terminatePool();
  };
  signal.addEventListener('abort', onAbort, { once: true });

  try {
    onModelStatus?.(`Initializing ${slotCount} OCR worker(s) for ${language}...`, 5);
    for (let s = 0; s < slotCount; s++) {
      if (signal.aborted) break;
      const w = await createConfiguredOcrWorker({
        language,
        langPath,
        onProgress: (pct, status) => {
          if (s === 0) onModelStatus?.(`${status} (${pct}%)`, pct);
        },
      });
      workers.push(w);
    }

    if (signal.aborted) {
      for (const item of targetItems) {
        cancelledCount++;
        onItemUpdate(item.id, {
          status: 'cancelled',
          progress: 0,
          statusMessage: 'Cancelled before processing started',
        });
      }
      return { completedCount, failedCount, cancelledCount };
    }

    let cursor = 0;

    const runSlot = async (worker: Worker) => {
      while (cursor < targetItems.length) {
        if (signal.aborted) return;
        const idx = cursor++;
        const item = targetItems[idx];

        // Clear any stale preprocessed preview URL from an earlier attempt
        revokeObjectUrlSafe(item.preprocessedPreviewUrl);

        const validation = validateOcrImageFile(item.file);
        if (!validation.valid) {
          failedCount++;
          onItemUpdate(item.id, {
            status: 'failed',
            progress: 0,
            statusMessage: 'Validation failed',
            errorMessage: validation.reason || 'Unsupported or invalid image.',
            preprocessedPreviewUrl: null,
          });
          continue;
        }

        let prepPreviewUrl: string | null = null;
        try {
          onItemUpdate(item.id, {
            status: 'preprocessing',
            progress: 20,
            statusMessage: preprocessOptions.enabled
              ? 'Applying Canvas preprocessing...'
              : 'Preparing image...',
            errorMessage: null,
          });

          const prep = await preprocessImageForOcr(item.file, preprocessOptions);
          prepPreviewUrl = prep.previewUrl;

          if (signal.aborted) {
            revokeObjectUrlSafe(prepPreviewUrl);
            cancelledCount++;
            onItemUpdate(item.id, {
              status: 'cancelled',
              progress: 0,
              statusMessage: 'Cancelled',
              preprocessedPreviewUrl: null,
            });
            return;
          }

          onItemUpdate(item.id, {
            status: 'recognizing',
            progress: 55,
            statusMessage: `Running ${language} OCR...`,
            preprocessedPreviewUrl: prepPreviewUrl,
            appliedSkewDeg: prep.appliedSkewDeg,
          });

          const ocr = await recognizeBlobWithWorker(worker, prep.blob, language);

          if (signal.aborted) {
            cancelledCount++;
            onItemUpdate(item.id, {
              status: 'cancelled',
              progress: 0,
              statusMessage: 'Cancelled during recognition',
            });
            return;
          }

          completedCount++;
          onItemUpdate(item.id, {
            status: 'completed',
            progress: 100,
            statusMessage: 'Completed',
            rawText: ocr.text,
            editedText: ocr.text,
            confidence: ocr.confidence,
            blocks: ocr.blocks,
            languageUsed: language,
            preprocessingUsed: preprocessOptions.enabled,
            processingMs: ocr.processingMs,
            errorMessage: null,
          });
        } catch (err) {
          if (signal.aborted) {
            revokeObjectUrlSafe(prepPreviewUrl);
            cancelledCount++;
            onItemUpdate(item.id, {
              status: 'cancelled',
              progress: 0,
              statusMessage: 'Cancelled',
            });
            return;
          }
          failedCount++;
          onItemUpdate(item.id, {
            status: 'failed',
            progress: 0,
            statusMessage: 'OCR Failed',
            errorMessage:
              err instanceof Error ? err.message : 'Failed to extract text from image.',
          });
        }

        // Yield briefly to keep UI scrolling & interactions completely responsive
        await new Promise((r) => setTimeout(r, 15));
      }
    };

    await Promise.all(workers.map((worker) => runSlot(worker)));

    if (signal.aborted) {
      for (let i = cursor; i < targetItems.length; i++) {
        cancelledCount++;
        onItemUpdate(targetItems[i].id, {
          status: 'cancelled',
          progress: 0,
          statusMessage: 'Cancelled',
        });
      }
    }

    return { completedCount, failedCount, cancelledCount };
  } finally {
    signal.removeEventListener('abort', onAbort);
    await terminatePool();
  }
}
