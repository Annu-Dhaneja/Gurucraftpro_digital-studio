import type { CropRegion, PreprocessOptions } from './ocrTypes.ts';

export interface PreprocessedResult {
  blob: Blob;
  previewUrl: string;
  width: number;
  height: number;
  appliedSkewDeg: number;
  stepsApplied: string[];
}

export function revokeObjectUrlSafe(url: string | null | undefined): void {
  if (url && url.startsWith('blob:')) {
    try {
      URL.revokeObjectURL(url);
    } catch {
      // ignore revocation errors
    }
  }
}

/**
 * Parse EXIF orientation tag (0x0112) from JPEG binary buffer without external dependencies.
 */
async function readExifOrientation(file: Blob): Promise<number> {
  try {
    const slice = file.slice(0, 65536);
    const buffer = await slice.arrayBuffer();
    const view = new DataView(buffer);
    if (view.byteLength < 12 || view.getUint16(0, false) !== 0xffd8) {
      return 1;
    }
    let offset = 2;
    while (offset + 4 < view.byteLength) {
      const marker = view.getUint16(offset, false);
      offset += 2;
      if (marker === 0xffe1) {
        if (offset + 8 > view.byteLength) return 1;
        if (view.getUint32(offset + 2, false) !== 0x45786966) {
          return 1;
        }
        const tiffStart = offset + 8;
        if (tiffStart + 8 > view.byteLength) return 1;
        const little = view.getUint16(tiffStart, false) === 0x4949;
        const firstIfdOffset = view.getUint32(tiffStart + 4, little);
        const ifdStart = tiffStart + firstIfdOffset;
        if (ifdStart + 2 > view.byteLength) return 1;
        const entries = view.getUint16(ifdStart, little);
        for (let i = 0; i < entries; i++) {
          const entryOffset = ifdStart + 2 + i * 12;
          if (entryOffset + 12 > view.byteLength) break;
          if (view.getUint16(entryOffset, little) === 0x0112) {
            return view.getUint16(entryOffset + 8, little) || 1;
          }
        }
        return 1;
      } else if ((marker & 0xff00) !== 0xff00) {
        break;
      } else {
        if (offset + 2 > view.byteLength) break;
        const length = view.getUint16(offset, false);
        if (length < 2) break;
        offset += length;
      }
    }
    return 1;
  } catch {
    return 1;
  }
}

export async function decodeImageFromBlob(blob: Blob): Promise<{
  image: HTMLImageElement;
  width: number;
  height: number;
  cleanup: () => void;
}> {
  const objectUrl = URL.createObjectURL(blob);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error('Image file could not be decoded. The file may be corrupted or unsupported.'));
      el.src = objectUrl;
    });
    if (!img.naturalWidth || !img.naturalHeight) {
      throw new Error('Decoded image has zero dimensions.');
    }
    return {
      image: img,
      width: img.naturalWidth,
      height: img.naturalHeight,
      cleanup: () => URL.revokeObjectURL(objectUrl),
    };
  } catch (err) {
    URL.revokeObjectURL(objectUrl);
    throw err;
  }
}

function drawWithOrientation(
  img: HTMLImageElement,
  orientation: number
): HTMLCanvasElement {
  const w = img.naturalWidth;
  const h = img.naturalHeight;
  const canvas = document.createElement('canvas');
  const swapped = orientation >= 5 && orientation <= 8;
  canvas.width = swapped ? h : w;
  canvas.height = swapped ? w : h;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Unable to initialize 2D canvas context.');

  switch (orientation) {
    case 2:
      ctx.transform(-1, 0, 0, 1, w, 0);
      break;
    case 3:
      ctx.transform(-1, 0, 0, -1, w, h);
      break;
    case 4:
      ctx.transform(1, 0, 0, -1, 0, h);
      break;
    case 5:
      ctx.transform(0, 1, 1, 0, 0, 0);
      break;
    case 6:
      ctx.transform(0, 1, -1, 0, h, 0);
      break;
    case 7:
      ctx.transform(0, -1, -1, 0, h, w);
      break;
    case 8:
      ctx.transform(0, -1, 1, 0, 0, w);
      break;
    default:
      break;
  }
  ctx.drawImage(img, 0, 0);
  return canvas;
}

function applyCrop(
  source: HTMLCanvasElement,
  crop: CropRegion
): HTMLCanvasElement {
  const sx = Math.max(0, Math.round(crop.x * source.width));
  const sy = Math.max(0, Math.round(crop.y * source.height));
  const sw = Math.max(16, Math.min(source.width - sx, Math.round(crop.width * source.width)));
  const sh = Math.max(16, Math.min(source.height - sy, Math.round(crop.height * source.height)));
  const out = document.createElement('canvas');
  out.width = sw;
  out.height = sh;
  const ctx = out.getContext('2d');
  if (!ctx) throw new Error('Unable to create cropped canvas.');
  ctx.drawImage(source, sx, sy, sw, sh, 0, 0, sw, sh);
  return out;
}

function resizeCanvasForOcr(source: HTMLCanvasElement): HTMLCanvasElement {
  const maxCurrent = Math.max(source.width, source.height);
  const minCurrent = Math.min(source.width, source.height);
  let scale = 1;
  // Upscale small screenshots/snippets for higher Devanagari matra fidelity
  if (maxCurrent < 1200 && minCurrent > 0) {
    scale = Math.min(2.2, 1600 / maxCurrent);
  } else if (maxCurrent > 2600) {
    // Downscale oversized 12MP+ photos to stay well within WASM/browser memory across 50-image batches
    scale = 2400 / maxCurrent;
  }
  if (Math.abs(scale - 1) < 0.05) return source;
  const out = document.createElement('canvas');
  out.width = Math.max(1, Math.round(source.width * scale));
  out.height = Math.max(1, Math.round(source.height * scale));
  const ctx = out.getContext('2d');
  if (!ctx) return source;
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(source, 0, 0, out.width, out.height);
  return out;
}

function applyDenoiseGray(
  gray: Uint8ClampedArray,
  width: number,
  height: number
): Uint8ClampedArray {
  const out = new Uint8ClampedArray(gray.length);
  const windowVals = new Uint8Array(9);
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      if (x === 0 || y === 0 || x === width - 1 || y === height - 1) {
        out[y * width + x] = gray[y * width + x];
        continue;
      }
      let k = 0;
      for (let dy = -1; dy <= 1; dy++) {
        for (let dx = -1; dx <= 1; dx++) {
          windowVals[k++] = gray[(y + dy) * width + (x + dx)];
        }
      }
      windowVals.sort();
      out[y * width + x] = windowVals[4];
    }
  }
  return out;
}

function applySharpenGray(
  gray: Uint8ClampedArray,
  width: number,
  height: number
): Uint8ClampedArray {
  const out = new Uint8ClampedArray(gray.length);
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      if (x === 0 || y === 0 || x === width - 1 || y === height - 1) {
        out[y * width + x] = gray[y * width + x];
        continue;
      }
      const c = gray[y * width + x];
      const top = gray[(y - 1) * width + x];
      const bot = gray[(y + 1) * width + x];
      const left = gray[y * width + (x - 1)];
      const right = gray[y * width + (x + 1)];
      // Subtle unsharp blend to keep Devanagari shirorekha continuous without ringing
      const sharp = 5 * c - top - bot - left - right;
      const blended = Math.round(c * 0.65 + sharp * 0.35);
      out[y * width + x] = blended < 0 ? 0 : blended > 255 ? 255 : blended;
    }
  }
  return out;
}

function computeOtsuThreshold(gray: Uint8ClampedArray): number {
  const hist = new Int32Array(256);
  for (let i = 0; i < gray.length; i++) {
    hist[gray[i]]++;
  }
  const total = gray.length;
  let sum = 0;
  for (let t = 0; t < 256; t++) sum += t * hist[t];

  let sumB = 0;
  let wB = 0;
  let maxVar = -1;
  let bestThreshold = 128;

  for (let t = 0; t < 256; t++) {
    wB += hist[t];
    if (wB === 0) continue;
    const wF = total - wB;
    if (wF === 0) break;
    sumB += t * hist[t];
    const mB = sumB / wB;
    const mF = (sum - sumB) / wF;
    const betweenVar = wB * wF * (mB - mF) * (mB - mF);
    if (betweenVar > maxVar) {
      maxVar = betweenVar;
      bestThreshold = t;
    }
  }
  return bestThreshold;
}

/**
 * Projection-profile skew angle detection (-8 deg to +8 deg in 0.5 deg steps)
 * computed on a lightweight downsampled binary mask so it finishes in < 25ms.
 */
function estimateAndDeskewCanvas(source: HTMLCanvasElement): {
  canvas: HTMLCanvasElement;
  skewDeg: number;
} {
  const sampleMax = 320;
  const scale = Math.min(1, sampleMax / Math.max(source.width, source.height));
  const sw = Math.max(40, Math.round(source.width * scale));
  const sh = Math.max(40, Math.round(source.height * scale));
  const probe = document.createElement('canvas');
  probe.width = sw;
  probe.height = sh;
  const pctx = probe.getContext('2d');
  if (!pctx) return { canvas: source, skewDeg: 0 };
  pctx.drawImage(source, 0, 0, sw, sh);
  const { data } = pctx.getImageData(0, 0, sw, sh);

  // Build ink binary mask (dark pixels = 1)
  const ink = new Uint8Array(sw * sh);
  let totalLuminance = 0;
  for (let i = 0; i < sw * sh; i++) {
    const l = 0.299 * data[i * 4] + 0.587 * data[i * 4 + 1] + 0.114 * data[i * 4 + 2];
    totalLuminance += l;
    ink[i] = l < 165 ? 1 : 0;
  }
  const avgLum = totalLuminance / (sw * sh);
  // If image is dark mode (white text on dark background), invert threshold detection
  if (avgLum < 100) {
    for (let i = 0; i < sw * sh; i++) {
      const l = 0.299 * data[i * 4] + 0.587 * data[i * 4 + 1] + 0.114 * data[i * 4 + 2];
      ink[i] = l > 140 ? 1 : 0;
    }
  }

  let bestAngle = 0;
  let bestScore = -1;
  const rowSums = new Float64Array(sh);
  const cx = sw / 2;
  const cy = sh / 2;

  for (let deg = -8; deg <= 8; deg += 0.5) {
    const rad = (deg * Math.PI) / 180;
    const sinA = Math.sin(rad);
    const cosA = Math.cos(rad);
    rowSums.fill(0);
    for (let y = 0; y < sh; y += 2) {
      for (let x = 0; x < sw; x += 2) {
        if (!ink[y * sw + x]) continue;
        const ry = Math.round(-(x - cx) * sinA + (y - cy) * cosA + cy);
        if (ry >= 0 && ry < sh) {
          rowSums[ry] += 1;
        }
      }
    }
    let score = 0;
    for (let r = 0; r < sh; r++) {
      score += rowSums[r] * rowSums[r];
    }
    if (score > bestScore) {
      bestScore = score;
      bestAngle = deg;
    }
  }

  if (Math.abs(bestAngle) < 0.75) {
    return { canvas: source, skewDeg: 0 };
  }

  const out = document.createElement('canvas');
  out.width = source.width;
  out.height = source.height;
  const ctx = out.getContext('2d');
  if (!ctx) return { canvas: source, skewDeg: 0 };
  ctx.fillStyle = avgLum < 100 ? '#080B18' : '#FFFFFF';
  ctx.fillRect(0, 0, out.width, out.height);
  ctx.translate(out.width / 2, out.height / 2);
  ctx.rotate((-bestAngle * Math.PI) / 180);
  ctx.drawImage(source, -source.width / 2, -source.height / 2);
  return { canvas: out, skewDeg: -bestAngle };
}

/**
 * Generates an enhanced preprocessed copy of an image file without mutating the original uploaded file.
 */
export async function preprocessImageForOcr(
  file: File | Blob,
  options: PreprocessOptions
): Promise<PreprocessedResult> {
  const stepsApplied: string[] = [];
  const { image, cleanup } = await decodeImageFromBlob(file);

  try {
    const orientation = options.autoOrient ? await readExifOrientation(file) : 1;
    let working = drawWithOrientation(image, orientation);
    if (orientation > 1) {
      stepsApplied.push(`Auto-oriented (EXIF ${orientation})`);
    }

    if (options.cropRegion) {
      const { x, y, width, height } = options.cropRegion;
      if (width > 0.02 && height > 0.02 && (x > 0.005 || y > 0.005 || width < 0.99 || height < 0.99)) {
        working = applyCrop(working, options.cropRegion);
        stepsApplied.push('Cropped selected region');
      }
    }

    if (!options.enabled) {
      const passthroughBlob = await new Promise<Blob>((resolve, reject) => {
        working.toBlob(
          (b) => (b ? resolve(b) : reject(new Error('Failed to encode image canvas.'))),
          'image/png'
        );
      });
      return {
        blob: passthroughBlob,
        previewUrl: URL.createObjectURL(passthroughBlob),
        width: working.width,
        height: working.height,
        appliedSkewDeg: 0,
        stepsApplied: stepsApplied.length ? stepsApplied : ['Original (Preprocessing Disabled)'],
      };
    }

    if (options.resizeForOcr) {
      const beforeW = working.width;
      working = resizeCanvasForOcr(working);
      if (working.width !== beforeW) {
        stepsApplied.push(`Resized (${beforeW}px -> ${working.width}px)`);
      }
    }

    let appliedSkewDeg = 0;
    if (options.deskew) {
      const deskewRes = estimateAndDeskewCanvas(working);
      working = deskewRes.canvas;
      appliedSkewDeg = deskewRes.skewDeg;
      if (appliedSkewDeg !== 0) {
        stepsApplied.push(`Deskewed (${appliedSkewDeg.toFixed(1)}°)`);
      }
    }

    const ctx = working.getContext('2d');
    if (!ctx) throw new Error('Unable to access 2D pixel buffer.');
    const imgData = ctx.getImageData(0, 0, working.width, working.height);
    const px = imgData.data;
    const totalPixels = working.width * working.height;

    const brightnessOffset = (options.brightness / 100) * 255;
    const contrastFactor =
      (259 * (options.contrast * 2.2 + 255)) / (255 * (259 - options.contrast * 2.2));

    if (options.grayscale || options.thresholdEnabled || options.denoise || options.sharpen) {
      let gray: Uint8ClampedArray = new Uint8ClampedArray(totalPixels);
      for (let i = 0; i < totalPixels; i++) {
        const idx = i * 4;
        let lum = 0.299 * px[idx] + 0.587 * px[idx + 1] + 0.114 * px[idx + 2];
        lum = contrastFactor * (lum - 128) + 128 + brightnessOffset;
        gray[i] = lum < 0 ? 0 : lum > 255 ? 255 : Math.round(lum);
      }
      if (options.grayscale) stepsApplied.push('Grayscale');
      if (options.brightness !== 0 || options.contrast !== 0) stepsApplied.push('Tone & Contrast');

      if (options.denoise) {
        gray = applyDenoiseGray(gray, working.width, working.height);
        stepsApplied.push('Noise Reduction');
      }

      if (options.sharpen) {
        gray = applySharpenGray(gray, working.width, working.height);
        stepsApplied.push('Edge Sharpening');
      }

      if (options.thresholdEnabled) {
        const threshold =
          options.thresholdLevel !== null ? options.thresholdLevel : computeOtsuThreshold(gray);
        for (let i = 0; i < totalPixels; i++) {
          gray[i] = gray[i] >= threshold ? 255 : 0;
        }
        stepsApplied.push(`Threshold (${threshold})`);
      }

      for (let i = 0; i < totalPixels; i++) {
        const idx = i * 4;
        const v = gray[i];
        px[idx] = v;
        px[idx + 1] = v;
        px[idx + 2] = v;
        px[idx + 3] = 255;
      }
      ctx.putImageData(imgData, 0, 0);
    } else if (options.brightness !== 0 || options.contrast !== 0) {
      for (let i = 0; i < totalPixels; i++) {
        const idx = i * 4;
        for (let c = 0; c < 3; c++) {
          const v = contrastFactor * (px[idx + c] - 128) + 128 + brightnessOffset;
          px[idx + c] = v < 0 ? 0 : v > 255 ? 255 : Math.round(v);
        }
      }
      ctx.putImageData(imgData, 0, 0);
      stepsApplied.push('Tone & Contrast');
    }

    const outBlob = await new Promise<Blob>((resolve, reject) => {
      working.toBlob(
        (b) => (b ? resolve(b) : reject(new Error('Failed to encode preprocessed OCR PNG.'))),
        'image/png'
      );
    });

    return {
      blob: outBlob,
      previewUrl: URL.createObjectURL(outBlob),
      width: working.width,
      height: working.height,
      appliedSkewDeg,
      stepsApplied: stepsApplied.length ? stepsApplied : ['Standardized PNG'],
    };
  } finally {
    cleanup();
  }
}
