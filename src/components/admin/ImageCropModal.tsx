import { useEffect, useRef, useState } from 'react';
import { Check, Crop, RotateCcw, X } from 'lucide-react';

interface ImageCropModalProps {
  file: File | null;
  onCancel: () => void;
  onConfirm: (croppedFile: File) => void;
}

type AspectPreset = 'free' | '16:9' | '4:3' | '1:1';

const ASPECT_RATIOS: Record<AspectPreset, number | null> = {
  free: null,
  '16:9': 16 / 9,
  '4:3': 4 / 3,
  '1:1': 1,
};

export function ImageCropModal({ file, onCancel, onConfirm }: ImageCropModalProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const imgRef = useRef<HTMLImageElement | null>(null);
  const dragRef = useRef<{ active: boolean; startX: number; startY: number; origX: number; origY: number }>({
    active: false,
    startX: 0,
    startY: 0,
    origX: 0,
    origY: 0,
  });

  const [imgLoaded, setImgLoaded] = useState(false);
  const [naturalSize, setNaturalSize] = useState({ width: 0, height: 0 });
  const [aspect, setAspect] = useState<AspectPreset>('free');
  const [zoom, setZoom] = useState(1);
  const [panX, setPanX] = useState(0);
  const [panY, setPanY] = useState(0);
  const [exporting, setExporting] = useState(false);

  useEffect(() => {
    if (!file) return;
    setImgLoaded(false);
    setZoom(1);
    setPanX(0);
    setPanY(0);
    setAspect('free');

    const objectUrl = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      imgRef.current = img;
      setNaturalSize({ width: img.naturalWidth, height: img.naturalHeight });
      setImgLoaded(true);
    };
    img.src = objectUrl;
    return () => {
      URL.revokeObjectURL(objectUrl);
    };
  }, [file]);

  const computeCropDims = (natW: number, natH: number, preset: AspectPreset, z: number) => {
    const ratio = ASPECT_RATIOS[preset] ?? (natW > 0 && natH > 0 ? natW / natH : 1);
    let baseW = natW;
    let baseH = Math.round(baseW / ratio);
    if (baseH > natH) {
      baseH = natH;
      baseW = Math.round(baseH * ratio);
    }
    const cropW = Math.max(40, Math.round(baseW / z));
    const cropH = Math.max(40, Math.round(baseH / z));
    return { cropW, cropH };
  };

  useEffect(() => {
    if (!imgLoaded || !imgRef.current || !canvasRef.current) return;
    const canvas = canvasRef.current;
    const ctx = canvas.getContext('2d');
    const img = imgRef.current;
    if (!ctx) return;

    const { cropW, cropH } = computeCropDims(img.naturalWidth, img.naturalHeight, aspect, zoom);
    const maxOffsetX = Math.max(0, (img.naturalWidth - cropW) / 2);
    const maxOffsetY = Math.max(0, (img.naturalHeight - cropH) / 2);
    const sx = Math.max(0, Math.min(img.naturalWidth - cropW, (img.naturalWidth - cropW) / 2 - (panX / 100) * maxOffsetX));
    const sy = Math.max(0, Math.min(img.naturalHeight - cropH, (img.naturalHeight - cropH) / 2 - (panY / 100) * maxOffsetY));

    const previewMaxW = 640;
    const previewMaxH = 380;
    const scale = Math.min(previewMaxW / cropW, previewMaxH / cropH);
    canvas.width = Math.max(120, Math.round(cropW * scale));
    canvas.height = Math.max(120, Math.round(cropH * scale));

    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(img, sx, sy, cropW, cropH, 0, 0, canvas.width, canvas.height);

    // Subtle rule-of-thirds guides
    ctx.strokeStyle = 'rgba(212, 175, 55, 0.35)';
    ctx.lineWidth = 1;
    for (let i = 1; i <= 2; i++) {
      const gx = (canvas.width / 3) * i;
      const gy = (canvas.height / 3) * i;
      ctx.beginPath();
      ctx.moveTo(gx, 0);
      ctx.lineTo(gx, canvas.height);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(0, gy);
      ctx.lineTo(canvas.width, gy);
      ctx.stroke();
    }
  }, [imgLoaded, aspect, zoom, panX, panY]);

  if (!file) return null;

  const { cropW, cropH } = computeCropDims(naturalSize.width, naturalSize.height, aspect, zoom);

  const handleConfirmCrop = async () => {
    if (!imgRef.current) return;
    setExporting(true);
    try {
      const img = imgRef.current;
      const outCanvas = document.createElement('canvas');
      const maxDim = 2048;
      const scale = Math.min(1, maxDim / Math.max(cropW, cropH));
      outCanvas.width = Math.max(64, Math.round(cropW * scale));
      outCanvas.height = Math.max(64, Math.round(cropH * scale));

      const maxOffsetX = Math.max(0, (img.naturalWidth - cropW) / 2);
      const maxOffsetY = Math.max(0, (img.naturalHeight - cropH) / 2);
      const sx = Math.max(0, Math.min(img.naturalWidth - cropW, (img.naturalWidth - cropW) / 2 - (panX / 100) * maxOffsetX));
      const sy = Math.max(0, Math.min(img.naturalHeight - cropH, (img.naturalHeight - cropH) / 2 - (panY / 100) * maxOffsetY));

      const outCtx = outCanvas.getContext('2d');
      if (!outCtx) throw new Error('Canvas context unavailable.');
      outCtx.drawImage(img, sx, sy, cropW, cropH, 0, 0, outCanvas.width, outCanvas.height);

      const isPng = file.type === 'image/png';
      const targetMime = isPng ? 'image/png' : 'image/jpeg';
      const blob = await new Promise<Blob | null>((resolve) =>
        outCanvas.toBlob(resolve, targetMime, isPng ? undefined : 0.92)
      );
      if (!blob) throw new Error('Unable to render cropped image.');

      const ext = isPng ? '.png' : '.jpg';
      const baseName = file.name.replace(/\.[^.]+$/, '') || 'studio-asset';
      const outFile = new File([blob], `${baseName}-cropped${ext}`, { type: targetMime });
      onConfirm(outFile);
    } finally {
      setExporting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-sm p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Image Cropper"
    >
      <div className="w-full max-w-2xl rounded-xl border border-[#D4AF37]/30 bg-[#FAF7F0] dark:bg-[#121719] text-[#14181A] dark:text-[#F5F0E6] p-6 space-y-5 shadow-2xl">
        <div className="flex items-center justify-between border-b border-[#D8CEB8]/70 dark:border-[#D4AF37]/15 pb-3">
          <div className="flex items-center gap-2">
            <Crop className="h-4 w-4 text-[#8E6822] dark:text-[#D4AF37]" />
            <h3 className="font-display text-xl font-semibold">Studio Media Cropper</h3>
          </div>
          <button
            type="button"
            onClick={onCancel}
            aria-label="Close cropper"
            className="rounded-md p-1.5 hover:bg-[#EFE9DA] dark:hover:bg-[#171D20] cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
          <div className="flex flex-wrap items-center gap-1.5">
            {(['free', '16:9', '4:3', '1:1'] as const).map((preset) => (
              <button
                key={preset}
                type="button"
                onClick={() => setAspect(preset)}
                className={`rounded-md px-3 py-1.5 font-medium cursor-pointer ${
                  aspect === preset
                    ? 'bg-[#121719] text-[#F5F0E6] dark:bg-[#D4AF37] dark:text-[#0A0D0E]'
                    : 'bg-white dark:bg-[#0A0D0E] text-[#4B463D] dark:text-[#B5AFA4] border border-[#D8CEB8]/70 dark:border-[#D4AF37]/20'
                }`}
              >
                {preset === 'free' ? 'Original Ratio' : preset}
              </button>
            ))}
          </div>
          <span className="font-mono text-[#6E685D] dark:text-[#B5AFA4] tabular-nums">
            Output: {cropW} × {cropH}px
          </span>
        </div>

        <div className="flex items-center justify-center rounded-lg border border-[#D8CEB8]/70 dark:border-[#D4AF37]/20 bg-[#0A0D0E] p-3 min-h-[260px] select-none overflow-hidden">
          {!imgLoaded ? (
            <span className="text-xs text-[#B5AFA4]">Preparing preview canvas...</span>
          ) : (
            <canvas
              ref={canvasRef}
              onPointerDown={(e) => {
                dragRef.current = {
                  active: true,
                  startX: e.clientX,
                  startY: e.clientY,
                  origX: panX,
                  origY: panY,
                };
              }}
              onPointerMove={(e) => {
                if (!dragRef.current.active) return;
                const dx = e.clientX - dragRef.current.startX;
                const dy = e.clientY - dragRef.current.startY;
                setPanX(Math.max(-100, Math.min(100, Math.round(dragRef.current.origX + dx * 0.5))));
                setPanY(Math.max(-100, Math.min(100, Math.round(dragRef.current.origY + dy * 0.5))));
              }}
              onPointerUp={() => {
                dragRef.current.active = false;
              }}
              onPointerLeave={() => {
                dragRef.current.active = false;
              }}
              className="max-w-full rounded cursor-grab active:cursor-grabbing"
            />
          )}
        </div>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-3 text-xs">
          <label className="space-y-1">
            <span className="flex justify-between">
              <span>Zoom</span>
              <span className="font-mono tabular-nums">{zoom.toFixed(2)}×</span>
            </span>
            <input
              type="range"
              min={1}
              max={3}
              step={0.05}
              value={zoom}
              onChange={(e) => setZoom(Number(e.target.value))}
              className="w-full accent-[#C89D54] dark:accent-[#D4AF37]"
            />
          </label>
          <label className="space-y-1">
            <span className="flex justify-between">
              <span>Horizontal Pan</span>
              <span className="font-mono tabular-nums">{panX}%</span>
            </span>
            <input
              type="range"
              min={-100}
              max={100}
              step={1}
              value={panX}
              onChange={(e) => setPanX(Number(e.target.value))}
              className="w-full accent-[#C89D54] dark:accent-[#D4AF37]"
            />
          </label>
          <label className="space-y-1">
            <span className="flex justify-between">
              <span>Vertical Pan</span>
              <span className="font-mono tabular-nums">{panY}%</span>
            </span>
            <input
              type="range"
              min={-100}
              max={100}
              step={1}
              value={panY}
              onChange={(e) => setPanY(Number(e.target.value))}
              className="w-full accent-[#C89D54] dark:accent-[#D4AF37]"
            />
          </label>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-[#D8CEB8]/70 dark:border-[#D4AF37]/15">
          <button
            type="button"
            onClick={() => {
              setZoom(1);
              setPanX(0);
              setPanY(0);
              setAspect('free');
            }}
            className="inline-flex items-center gap-1.5 rounded-md border border-[#D8CEB8] dark:border-[#D4AF37]/25 px-3 py-2 text-xs font-medium cursor-pointer"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            <span>Reset Crop</span>
          </button>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onCancel}
              className="rounded-md border border-[#D8CEB8] dark:border-[#D4AF37]/25 px-4 py-2 text-xs font-medium cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="button"
              disabled={!imgLoaded || exporting}
              onClick={handleConfirmCrop}
              className="inline-flex items-center gap-1.5 rounded-md bg-[#121719] dark:bg-[#D4AF37] px-4 py-2 text-xs font-semibold text-[#F5F0E6] dark:text-[#0A0D0E] cursor-pointer disabled:opacity-50"
            >
              <Check className="h-3.5 w-3.5" />
              <span>{exporting ? 'Processing...' : 'Use Cropped Image'}</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
