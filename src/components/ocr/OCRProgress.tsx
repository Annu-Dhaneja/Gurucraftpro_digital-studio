import { Ban, RotateCw } from 'lucide-react';
import type { BatchProgressSnapshot } from '../../services/ocrTypes.ts';

interface OCRProgressProps {
  snapshot: BatchProgressSnapshot;
  modelStatusLine?: string;
  onCancel?: () => void;
  onRetryFailed?: () => void;
}

function formatElapsed(ms: number): string {
  const secs = Math.max(0, Math.floor(ms / 1000));
  const m = Math.floor(secs / 60);
  const s = secs % 60;
  return m > 0 ? `${m}m ${String(s).padStart(2, '0')}s` : `${s}s`;
}

export function OCRProgress({
  snapshot,
  modelStatusLine,
  onCancel,
  onRetryFailed,
}: OCRProgressProps) {
  if (snapshot.total === 0) return null;

  return (
    <div className="rounded-xl bg-white/95 dark:bg-[#121719] p-4 sm:p-5 space-y-3 shadow-[0_6px_22px_rgba(20,24,26,0.05)] dark:shadow-[0_12px_30px_rgba(0,0,0,0.34)]">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="grid grid-cols-2 gap-x-6 gap-y-1 sm:flex sm:items-center text-xs">
          <span>
            Total: <strong className="font-mono tabular-nums">{snapshot.total}</strong>
          </span>
          <span className="text-emerald-700 dark:text-emerald-400">
            Completed: <strong className="font-mono tabular-nums">{snapshot.completed}</strong>
          </span>
          <span className="text-red-700 dark:text-red-400">
            Failed: <strong className="font-mono tabular-nums">{snapshot.failed}</strong>
          </span>
          <span className="text-[#4B463D] dark:text-[#B5AFA4]">
            Remaining: <strong className="font-mono tabular-nums">{snapshot.remaining}</strong>
          </span>
          {snapshot.elapsedMs > 0 && (
            <span className="text-[#6E685D] dark:text-[#B5AFA4] font-mono tabular-nums">
              Elapsed: {formatElapsed(snapshot.elapsedMs)}
            </span>
          )}
        </div>

        <div className="flex items-center gap-2 shrink-0">
          {snapshot.isRunning && onCancel && (
            <button
              type="button"
              onClick={onCancel}
              className="inline-flex items-center gap-1.5 rounded-md border border-red-500/60 bg-red-600/10 px-3 py-1.5 text-xs font-medium text-red-700 dark:text-red-300 hover:bg-red-600 hover:text-white whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Ban className="h-3.5 w-3.5" />
              <span>Cancel Processing</span>
            </button>
          )}

          {!snapshot.isRunning && (snapshot.failed > 0 || snapshot.cancelled > 0) && onRetryFailed && (
            <button
              type="button"
              onClick={onRetryFailed}
              className="inline-flex items-center gap-1.5 rounded-md bg-[#121719] dark:bg-[#D4AF37] px-3 py-1.5 text-xs font-medium text-[#F5F0E6] dark:text-[#0A0D0E] whitespace-nowrap shrink-0 cursor-pointer"
            >
              <RotateCw className="h-3.5 w-3.5" />
              <span>Retry Failed ({snapshot.failed + snapshot.cancelled})</span>
            </button>
          )}
        </div>
      </div>

      {/* Real Progress Bar */}
      <div className="space-y-1.5">
        <div className="h-2.5 w-full overflow-hidden rounded-full bg-[#EFE9DA] dark:bg-[#0A0D0E]">
          <div
            style={{ width: `${snapshot.overallPercent}%` }}
            className="h-full rounded-full bg-[#121719] dark:bg-[#D4AF37] transition-[width] duration-200"
          />
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-[#4B463D] dark:text-[#B5AFA4]">
          <span className="truncate">
            {snapshot.isRunning
              ? snapshot.activeFilenames.length > 0
                ? `Currently recognizing: ${snapshot.activeFilenames.join(', ')}`
                : modelStatusLine || 'Processing queue...'
              : snapshot.isCancelled
                ? 'Batch processing cancelled.'
                : snapshot.completed > 0
                  ? 'Queue finished.'
                  : 'Ready to process.'}
          </span>
          <span className="font-mono tabular-nums font-semibold text-[#14181A] dark:text-[#F5F0E6]">
            {snapshot.overallPercent}%
          </span>
        </div>
      </div>
    </div>
  );
}
