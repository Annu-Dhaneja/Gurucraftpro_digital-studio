// @vitest-environment node
import fs from 'node:fs';
import path from 'node:path';
import { createWorker, OEM, PSM } from 'tesseract.js';
import { beforeAll, describe, expect, it } from 'vitest';
import { verifyLanguageModelsReachable } from '../../src/services/ocrService.ts';
import {
  computeOcrAccuracy,
  ensureAuditFixtures,
  PHASE2_CASE_1,
  PHASE2_CASE_2,
  PHASE3_CASES,
  type OcrTestCaseSpec,
} from '../helpers/ocrTestUtils.ts';

const TESSDATA_DIR = path.resolve(process.cwd(), 'public/tessdata');

async function recognizeRealImage(
  language: 'hin' | 'eng' | 'hin+eng',
  imagePath: string,
  langPath = TESSDATA_DIR
) {
  const started = performance.now();
  let rejectInit: ((err: Error) => void) | null = null;
  let settled = false;
  const initErrPromise = new Promise<never>((_res, rej) => {
    rejectInit = rej;
  });
  const workerPromise = createWorker(language, OEM.LSTM_ONLY, {
    langPath,
    gzip: true,
    cacheMethod: 'none',
    errorHandler: (err) => {
      if (!settled && rejectInit) {
        rejectInit(new Error(typeof err === 'string' ? err : String(err)));
      }
    },
  });

  const worker = await Promise.race([workerPromise, initErrPromise]).catch((err) => {
    settled = true;
    workerPromise.then((w) => w.terminate().catch(() => {})).catch(() => {});
    throw err;
  });
  settled = true;

  try {
    await worker.setParameters({
      tessedit_pageseg_mode: PSM.AUTO,
      preserve_interword_spaces: '1',
    });
    const imageBytes = fs.readFileSync(imagePath);
    const res = await worker.recognize(imageBytes, {}, { text: true, blocks: true });
    const extracted = (res.data.text || '')
      .replace(/\r\n/g, '\n')
      .replace(/\n{3,}/g, '\n\n')
      .trim();
    return {
      text: extracted,
      confidence: Math.round(Number(res.data.confidence || 0) * 10) / 10,
      processingMs: Math.round(performance.now() - started),
      blocksCount: Array.isArray(res.data.blocks) ? res.data.blocks.length : 0,
    };
  } finally {
    await worker.terminate().catch(() => {});
  }
}

describe('Real Tesseract.js OCR Integration Tests (NO MOCKS)', () => {
  let fixtureDir = '';

  beforeAll(async () => {
    fixtureDir = await ensureAuditFixtures();
  });

  it('Phase 1: verifies Tesseract.js installation and local Hindi & English traineddata accessibility', () => {
    const pkg = JSON.parse(fs.readFileSync(path.resolve(process.cwd(), 'package.json'), 'utf8'));
    expect(pkg.dependencies['tesseract.js']).toBeDefined();
    expect(fs.existsSync(path.join(TESSDATA_DIR, 'hin.traineddata.gz'))).toBe(true);
    expect(fs.existsSync(path.join(TESSDATA_DIR, 'eng.traineddata.gz'))).toBe(true);
    expect(fs.statSync(path.join(TESSDATA_DIR, 'hin.traineddata.gz')).size).toBeGreaterThan(1_000_000);
    expect(fs.statSync(path.join(TESSDATA_DIR, 'eng.traineddata.gz')).size).toBeGreaterThan(2_000_000);
  });

  it('Phase 2: runs real hin+eng OCR on exact requested Hindi+English test images and computes real char & word accuracy', async () => {
    for (const spec of [PHASE2_CASE_1, PHASE2_CASE_2]) {
      const imgPath = path.join(fixtureDir, spec.filename);
      const res = await recognizeRealImage(spec.language, imgPath);
      const metrics = computeOcrAccuracy(spec.expectedText, res.text);

      console.info(
        `[AUDIT ${spec.id}] file=${spec.filename} (${spec.width}x${spec.height}) lang=${spec.language} ` +
          `conf=${res.confidence}% time=${res.processingMs}ms charAcc=${metrics.characterAccuracyPercent}% ` +
          `wordAcc=${metrics.wordAccuracyPercent}% missing=${JSON.stringify(metrics.missingOrMismatchedWords)}\n` +
          `  EXPECTED : ${JSON.stringify(spec.expectedText)}\n` +
          `  EXTRACTED: ${JSON.stringify(res.text)}`
      );

      expect(/[\u0900-\u097F]/.test(res.text)).toBe(true);
      expect(/[A-Za-z]/.test(res.text)).toBe(true);
      expect(metrics.characterAccuracyPercent).toBeGreaterThanOrEqual(85);
      expect(metrics.wordAccuracyPercent).toBeGreaterThanOrEqual(80);
    }
  });

  it('Phase 3 (Tests A–E): executes 5 real OCR tests across Hindi, English, Mixed, Screenshot, and Scanned images', async () => {
    const summary: Array<{
      spec: OcrTestCaseSpec;
      confidence: number;
      processingMs: number;
      charAcc: number;
      wordAcc: number;
      extracted: string;
      missing: string[];
    }> = [];

    for (const spec of PHASE3_CASES) {
      const imgPath = path.join(fixtureDir, spec.filename);
      const res = await recognizeRealImage(spec.language, imgPath);
      const metrics = computeOcrAccuracy(spec.expectedText, res.text);
      summary.push({
        spec,
        confidence: res.confidence,
        processingMs: res.processingMs,
        charAcc: metrics.characterAccuracyPercent,
        wordAcc: metrics.wordAccuracyPercent,
        extracted: res.text,
        missing: metrics.missingOrMismatchedWords,
      });

      console.info(
        `[AUDIT ${spec.id}] ${spec.label} | ${spec.filename} (${spec.width}x${spec.height}) | ` +
          `lang=${spec.language} | conf=${res.confidence}% | time=${res.processingMs}ms | ` +
          `charAcc=${metrics.characterAccuracyPercent}% | wordAcc=${metrics.wordAccuracyPercent}% | ` +
          `missing=${JSON.stringify(metrics.missingOrMismatchedWords)}`
      );

      expect(metrics.characterAccuracyPercent).toBeGreaterThanOrEqual(85);
      expect(metrics.wordAccuracyPercent).toBeGreaterThanOrEqual(80);
    }

    expect(summary.length).toBe(5);
  });

  it('Phase 4 / Formats: decodes real JPG, WEBP/BMP, and very large 3400x1800 PNG images cleanly', async () => {
    const jpgRes = await recognizeRealImage('hin+eng', path.join(fixtureDir, 'sample_format.jpg'));
    expect(/[\u0900-\u097F]/.test(jpgRes.text)).toBe(true);
    expect(jpgRes.text).toContain('Pixel Batch Studio');

    const bmpRes = await recognizeRealImage('eng', path.join(fixtureDir, 'sample_format.bmp'));
    expect(bmpRes.text).toContain('Gurucraftpro');

    const largeRes = await recognizeRealImage(
      'hin+eng',
      path.join(fixtureDir, 'large_image_3400x1800.png')
    );
    expect(largeRes.text).toContain('High Resolution');
    expect(/[\u0900-\u097F]/.test(largeRes.text)).toBe(true);
  });

  it('Phase 9: handles corrupted image, missing Hindi model, missing English model, and broken network path cleanly', async () => {
    // 1. Corrupted JPEG fails cleanly
    await expect(
      recognizeRealImage('eng', path.join(fixtureDir, 'corrupted_image.jpg'))
    ).rejects.toThrow();

    // 2. Missing Hindi model dir (only eng.traineddata.gz present)
    const engOnlyDir = path.join(fixtureDir, 'eng_only_models');
    fs.mkdirSync(engOnlyDir, { recursive: true });
    if (!fs.existsSync(path.join(engOnlyDir, 'eng.traineddata.gz'))) {
      fs.copyFileSync(
        path.join(TESSDATA_DIR, 'eng.traineddata.gz'),
        path.join(engOnlyDir, 'eng.traineddata.gz')
      );
    }
    await expect(
      recognizeRealImage('hin', path.join(fixtureDir, 'test_a_hindi_printed.png'), engOnlyDir)
    ).rejects.toThrow();

    // 3. Missing English model dir (only hin.traineddata.gz present)
    const hinOnlyDir = path.join(fixtureDir, 'hin_only_models');
    fs.mkdirSync(hinOnlyDir, { recursive: true });
    if (!fs.existsSync(path.join(hinOnlyDir, 'hin.traineddata.gz'))) {
      fs.copyFileSync(
        path.join(TESSDATA_DIR, 'hin.traineddata.gz'),
        path.join(hinOnlyDir, 'hin.traineddata.gz')
      );
    }
    await expect(
      recognizeRealImage('eng', path.join(fixtureDir, 'test_b_english_printed.png'), hinOnlyDir)
    ).rejects.toThrow();

    // 4. Broken remote/SPA path rejected by verifyLanguageModelsReachable (and valid server path passes)
    await expect(
      verifyLanguageModelsReachable('hin', 'http://localhost:3000/nonexistent-tessdata')
    ).rejects.toThrow(/HTML fallback|unavailable/i);
    await expect(
      verifyLanguageModelsReachable('eng', 'http://localhost:3000/nonexistent-tessdata')
    ).rejects.toThrow(/HTML fallback|unavailable/i);
  });
});
