import { createWorker, OEM, PSM, type Worker } from 'tesseract.js';
import { preprocessImageForOcr, revokeObjectUrlSafe } from './ocrPreprocessing.ts';
import type {
  OcrBlockConfidence,
  OcrLanguageMode,
  PreprocessOptions,
} from './ocrTypes.ts';

export const SUPPORTED_OCR_EXTENSIONS = ['.jpg', '.jpeg', '.png', '.webp', '.bmp'] as const;
export const SUPPORTED_OCR_MIMES = [
  'image/jpeg',
  'image/jpg',
  'image/png',
  'image/webp',
  'image/bmp',
  'image/x-ms-bmp',
] as const;

export const DEFAULT_LOCAL_LANG_PATH = '/tessdata';
export const DEFAULT_LOCAL_WORKER_PATH = '/tesseract/worker.min.js';
export const DEFAULT_LOCAL_CORE_PATH = '/tesseract';

export interface OcrRecognitionResult {
  text: string;
  confidence: number;
  blocks: OcrBlockConfidence[];
  processingMs: number;
  language: OcrLanguageMode;
}

export function validateOcrImageFile(file: File): { valid: boolean; reason?: string } {
  const lower = file.name.toLowerCase();
  const hasSupportedExt = SUPPORTED_OCR_EXTENSIONS.some((ext) => lower.endsWith(ext));
  const mime = (file.type || '').toLowerCase();
  const hasSupportedMime = SUPPORTED_OCR_MIMES.includes(
    mime as (typeof SUPPORTED_OCR_MIMES)[number]
  );

  if (!hasSupportedExt && !hasSupportedMime) {
    return {
      valid: false,
      reason: `Unsupported file format (${file.name}). Allowed: JPG, JPEG, PNG, WEBP, BMP.`,
    };
  }
  if (file.size === 0) {
    return {
      valid: false,
      reason: `Empty or unreadable file (${file.name}).`,
    };
  }
  if (file.size > 50 * 1024 * 1024) {
    return {
      valid: false,
      reason: `File too large (${file.name}). Maximum size per image is 50 MB.`,
    };
  }
  return { valid: true };
}

export function getRequiredTrainedDataFiles(language: OcrLanguageMode): string[] {
  if (language === 'hin+eng') return ['hin.traineddata.gz', 'eng.traineddata.gz'];
  if (language === 'hin') return ['hin.traineddata.gz'];
  return ['eng.traineddata.gz'];
}

/**
 * Verifies that required traineddata model files can be reached and downloaded cleanly.
 * Supports overriding langPath so failures & retries can also be verified deterministically.
 */
export async function verifyLanguageModelsReachable(
  language: OcrLanguageMode,
  langPath = DEFAULT_LOCAL_LANG_PATH
): Promise<void> {
  const base = langPath.replace(/\/+$/, '');
  const files = getRequiredTrainedDataFiles(language);
  for (const fname of files) {
    const url = `${base}/${fname}`;
    let resp: Response;
    try {
      resp = await fetch(url, { method: 'HEAD' });
      if (!resp.ok && resp.status === 405) {
        resp = await fetch(url, { method: 'GET' });
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Network error';
      throw new Error(`Failed to fetch language model ${fname} from ${base} (${msg}).`);
    }
    if (!resp.ok) {
      throw new Error(`Language model ${fname} unavailable at ${url} (HTTP ${resp.status}).`);
    }
    const contentType = (resp.headers.get('content-type') || '').toLowerCase();
    if (contentType.includes('text/html')) {
      throw new Error(
        `Language model ${fname} not found at ${url} (server returned HTML fallback instead of traineddata).`
      );
    }
    const contentLengthHeader = resp.headers.get('content-length');
    if (contentLengthHeader !== null) {
      const bytes = Number(contentLengthHeader);
      if (Number.isFinite(bytes) && bytes < 1024) {
        throw new Error(
          `Language model ${fname} at ${url} appears incomplete or corrupted (${bytes} bytes).`
        );
      }
    }
  }
}

export interface CreateWorkerOptions {
  language: OcrLanguageMode;
  langPath?: string;
  onProgress?: (progressPercent: number, statusText: string) => void;
  timeoutMs?: number;
}

/**
 * Spawns a genuine Tesseract.js Web Worker configured with Hindi (hin), English (eng),
 * or combined Hindi+English (hin+eng) models, IndexedDB caching, and fail-fast error handling.
 */
export async function createConfiguredOcrWorker({
  language,
  langPath = DEFAULT_LOCAL_LANG_PATH,
  onProgress,
  timeoutMs = 60000,
}: CreateWorkerOptions): Promise<Worker> {
  await verifyLanguageModelsReachable(language, langPath);

  let rejectInitError: ((err: Error) => void) | null = null;
  let settled = false;

  const initErrorPromise = new Promise<never>((_resolve, reject) => {
    rejectInitError = reject;
  });

  const timeoutPromise = new Promise<never>((_resolve, reject) => {
    setTimeout(() => {
      if (!settled) {
        reject(new Error(`Timed out while loading Tesseract language data (${language}).`));
      }
    }, timeoutMs);
  });

  const workerPromise = createWorker(language, OEM.LSTM_ONLY, {
    workerPath: DEFAULT_LOCAL_WORKER_PATH,
    corePath: DEFAULT_LOCAL_CORE_PATH,
    langPath,
    cacheMethod: 'write',
    gzip: true,
    logger: (msg) => {
      if (onProgress && typeof msg.progress === 'number') {
        const pct = Math.max(0, Math.min(100, Math.round(msg.progress * 100)));
        onProgress(pct, msg.status || 'Processing');
      }
    },
    errorHandler: (err) => {
      const message =
        typeof err === 'string'
          ? err
          : err instanceof Error
            ? err.message
            : 'Tesseract worker failed to load OCR model.';
      if (!settled && rejectInitError) {
        rejectInitError(new Error(message));
      }
    },
  });

  try {
    const worker = await Promise.race([workerPromise, initErrorPromise, timeoutPromise]);
    settled = true;
    await worker.setParameters({
      tessedit_pageseg_mode: PSM.AUTO,
      preserve_interword_spaces: '1',
    });
    return worker;
  } catch (err) {
    settled = true;
    workerPromise
      .then((w) => w.terminate().catch(() => {}))
      .catch(() => {});
    throw err instanceof Error ? err : new Error(String(err));
  }
}

export async function recognizeBlobWithWorker(
  worker: Worker,
  imageInput: Blob | File,
  language: OcrLanguageMode
): Promise<OcrRecognitionResult> {
  const started = performance.now();
  let result;
  try {
    result = await worker.recognize(
      imageInput,
      {},
      { text: true, blocks: true }
    );
  } catch (err) {
    const msg =
      typeof err === 'string'
        ? err
        : err instanceof Error
          ? err.message
          : 'Tesseract failed to read or decode image.';
    throw new Error(msg);
  }

  const page = result.data;
  const rawBlocks = Array.isArray(page.blocks) ? page.blocks : [];
  const blocks: OcrBlockConfidence[] = rawBlocks
    .map((block, idx) => ({
      index: idx + 1,
      text: (block.text || '').trim(),
      confidence: Math.round(Number(block.confidence || 0) * 10) / 10,
      lineCount: Array.isArray(block.paragraphs)
        ? block.paragraphs.reduce((acc, p) => acc + (p.lines?.length || 0), 0)
        : 0,
    }))
    .filter((b) => b.text.length > 0);

  const normalizedText = (page.text || '')
    .replace(/\r\n/g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .trimEnd();

  return {
    text: normalizedText,
    confidence: Math.round(Number(page.confidence || 0) * 10) / 10,
    blocks,
    processingMs: Math.round(performance.now() - started),
    language,
  };
}

// Reusable cached single-image worker manager for interactive Single OCR mode
let sharedSingleWorker: Worker | null = null;
let sharedSingleLang: OcrLanguageMode | null = null;
let sharedLangPath: string | null = null;

export async function terminateSharedSingleWorker(): Promise<void> {
  if (sharedSingleWorker) {
    try {
      await sharedSingleWorker.terminate();
    } catch {
      // ignore termination failure
    }
    sharedSingleWorker = null;
    sharedSingleLang = null;
    sharedLangPath = null;
  }
}

export async function ensureSharedSingleWorker(
  language: OcrLanguageMode,
  onProgress?: (percent: number, statusText: string) => void,
  langPath = DEFAULT_LOCAL_LANG_PATH
): Promise<Worker> {
  if (
    sharedSingleWorker &&
    sharedSingleLang === language &&
    sharedLangPath === langPath
  ) {
    return sharedSingleWorker;
  }
  await terminateSharedSingleWorker();
  const worker = await createConfiguredOcrWorker({
    language,
    langPath,
    onProgress,
  });
  sharedSingleWorker = worker;
  sharedSingleLang = language;
  sharedLangPath = langPath;
  return worker;
}

export interface RunSingleOcrParams {
  file: File;
  language: OcrLanguageMode;
  preprocessOptions: PreprocessOptions;
  langPath?: string;
  onStageProgress?: (stage: 'model' | 'preprocessing' | 'recognizing', percent: number, message: string) => void;
}

export async function runSingleImageOcr({
  file,
  language,
  preprocessOptions,
  langPath = DEFAULT_LOCAL_LANG_PATH,
  onStageProgress,
}: RunSingleOcrParams): Promise<{
  ocr: OcrRecognitionResult;
  preprocessedPreviewUrl: string | null;
  appliedSkewDeg: number;
  stepsApplied: string[];
}> {
  const validation = validateOcrImageFile(file);
  if (!validation.valid) {
    throw new Error(validation.reason || 'Invalid image file.');
  }

  onStageProgress?.('preprocessing', 10, 'Preparing canvas preprocessing...');
  const prep = await preprocessImageForOcr(file, preprocessOptions);

  try {
    onStageProgress?.('model', 25, `Loading ${language} OCR model...`);
    const worker = await ensureSharedSingleWorker(
      language,
      (pct, msg) => onStageProgress?.('recognizing', Math.max(25, Math.min(95, pct)), msg),
      langPath
    );

    onStageProgress?.('recognizing', 55, 'Recognizing text with Tesseract.js...');
    const ocr = await recognizeBlobWithWorker(worker, prep.blob, language);
    onStageProgress?.('recognizing', 100, 'Completed');

    return {
      ocr,
      preprocessedPreviewUrl: prep.previewUrl,
      appliedSkewDeg: prep.appliedSkewDeg,
      stepsApplied: prep.stepsApplied,
    };
  } catch (err) {
    revokeObjectUrlSafe(prep.previewUrl);
    throw err;
  }
}
