import { useEffect, useRef, useState } from 'react';
import {
  Check,
  Copy,
  Download,
  Eraser,
  FileDown,
  FileText,
  Redo2,
  Replace,
  RotateCcw,
  Search,
  Sparkles,
  Undo2,
} from 'lucide-react';
import {
  copyTextToClipboard,
  downloadTxtFile,
  exportTextAsPdf,
  generateSingleDocxBlob,
  sanitizeBaseFilename,
  triggerBlobDownload,
} from '../../services/ocrExportService.ts';
import type { OcrLanguageMode } from '../../services/ocrTypes.ts';

interface OCRTextEditorProps {
  filename: string;
  language: OcrLanguageMode;
  confidence: number | null;
  value: string;
  rawText: string;
  onChange: (nextText: string) => void;
  titleLabel?: string;
}

export function OCRTextEditor({
  filename,
  language,
  confidence,
  value,
  rawText,
  onChange,
  titleLabel,
}: OCRTextEditorProps) {
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);
  const [undoStack, setUndoStack] = useState<string[]>([]);
  const [redoStack, setRedoStack] = useState<string[]>([]);
  const [showFindReplace, setShowFindReplace] = useState(false);
  const [findQuery, setFindQuery] = useState('');
  const [replaceText, setReplaceText] = useState('');
  const [caseSensitive, setCaseSensitive] = useState(false);
  const [statusMessage, setStatusMessage] = useState<{
    type: 'success' | 'error';
    text: string;
  } | null>(null);
  const [exportBusy, setExportBusy] = useState<'docx' | 'pdf' | null>(null);

  // Reset undo/redo stacks when switching between different files
  useEffect(() => {
    setUndoStack([]);
    setRedoStack([]);
    setStatusMessage(null);
  }, [filename]);

  const commitChange = (nextText: string) => {
    if (nextText === value) return;
    setUndoStack((prev) => [...prev.slice(-49), value]);
    setRedoStack([]);
    onChange(nextText);
  };

  const handleUndo = () => {
    if (undoStack.length === 0) return;
    const previous = undoStack[undoStack.length - 1];
    setUndoStack((prev) => prev.slice(0, -1));
    setRedoStack((prev) => [...prev, value]);
    onChange(previous);
  };

  const handleRedo = () => {
    if (redoStack.length === 0) return;
    const next = redoStack[redoStack.length - 1];
    setRedoStack((prev) => prev.slice(0, -1));
    setUndoStack((prev) => [...prev, value]);
    onChange(next);
  };

  const handleCopyAll = async () => {
    const res = await copyTextToClipboard(value);
    if (res.ok) {
      setStatusMessage({ type: 'success', text: 'Copied extracted text to clipboard.' });
      setTimeout(() => setStatusMessage(null), 2600);
    } else {
      setStatusMessage({ type: 'error', text: res.error || 'Clipboard copy failed.' });
    }
  };

  const handleSelectAll = () => {
    const ta = textareaRef.current;
    if (!ta) return;
    ta.focus();
    ta.select();
  };

  const handleRemoveExtraSpaces = () => {
    const cleaned = value
      .replace(/\r\n/g, '\n')
      .split('\n')
      .map((line) => line.replace(/[ \t]{2,}/g, ' ').trimEnd())
      .join('\n')
      .replace(/\n{3,}/g, '\n\n')
      .trim();
    commitChange(cleaned);
    setStatusMessage({ type: 'success', text: 'Extra spaces cleaned while preserving paragraphs.' });
    setTimeout(() => setStatusMessage(null), 2400);
  };

  const handleReplaceAll = () => {
    if (!findQuery) return;
    const flags = caseSensitive ? 'g' : 'gi';
    const escaped = findQuery.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const regex = new RegExp(escaped, flags);
    const matches = value.match(regex);
    if (!matches || matches.length === 0) {
      setStatusMessage({ type: 'error', text: `No matches found for "${findQuery}".` });
      return;
    }
    const next = value.replace(regex, replaceText);
    commitChange(next);
    setStatusMessage({
      type: 'success',
      text: `Replaced ${matches.length} occurrence(s).`,
    });
  };

  const handleDownloadDocx = async () => {
    setExportBusy('docx');
    setStatusMessage(null);
    try {
      const blob = await generateSingleDocxBlob({
        filename,
        language,
        confidence,
        text: value,
      });
      triggerBlobDownload(blob, `${sanitizeBaseFilename(filename)}.docx`);
      setStatusMessage({ type: 'success', text: 'DOCX document downloaded.' });
    } catch (err) {
      setStatusMessage({
        type: 'error',
        text: err instanceof Error ? err.message : 'Failed to create DOCX file.',
      });
    } finally {
      setExportBusy(null);
    }
  };

  const handleDownloadPdf = () => {
    setExportBusy('pdf');
    setStatusMessage(null);
    try {
      exportTextAsPdf({
        filename,
        title: `Pixel Batch Studio — ${filename}`,
        text: value,
      });
      setStatusMessage({ type: 'success', text: 'PDF document downloaded.' });
    } catch (err) {
      setStatusMessage({
        type: 'error',
        text: err instanceof Error ? err.message : 'Failed to export PDF.',
      });
    } finally {
      setExportBusy(null);
    }
  };

  const wordCount = value.trim() ? value.trim().split(/\s+/).length : 0;
  const lineCount = value ? value.split('\n').length : 0;
  const isModified = value !== rawText;

  return (
    <div className="rounded-xl bg-white/95 dark:bg-[#121719] p-4 sm:p-5 space-y-3 shadow-[0_6px_22px_rgba(20,24,26,0.05)] dark:shadow-[0_12px_30px_rgba(0,0,0,0.34)]">
      {/* Header Row */}
      <div className="flex flex-wrap items-center justify-between gap-2 pb-1">
        <div className="min-w-0">
          <p className="text-xs font-semibold text-[#14181A] dark:text-[#F5F0E6] truncate">
            {titleLabel || `Editable Text — ${filename}`}
          </p>
          <p className="text-[11px] font-mono tabular-nums text-[#6E685D] dark:text-[#B5AFA4]">
            {value.length} chars · {wordCount} words · {lineCount} lines
            {isModified ? ' · Edited' : ''}
          </p>
        </div>

        {/* Download Actions */}
        <div className="flex flex-wrap items-center gap-1.5 shrink-0">
          <button
            type="button"
            disabled={!value}
            onClick={() => downloadTxtFile(filename, value)}
            className="inline-flex items-center gap-1.5 rounded-md border border-[#D8CEB8] dark:border-[#D4AF37]/35 px-2.5 py-1.5 text-xs font-medium text-[#14181A] dark:text-[#F5F0E6] hover:border-[#D4AF37] disabled:opacity-40 whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Download className="h-3.5 w-3.5 text-[#8E6822] dark:text-[#D4AF37]" />
            <span>Download TXT</span>
          </button>
          <button
            type="button"
            disabled={!value || exportBusy === 'docx'}
            onClick={handleDownloadDocx}
            className="inline-flex items-center gap-1.5 rounded-md border border-[#D8CEB8] dark:border-[#D4AF37]/35 px-2.5 py-1.5 text-xs font-medium text-[#14181A] dark:text-[#F5F0E6] hover:border-[#D4AF37] disabled:opacity-40 whitespace-nowrap shrink-0 cursor-pointer"
          >
            <FileText className="h-3.5 w-3.5 text-[#8E6822] dark:text-[#D4AF37]" />
            <span>{exportBusy === 'docx' ? 'Building...' : 'Download DOCX'}</span>
          </button>
          <button
            type="button"
            disabled={!value || exportBusy === 'pdf'}
            onClick={handleDownloadPdf}
            className="inline-flex items-center gap-1.5 rounded-md border border-[#D8CEB8] dark:border-[#D4AF37]/35 px-2.5 py-1.5 text-xs font-medium text-[#14181A] dark:text-[#F5F0E6] hover:border-[#D4AF37] disabled:opacity-40 whitespace-nowrap shrink-0 cursor-pointer"
          >
            <FileDown className="h-3.5 w-3.5 text-[#8E6822] dark:text-[#D4AF37]" />
            <span>Export PDF</span>
          </button>
        </div>
      </div>

      {/* Editor Formatting & Clipboard Toolbar */}
      <div className="flex flex-wrap items-center gap-1.5">
        <button
          type="button"
          onClick={handleCopyAll}
          disabled={!value}
          className="inline-flex items-center gap-1.5 rounded-md bg-[#121719] dark:bg-[#D4AF37] px-3 py-1.5 text-xs font-medium text-[#F5F0E6] dark:text-[#0A0D0E] disabled:opacity-40 whitespace-nowrap shrink-0 cursor-pointer"
        >
          <Copy className="h-3.5 w-3.5" />
          <span>Copy All</span>
        </button>

        <button
          type="button"
          onClick={handleSelectAll}
          disabled={!value}
          className="rounded-md border border-[#D8CEB8] dark:border-[#D4AF37]/30 px-2.5 py-1.5 text-xs font-medium hover:border-[#D4AF37] disabled:opacity-40 whitespace-nowrap shrink-0 cursor-pointer"
        >
          Select All
        </button>

        <button
          type="button"
          onClick={handleUndo}
          disabled={undoStack.length === 0}
          title="Undo"
          aria-label="Undo edit"
          className="inline-flex items-center gap-1 rounded-md border border-[#D8CEB8] dark:border-[#D4AF37]/30 px-2.5 py-1.5 text-xs font-medium hover:border-[#D4AF37] disabled:opacity-40 whitespace-nowrap shrink-0 cursor-pointer"
        >
          <Undo2 className="h-3.5 w-3.5" />
          <span>Undo</span>
        </button>

        <button
          type="button"
          onClick={handleRedo}
          disabled={redoStack.length === 0}
          title="Redo"
          aria-label="Redo edit"
          className="inline-flex items-center gap-1 rounded-md border border-[#D8CEB8] dark:border-[#D4AF37]/30 px-2.5 py-1.5 text-xs font-medium hover:border-[#D4AF37] disabled:opacity-40 whitespace-nowrap shrink-0 cursor-pointer"
        >
          <Redo2 className="h-3.5 w-3.5" />
          <span>Redo</span>
        </button>

        <button
          type="button"
          onClick={() => setShowFindReplace((v) => !v)}
          aria-expanded={showFindReplace}
          className={`inline-flex items-center gap-1 rounded-md border px-2.5 py-1.5 text-xs font-medium whitespace-nowrap shrink-0 cursor-pointer ${
            showFindReplace
              ? 'border-[#D4AF37] bg-[#D4AF37]/15 text-[#14181A] dark:text-[#F5F0E6]'
              : 'border-[#D8CEB8] dark:border-[#D4AF37]/30 hover:border-[#D4AF37]'
          }`}
        >
          <Search className="h-3.5 w-3.5" />
          <span>Find &amp; Replace</span>
        </button>

        <button
          type="button"
          onClick={handleRemoveExtraSpaces}
          disabled={!value}
          className="inline-flex items-center gap-1 rounded-md border border-[#D8CEB8] dark:border-[#D4AF37]/30 px-2.5 py-1.5 text-xs font-medium hover:border-[#D4AF37] disabled:opacity-40 whitespace-nowrap shrink-0 cursor-pointer"
        >
          <Sparkles className="h-3.5 w-3.5 text-[#8E6822] dark:text-[#D4AF37]" />
          <span>Remove Extra Spaces</span>
        </button>

        {isModified && rawText && (
          <button
            type="button"
            onClick={() => commitChange(rawText)}
            className="inline-flex items-center gap-1 rounded-md border border-[#D8CEB8] dark:border-[#D4AF37]/30 px-2.5 py-1.5 text-xs font-medium hover:border-[#D4AF37] whitespace-nowrap shrink-0 cursor-pointer"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            <span>Revert to OCR</span>
          </button>
        )}

        <button
          type="button"
          onClick={() => commitChange('')}
          disabled={!value}
          className="ml-auto inline-flex items-center gap-1 rounded-md border border-[#D8CEB8] dark:border-[#D4AF37]/30 px-2.5 py-1.5 text-xs font-medium text-[#4B463D] dark:text-[#B5AFA4] hover:border-red-500/60 hover:text-red-600 disabled:opacity-40 whitespace-nowrap shrink-0 cursor-pointer"
        >
          <Eraser className="h-3.5 w-3.5" />
          <span>Clear Text</span>
        </button>
      </div>

      {/* Find & Replace Drawer */}
      {showFindReplace && (
        <div className="flex flex-wrap items-center gap-2 rounded-lg bg-[#FAF7F0]/80 dark:bg-[#0A0D0E] p-3 text-xs">
          <input
            type="text"
            value={findQuery}
            onChange={(e) => setFindQuery(e.target.value)}
            placeholder="Find (Hindi or English)..."
            aria-label="Find text"
            className="min-w-[150px] flex-1 rounded border border-[#D8CEB8]/70 dark:border-[#D4AF37]/20 bg-white dark:bg-[#121719] px-2.5 py-1.5 text-xs focus:border-[#D4AF37] focus:outline-none font-ocr"
          />
          <input
            type="text"
            value={replaceText}
            onChange={(e) => setReplaceText(e.target.value)}
            placeholder="Replace with..."
            aria-label="Replace text"
            className="min-w-[150px] flex-1 rounded border border-[#D8CEB8]/70 dark:border-[#D4AF37]/20 bg-white dark:bg-[#121719] px-2.5 py-1.5 text-xs focus:border-[#D4AF37] focus:outline-none font-ocr"
          />
          <label className="inline-flex items-center gap-1.5 cursor-pointer select-none">
            <input
              type="checkbox"
              checked={caseSensitive}
              onChange={(e) => setCaseSensitive(e.target.checked)}
              className="accent-[#C89D54] dark:accent-[#D4AF37]"
            />
            <span>Match case</span>
          </label>
          <button
            type="button"
            disabled={!findQuery}
            onClick={handleReplaceAll}
            className="inline-flex items-center gap-1 rounded bg-[#121719] dark:bg-[#D4AF37] px-3 py-1.5 text-xs font-medium text-[#F5F0E6] dark:text-[#0A0D0E] disabled:opacity-40 whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Replace className="h-3.5 w-3.5" />
            <span>Replace All</span>
          </button>
        </div>
      )}

      {/* Hindi + English Unicode Textarea */}
      <textarea
        ref={textareaRef}
        value={value}
        onChange={(e) => commitChange(e.target.value)}
        rows={14}
        spellCheck
        lang="hi"
        placeholder="Extracted Hindi (देवनागरी) and English text will appear here. You can edit, correct spelling, find & replace, and export directly."
        className="font-ocr w-full rounded-lg border border-[#D8CEB8]/60 dark:border-[#D4AF37]/20 bg-[#FAF7F0]/50 dark:bg-[#0A0D0E] p-4 text-sm leading-7 text-[#14181A] dark:text-[#F5F0E6] focus:border-[#D4AF37] focus:outline-none resize-y"
      />

      {statusMessage && (
        <div
          className={`flex items-center gap-2 text-xs ${
            statusMessage.type === 'success'
              ? 'text-emerald-700 dark:text-emerald-300'
              : 'text-red-700 dark:text-red-300'
          }`}
        >
          {statusMessage.type === 'success' && <Check className="h-3.5 w-3.5 shrink-0" />}
          <span>{statusMessage.text}</span>
        </div>
      )}
    </div>
  );
}
