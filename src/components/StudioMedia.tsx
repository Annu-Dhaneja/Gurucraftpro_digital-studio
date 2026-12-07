import { useState } from 'react';
import { BookOpen } from 'lucide-react';

interface StudioMediaProps {
  src: string | null | undefined;
  alt: string;
  title?: string;
  subtitle?: string;
  className?: string;
  aspectClass?: string;
  isPlaceholder?: boolean;
  loading?: 'lazy' | 'eager';
}

export function StudioMedia({
  src,
  alt,
  title,
  subtitle,
  className = '',
  aspectClass = 'aspect-[4/3]',
  isPlaceholder = false,
  loading = 'lazy',
}: StudioMediaProps) {
  const [errored, setErrored] = useState(false);

  if (!src || errored || isPlaceholder) {
    return (
      <div
        className={`relative flex flex-col items-center justify-center overflow-hidden bg-[#EFE9DA] dark:bg-[#171D20] border border-[#E5DEC9] dark:border-[#D4AF37]/20 text-center px-6 py-8 ${aspectClass} ${className}`}
      >
        <div className="mb-3 flex h-11 w-11 items-center justify-center rounded-full border border-[#D4AF37]/50 bg-[#FAF7F0] dark:bg-[#0A0D0E] text-[#8E6822] dark:text-[#D4AF37]">
          <BookOpen className="h-5 w-5" />
        </div>
        <p className="font-display text-lg font-semibold text-[#14181A] dark:text-[#F5F0E6] text-balance">
          {title || alt}
        </p>
        <p className="mt-1 text-xs text-[#6E685D] dark:text-[#B5AFA4]">
          {isPlaceholder
            ? 'Studio Preview Placeholder · Portfolio Upload Pending'
            : subtitle || 'Gurucraftpro Studio Specification'}
        </p>
      </div>
    );
  }

  return (
    <div className={`relative overflow-hidden bg-[#EFE9DA] dark:bg-[#171D20] ${aspectClass} ${className}`}>
      <img
        src={src}
        alt={alt}
        loading={loading}
        referrerPolicy="no-referrer"
        onError={() => setErrored(true)}
        className="h-full w-full object-cover"
      />
    </div>
  );
}
