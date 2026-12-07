import { useMemo, useState } from 'react';
import { Play } from 'lucide-react';
import type { BatchOcrItem } from '../../services/ocrTypes.ts';
import { OCRResultCard } from './OCRResultCard.tsx';

interface BatchOCRQueueProps {
  items: BatchOcrItem[];
  selectedItemId: string | null;
  isRunning: boolean;
  concurrency: number;
  onConcurrencyChange: (val: number) => void;
  onStartBatch: () => void;
  onEditItem: (id: string) => void;
  onRetrySingle: (id: string) => void;
}

type QueueFilter = 'all' | 'completed' | 'failed' | 'pending';

export function BatchOCRQueue({
  items,
  selectedItemId,
  isRunning,
  concurrency,
  onConcurrencyChange,
  onStartBatch,
  onEditItem,
  onRetrySingle,
}: BatchOCRQueueProps) {
  const [filter, setFilter] = useState<QueueFilter>('all');

  const counts = useMemo(() => {
    let completed = 0;
    let failed = 0;
    let pending = 0;
    for (const item of items) {
      if (item.status === 'completed') completed++;
      else if (item.status === 'failed' || item.status === 'cancelled') failed++;
      else pending++;
    }
    return { all: items.length, completed, failed, pending };
  }, [items]);

  const filteredItems = useMemo(() => {
    if (filter === 'all') return items;
    if (filter === 'completed') return items.filter((i) => i.status === 'completed');
    if (filter === 'failed')
      return items.filter((i) => i.status === 'failed' || i.status === 'cancelled');
    return items.filter(
      (i) =>
        i.status === 'pending' ||
        i.status === 'preprocessing' ||
        i.status === 'recognizing'
    );
  }, [items, filter]);

  if (items.length === 0) return null;

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl bg-white/95 dark:bg-[#121719] p-4 shadow-[0_6px_22px_rgba(20,24,26,0.05)] dark:shadow-[0_12px_30px_rgba(0,0,0,0.34)]">
        <div className="flex flex-wrap items-center gap-1 rounded-lg bg-[#FAF7F0] dark:bg-[#0A0D0E] p-1">
          {(
            [
              { id: 'all', label: `All (${counts.all})` },
              { id: 'completed', label: `Completed (${counts.completed})` },
              { id: 'failed', label: `Failed (${counts.failed})` },
              { id: 'pending', label: `Pending (${counts.pending})` },
            ] as const
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setFilter(tab.id)}
              className={`rounded-md px-3 py-1 text-xs font-medium whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
                filter === tab.id
                  ? 'bg-[#121719] text-[#F5F0E6] dark:bg-[#D4AF37] dark:text-[#0A0D0E]'
                  : 'text-[#4B463D] dark:text-[#B5AFA4] hover:text-[#14181A] dark:hover:text-[#F5F0E6]'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <label className="flex items-center gap-2 text-xs text-[#4B463D] dark:text-[#B5AFA4]">
            <span className="whitespace-nowrap">Parallel workers:</span>
            <select
              disabled={isRunning}
              value={concurrency}
              onChange={(e) => onConcurrencyChange(Number(e.target.value))}
              className="rounded-md border border-[#D8CEB8]/70 dark:border-[#D4AF37]/20 bg-[#FAF7F0] dark:bg-[#0A0D0E] px-2.5 py-1.5 text-xs font-mono text-[#14181A] dark:text-[#F5F0E6]"
            >
              <option value={1}>1 (Low RAM)</option>
              <option value={2}>2 (Balanced)</option>
              <option value={3}>3 (Fast)</option>
            </select>
          </label>

          <button
            type="button"
            disabled={isRunning || items.length === 0}
            onClick={onStartBatch}
            className="inline-flex items-center gap-2 rounded-md bg-[#121719] dark:bg-[#D4AF37] px-4 py-2 text-xs font-medium text-[#F5F0E6] dark:text-[#0A0D0E] hover:bg-[#1E2528] dark:hover:bg-[#E2C05B] disabled:opacity-50 whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Play className="h-3.5 w-3.5" />
            <span>
              {isRunning
                ? 'Processing Batch...'
                : counts.completed === items.length
                  ? 'Re-run All Images'
                  : `Start Batch OCR (${items.length})`}
            </span>
          </button>
        </div>
      </div>

      <div className="space-y-3">
        {filteredItems.map((item) => {
          const originalIdx = items.findIndex((x) => x.id === item.id);
          return (
            <OCRResultCard
              key={item.id}
              item={item}
              index={originalIdx}
              isSelected={selectedItemId === item.id}
              onEdit={onEditItem}
              onRetryWithPreprocessing={onRetrySingle}
            />
          );
        })}
      </div>
    </div>
  );
}
