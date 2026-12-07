export type OcrLanguageMode = 'hin+eng' | 'hin' | 'eng';

export interface CropRegion {
  /** Normalized 0..1 coordinates relative to image dimensions */
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface PreprocessOptions {
  enabled: boolean;
  autoOrient: boolean;
  grayscale: boolean;
  brightness: number; // -50 to +50
  contrast: number; // -50 to +80
  thresholdEnabled: boolean;
  thresholdLevel: number | null; // null = auto Otsu, 0..255 manual
  denoise: boolean;
  sharpen: boolean;
  resizeForOcr: boolean;
  deskew: boolean;
  cropRegion: CropRegion | null;
}

export const DEFAULT_PREPROCESS_OPTIONS: PreprocessOptions = {
  enabled: true,
  autoOrient: true,
  grayscale: true,
  brightness: 4,
  contrast: 22,
  thresholdEnabled: false,
  thresholdLevel: null,
  denoise: false,
  sharpen: true,
  resizeForOcr: true,
  deskew: false,
  cropRegion: null,
};

export interface OcrBlockConfidence {
  index: number;
  text: string;
  confidence: number;
  lineCount: number;
}

export type OcrItemStatus =
  | 'pending'
  | 'preprocessing'
  | 'recognizing'
  | 'completed'
  | 'failed'
  | 'cancelled';

export interface BatchOcrItem {
  id: string;
  file: File;
  filename: string;
  sizeBytes: number;
  mimeType: string;
  previewUrl: string;
  preprocessedPreviewUrl: string | null;
  status: OcrItemStatus;
  progress: number; // 0..100
  statusMessage: string;
  rawText: string;
  editedText: string;
  confidence: number | null;
  blocks: OcrBlockConfidence[];
  languageUsed: OcrLanguageMode;
  preprocessingUsed: boolean;
  appliedSkewDeg: number | null;
  processingMs: number | null;
  errorMessage: string | null;
  isDuplicateFilename: boolean;
}

export interface BatchProgressSnapshot {
  isRunning: boolean;
  isCancelled: boolean;
  total: number;
  completed: number;
  failed: number;
  cancelled: number;
  remaining: number;
  activeIds: string[];
  activeFilenames: string[];
  overallPercent: number;
  startedAt: number | null;
  elapsedMs: number;
}

export type OcrModelState = 'idle' | 'loading' | 'ready' | 'error';

export interface OcrModelStatus {
  state: OcrModelState;
  language: OcrLanguageMode;
  progressPercent: number;
  statusText: string;
  errorMessage: string | null;
  cachedInBrowser: boolean;
}
