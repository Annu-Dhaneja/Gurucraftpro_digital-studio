import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { chromium } from 'playwright';

export const FIXTURE_DIR = '/tmp/ocr_audit_fixtures';

export interface OcrTestCaseSpec {
  id: string;
  label: string;
  filename: string;
  language: 'hin' | 'eng' | 'hin+eng';
  width: number;
  height: number;
  expectedText: string;
  htmlBody: string;
  pageStyle?: string;
}

export const PHASE2_CASE_1: OcrTestCaseSpec = {
  id: 'phase2-case1',
  label: 'Phase 2 Image 1 (Hindi + English Sentence)',
  filename: 'phase2_sentence1.png',
  language: 'hin+eng',
  width: 1200,
  height: 360,
  expectedText:
    'नमस्ते! मेरा नाम अनु है। Welcome to Pixel Batch Studio. यह एक OCR Testing Tool है.',
  htmlBody: `
    <div>नमस्ते! मेरा नाम अनु है।</div>
    <div style="margin-top:12px;">Welcome to Pixel Batch Studio.</div>
    <div style="margin-top:12px;">यह एक OCR Testing Tool है.</div>
  `,
};

export const PHASE2_CASE_2: OcrTestCaseSpec = {
  id: 'phase2-case2',
  label: 'Phase 2 Image 2 (Date + Numbers + Mixed)',
  filename: 'phase2_sentence2.png',
  language: 'hin+eng',
  width: 1200,
  height: 360,
  expectedText:
    'आज की तारीख 30 नवंबर 2026 है।\nToday is Sunday.\nImage to Text Converter - 12345.',
  htmlBody: `
    <div>आज की तारीख 30 नवंबर 2026 है।</div>
    <div>Today is Sunday.</div>
    <div>Image to Text Converter - 12345.</div>
  `,
};

export const PHASE3_CASES: OcrTestCaseSpec[] = [
  {
    id: 'test-a',
    label: 'Test A: Hindi printed text',
    filename: 'test_a_hindi_printed.png',
    language: 'hin',
    width: 1150,
    height: 420,
    expectedText:
      'पुस्तक कला स्टूडियो आपका स्वागत करता है।\nहिंदी भाषा में स्पष्ट मुद्रित पाठ का परीक्षण।\nसभी अक्षर और मात्राएं सही दिखाई देनी चाहिए।',
    htmlBody: `
      <div>पुस्तक कला स्टूडियो आपका स्वागत करता है।</div>
      <div>हिंदी भाषा में स्पष्ट मुद्रित पाठ का परीक्षण।</div>
      <div>सभी अक्षर और मात्राएं सही दिखाई देनी चाहिए।</div>
    `,
  },
  {
    id: 'test-b',
    label: 'Test B: English printed text',
    filename: 'test_b_english_printed.png',
    language: 'eng',
    width: 1150,
    height: 400,
    expectedText:
      'Gurucraftpro Editorial Publishing Studio\nOrder Reference: BC-2026-8841\nTypography, Print Finishing, and Custom Book Covers.',
    htmlBody: `
      <div style="font-weight:700;">Gurucraftpro Editorial Publishing Studio</div>
      <div>Order Reference: BC-2026-8841</div>
      <div>Typography, Print Finishing, and Custom Book Covers.</div>
    `,
  },
  {
    id: 'test-c',
    label: 'Test C: Mixed Hindi-English text in same image',
    filename: 'test_c_mixed.png',
    language: 'hin+eng',
    width: 1220,
    height: 460,
    expectedText:
      'Pixel Batch Studio - Dual Language Test\nग्राहक का नाम: Rajesh Kumar Sharma\nशहर: जयपुर (Jaipur), Rajasthan - 302001\nयह दस्तावेज Hindi और English में लिखा गया है।',
    htmlBody: `
      <div style="font-weight:700;">Pixel Batch Studio - Dual Language Test</div>
      <div>ग्राहक का नाम: Rajesh Kumar Sharma</div>
      <div>शहर: जयपुर (Jaipur), Rajasthan - 302001</div>
      <div>यह दस्तावेज Hindi और English में लिखा गया है।</div>
    `,
  },
  {
    id: 'test-d',
    label: 'Test D: Screenshot with numbers, headings, paragraphs',
    filename: 'test_d_screenshot.png',
    language: 'hin+eng',
    width: 1240,
    height: 540,
    expectedText:
      'Invoice Summary #9042\nTotal Items: 25 | Amount: 4850 INR\nऑर्डर की स्थिति: Confirmed for Dispatch.\nकृपया 15 December 2026 तक डिलीवरी सुनिश्चित करें।',
    pageStyle: 'background:#f1f5f9;padding:36px;',
    htmlBody: `
      <div style="background:#ffffff;border:2px solid #cbd5e1;border-radius:10px;padding:32px;">
        <div style="font-size:38px;font-weight:700;margin-bottom:14px;">Invoice Summary #9042</div>
        <div>Total Items: 25 | Amount: 4850 INR</div>
        <div>ऑर्डर की स्थिति: Confirmed for Dispatch.</div>
        <div>कृपया 15 December 2026 तक डिलीवरी सुनिश्चित करें।</div>
      </div>
    `,
  },
  {
    id: 'test-e',
    label: 'Test E: Scanned multi-line document',
    filename: 'test_e_scanned.png',
    language: 'hin+eng',
    width: 1240,
    height: 580,
    expectedText:
      'Official Studio Verification Certificate\nDocument ID: DOC-7719-HIN\nप्रमाणीकरण: यह प्रति मूल दस्तावेज से मिलान करती है।\nAuthor Name: Anu Verma\nDate of Issue: 30 November 2026',
    pageStyle: 'background:#f5f0e4;padding:46px;',
    htmlBody: `
      <div style="background:#faf6ec;border:1px solid #d6cbb5;padding:34px;color:#1e1d1a;">
        <div style="font-weight:700;margin-bottom:10px;">Official Studio Verification Certificate</div>
        <div>Document ID: DOC-7719-HIN</div>
        <div>प्रमाणीकरण: यह प्रति मूल दस्तावेज से मिलान करती है।</div>
        <div>Author Name: Anu Verma</div>
        <div>Date of Issue: 30 November 2026</div>
      </div>
    `,
  },
];

export const ALL_OCR_CASES: OcrTestCaseSpec[] = [
  PHASE2_CASE_1,
  PHASE2_CASE_2,
  ...PHASE3_CASES,
];

function buildCaseHtml(spec: OcrTestCaseSpec): string {
  const outerStyle =
    spec.pageStyle || 'background:#ffffff;padding:44px;color:#000000;';
  return `<!doctype html>
<html lang="hi">
<head><meta charset="utf-8" /></head>
<body style="margin:0;${outerStyle}font-family:'Noto Sans Devanagari',Arial,sans-serif;font-size:34px;line-height:1.65;letter-spacing:0.01em;">
${spec.htmlBody}
</body>
</html>`;
}

let fixturesReady = false;

export async function ensureAuditFixtures(): Promise<string> {
  if (fixturesReady && fs.existsSync(path.join(FIXTURE_DIR, 'phase2_sentence1.png'))) {
    return FIXTURE_DIR;
  }

  fs.mkdirSync(FIXTURE_DIR, { recursive: true });

  const browser = await chromium.launch({
    headless: true,
    executablePath: '/ms-playwright/chrome-headless-shell-linux64/chrome-headless-shell',
    args: ['--no-sandbox', '--disable-gpu', '--disable-dev-shm-usage'],
  });

  try {
    const context = await browser.newContext({ deviceScaleFactor: 1 });
    const page = await context.newPage();

    for (const spec of ALL_OCR_CASES) {
      await page.setViewportSize({ width: spec.width, height: spec.height });
      await page.setContent(buildCaseHtml(spec), { waitUntil: 'load' });
      await page.screenshot({ path: path.join(FIXTURE_DIR, spec.filename) });
    }

    // Large high-resolution image (3400x2000) for Phase 9 very-large-image test
    await page.setViewportSize({ width: 3400, height: 1800 });
    await page.setContent(
      `<!doctype html><html lang="hi"><head><meta charset="utf-8"></head>
      <body style="margin:0;padding:140px;background:#ffffff;color:#000000;font-family:'Noto Sans Devanagari',Arial,sans-serif;font-size:84px;line-height:1.6;">
        <div>High Resolution Banner OCR Test</div>
        <div>बड़े आकार की छवि का परीक्षण - 2026</div>
      </body></html>`
    );
    await page.screenshot({ path: path.join(FIXTURE_DIR, 'large_image_3400x1800.png') });
  } finally {
    await browser.close();
  }

  // Format variants using ImageMagick
  const mixedPng = path.join(FIXTURE_DIR, 'test_c_mixed.png');
  const engPng = path.join(FIXTURE_DIR, 'test_b_english_printed.png');
  execFileSync('convert', [mixedPng, '-quality', '95', path.join(FIXTURE_DIR, 'sample_format.jpg')]);
  execFileSync('convert', [mixedPng, '-quality', '95', path.join(FIXTURE_DIR, 'sample_format.webp')]);
  execFileSync('convert', [engPng, path.join(FIXTURE_DIR, 'sample_format.bmp')]);

  // Error test fixtures
  fs.writeFileSync(
    path.join(FIXTURE_DIR, 'corrupted_image.jpg'),
    Buffer.from('CORRUPT_JPEG_HEADER_000000_NOT_VALID')
  );
  fs.writeFileSync(path.join(FIXTURE_DIR, 'empty_image.png'), Buffer.alloc(0));
  fs.writeFileSync(
    path.join(FIXTURE_DIR, 'unsupported_file.txt'),
    'Plain text document — unsupported OCR image format'
  );

  fixturesReady = true;
  return FIXTURE_DIR;
}

export function levenshteinDistance(a: string, b: string): number {
  const m = a.length;
  const n = b.length;
  if (m === 0) return n;
  if (n === 0) return m;
  let prev = new Array<number>(n + 1);
  let curr = new Array<number>(n + 1);
  for (let j = 0; j <= n; j++) prev[j] = j;
  for (let i = 1; i <= m; i++) {
    curr[0] = i;
    const chA = a.charCodeAt(i - 1);
    for (let j = 1; j <= n; j++) {
      const cost = chA === b.charCodeAt(j - 1) ? 0 : 1;
      curr[j] = Math.min(prev[j] + 1, curr[j - 1] + 1, prev[j - 1] + cost);
    }
    [prev, curr] = [curr, prev];
  }
  return prev[n];
}

export function normalizeForComparison(text: string): string {
  return text
    .normalize('NFC')
    .replace(/\r\n/g, '\n')
    .replace(/[ \t]+/g, ' ')
    .replace(/\n+/g, '\n')
    .trim();
}

export interface AccuracyMetrics {
  characterAccuracyPercent: number;
  wordAccuracyPercent: number;
  expectedWords: string[];
  extractedWords: string[];
  missingOrMismatchedWords: string[];
}

export function computeOcrAccuracy(expected: string, actual: string): AccuracyMetrics {
  const expNorm = normalizeForComparison(expected);
  const actNorm = normalizeForComparison(actual);

  const maxChars = Math.max(expNorm.length, actNorm.length, 1);
  const charDist = levenshteinDistance(expNorm, actNorm);
  const characterAccuracyPercent =
    Math.round(Math.max(0, (1 - charDist / maxChars) * 100) * 10) / 10;

  const tokenize = (s: string) =>
    s
      .split(/\s+/)
      .map((w) => w.trim())
      .filter(Boolean);

  const expectedWords = tokenize(expNorm);
  const extractedWords = tokenize(actNorm);

  // Word-level Levenshtein alignment
  const m = expectedWords.length;
  const n = extractedWords.length;
  const dp: number[][] = Array.from({ length: m + 1 }, () => new Array<number>(n + 1).fill(0));
  for (let i = 0; i <= m; i++) dp[i][0] = i;
  for (let j = 0; j <= n; j++) dp[0][j] = j;
  for (let i = 1; i <= m; i++) {
    for (let j = 1; j <= n; j++) {
      const cost = expectedWords[i - 1] === extractedWords[j - 1] ? 0 : 1;
      dp[i][j] = Math.min(dp[i - 1][j] + 1, dp[i][j - 1] + 1, dp[i - 1][j - 1] + cost);
    }
  }
  const wordDist = dp[m][n];
  const maxWords = Math.max(m, n, 1);
  const wordAccuracyPercent =
    Math.round(Math.max(0, (1 - wordDist / maxWords) * 100) * 10) / 10;

  const extractedSet = new Set(extractedWords);
  const missingOrMismatchedWords = expectedWords.filter((w) => !extractedSet.has(w));

  return {
    characterAccuracyPercent,
    wordAccuracyPercent,
    expectedWords,
    extractedWords,
    missingOrMismatchedWords,
  };
}
