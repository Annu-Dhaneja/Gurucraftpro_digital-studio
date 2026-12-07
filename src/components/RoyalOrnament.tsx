export function RoyalCornerFlourishes({
  subtle = false,
}: {
  subtle?: boolean;
}) {
  const strokeClass = subtle
    ? 'text-[#C89D54]/30 dark:text-[#D4AF37]/30'
    : 'text-[#C89D54]/50 dark:text-[#D4AF37]/48';

  const cornerSvg = (
    <svg
      width="32"
      height="32"
      viewBox="0 0 32 32"
      fill="none"
      aria-hidden="true"
      className="h-7 w-7 sm:h-8 sm:w-8"
    >
      <path
        d="M2 30V9C2 5.134 5.134 2 9 2H30"
        stroke="currentColor"
        strokeWidth="1.25"
        strokeLinecap="round"
      />
      <path
        d="M7 22V11C7 8.791 8.791 7 11 7H22"
        stroke="currentColor"
        strokeWidth="0.9"
        strokeLinecap="round"
        opacity="0.7"
      />
      <circle cx="7" cy="7" r="1.5" fill="currentColor" opacity="0.85" />
    </svg>
  );

  return (
    <div
      aria-hidden="true"
      className={`pointer-events-none select-none ${strokeClass}`}
    >
      <div className="absolute left-3 top-3">{cornerSvg}</div>
      <div className="absolute right-3 top-3 rotate-90">{cornerSvg}</div>
      <div className="absolute bottom-3 right-3 rotate-180">{cornerSvg}</div>
      <div className="absolute bottom-3 left-3 -rotate-90">{cornerSvg}</div>
    </div>
  );
}
