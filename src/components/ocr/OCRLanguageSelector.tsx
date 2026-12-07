import { useState } from 'react';
import { AlertTriangle, CheckCircle2, RefreshCw, Settings2 } from 'lucide-react';
import type { OcrLanguageMode, OcrModelStatus } from '../../services/ocrTypes.ts';

interface OCRLanguageSelectorProps {
  language: OcrLanguageMode;
  onChange: (lang: OcrLanguageMode) => void;
  modelStatus: OcrModelStatus;
  langPath: string;
  onLangPathChange?: (nextPath: string) => void;
  onPreloadOrRetry: () => void;
  disabled?: boolean;
}

const LANGUAGE_OPTIONS: Array<{
  value: OcrLanguageMode;
  label: string;
  hint: string;
}> = [
  {
    value: 'hin+eng',
    label: 'Hindi + English',
    hint: 'Dual Script (hin+eng)',
  },
  {
    value: 'hin',
    label: 'Hindi Only',
    hint: 'Devanagari (hin)',
  },
  {
    value: 'eng',
    label: 'English Only',
    hint: 'Latin (eng)',
  },
];

export function OCRLanguageSelector({
  language,
  onChange,
  modelStatus,
  langPath,
  onLangPathChange,
  onPreloadOrRetry,
  disabled = false,
}: OCRLanguageSelectorProps) {
  const [showModelConfig, setShowModelConfig] = useState(false);

  return (
    <div className="rounded-xl bg-white/95 dark:bg-[#121719] p-4 sm:p-5 space-y-3 shadow-[0_6px_22px_rgba(20,24,26,0.05)] dark:shadow-[0_12px_30px_rgba(0,0,0,0.34)]">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <p className="text-xs font-semibold text-[#14181A] dark:text-[#F5F0E6]">
            OCR Recognition Language
          </p>
          <p className="text-[11px] text-[#6E685D] dark:text-[#B5AFA4]">
            Tesseract.js LSTM engine · Cached locally in IndexedDB
          </p>
        </div>

        <div
          role="group"
          aria-label="OCR language mode"
          className="inline-flex flex-wrap items-center gap-1 rounded-lg bg-[#FAF7F0] dark:bg-[#0A0D0E] p-1"
        >
          {LANGUAGE_OPTIONS.map((opt) => {
            const active = language === opt.value;
            return (
              <button
                key={opt.value}
                type="button"
                disabled={disabled}
                onClick={() => onChange(opt.value)}
                aria-pressed={active}
                className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-50 ${
                  active
                    ? 'bg-[#121719] text-[#F5F0E6] dark:bg-[#D4AF37] dark:text-[#0A0D0E]'
                    : 'text-[#4B463D] dark:text-[#B5AFA4] hover:text-[#14181A] dark:hover:text-[#F5F0E6]'
                }`}
              >
                {opt.label}
              </button>
            );
          })}
        </div>
      </div>

      {/* Model Readiness & Error Retry Row */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg bg-[#FAF7F0]/70 dark:bg-[#0A0D0E]/70 px-3.5 py-2.5 text-xs">
        <div className="flex items-center gap-2 min-w-0">
          {modelStatus.state === 'error' ? (
            <>
              <AlertTriangle className="h-4 w-4 shrink-0 text-red-600 dark:text-red-400" />
              <span className="text-red-700 dark:text-red-300 font-medium">
                {modelStatus.errorMessage || `Failed to load ${language} language model.`}
              </span>
            </>
          ) : modelStatus.state === 'loading' ? (
            <>
              <RefreshCw className="h-3.5 w-3.5 shrink-0 animate-spin text-[#8E6822] dark:text-[#D4AF37]" />
              <span className="text-[#4B463D] dark:text-[#B5AFA4]">
                {modelStatus.statusText} ({modelStatus.progressPercent}%)
              </span>
            </>
          ) : modelStatus.state === 'ready' ? (
            <>
              <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600 dark:text-emerald-400" />
              <span className="text-[#14181A] dark:text-[#F5F0E6]">
                Language data ready ({language})
                {modelStatus.cachedInBrowser ? ' · IndexedDB cache active' : ''}
              </span>
            </>
          ) : (
            <span className="text-[#6E685D] dark:text-[#B5AFA4]">
              Selected model: <span className="font-mono font-medium">{language}</span> · Loads automatically on run
            </span>
          )}
        </div>

        <div className="flex items-center gap-2 shrink-0">
          {modelStatus.state === 'error' ? (
            <button
              type="button"
              disabled={disabled}
              onClick={onPreloadOrRetry}
              className="inline-flex items-center gap-1.5 rounded-md bg-red-600 hover:bg-red-700 px-3 py-1.5 text-xs font-medium text-white whitespace-nowrap shrink-0 cursor-pointer"
            >
              <RefreshCw className="h-3.5 w-3.5" />
              <span>Retry Model Load</span>
            </button>
          ) : (
            <button
              type="button"
              disabled={disabled || modelStatus.state === 'loading'}
              onClick={onPreloadOrRetry}
              className="inline-flex items-center gap-1.5 rounded-md border border-[#D8CEB8] dark:border-[#D4AF37]/35 px-3 py-1.5 text-xs font-medium text-[#14181A] dark:text-[#F5F0E6] hover:border-[#D4AF37] disabled:opacity-50 whitespace-nowrap shrink-0 cursor-pointer"
            >
              <RefreshCw className={`h-3 w-3 ${modelStatus.state === 'loading' ? 'animate-spin' : ''}`} />
              <span>{modelStatus.state === 'ready' ? 'Verify Models' : 'Preload Models'}</span>
            </button>
          )}

          {onLangPathChange && (
            <button
              type="button"
              onClick={() => setShowModelConfig((v) => !v)}
              aria-expanded={showModelConfig}
              aria-label="Language model path settings"
              className="inline-flex h-8 w-8 items-center justify-center rounded-md border border-[#D8CEB8] dark:border-[#D4AF37]/35 text-[#4B463D] dark:text-[#B5AFA4] hover:border-[#D4AF37] cursor-pointer"
            >
              <Settings2 className="h-3.5 w-3.5" />
            </button>
          )}
        </div>
      </div>

      {showModelConfig && onLangPathChange && (
        <div className="rounded-lg bg-[#FAF7F0]/70 dark:bg-[#0A0D0E]/70 p-3 flex flex-wrap items-center gap-2 text-xs">
          <label htmlFor="ocr-lang-path-input" className="text-[#4B463D] dark:text-[#B5AFA4] whitespace-nowrap">
            Traineddata source URL:
          </label>
          <input
            id="ocr-lang-path-input"
            type="text"
            value={langPath}
            onChange={(e) => onLangPathChange(e.target.value)}
            className="flex-1 min-w-[180px] rounded-md border border-[#D8CEB8]/70 dark:border-[#D4AF37]/20 bg-white dark:bg-[#121719] px-2.5 py-1.5 font-mono text-xs text-[#14181A] dark:text-[#F5F0E6] focus:border-[#D4AF37] focus:outline-none"
          />
          <button
            type="button"
            onClick={() => onLangPathChange('/tessdata')}
            className="rounded-md border border-[#D8CEB8]/70 dark:border-[#D4AF37]/25 px-2.5 py-1.5 text-xs hover:border-[#D4AF37] whitespace-nowrap cursor-pointer"
          >
            Reset Default (/tessdata)
          </button>
        </div>
      )}
    </div>
  );
}
