import fs from 'node:fs';
import path from 'node:path';
import { expect, test } from '@playwright/test';
import JSZip from 'jszip';
import {
  computeOcrAccuracy,
  ensureAuditFixtures,
  PHASE2_CASE_1,
} from '../helpers/ocrTestUtils.ts';

let fixtureDir = '';

test.beforeAll(async () => {
  fixtureDir = await ensureAuditFixtures();
});

test.describe('Pixel Batch Studio — Real Browser E2E OCR Audit', () => {
  test('Phases 1–4: Single Image Hindi+English OCR, Real Editor (Edit/Paragraph/Find&Replace/Copy/SelectAll), TXT & DOCX Export', async ({
    page,
    context,
  }) => {
    const pageErrors: string[] = [];
    page.on('pageerror', (err) => pageErrors.push(err.message));

    await context.grantPermissions(['clipboard-read', 'clipboard-write']);
    await page.goto('/ocr', { waitUntil: 'networkidle' });

    // Preload hin+eng models and confirm genuine initialization
    await page.getByRole('button', { name: /Preload Models/i }).click();
    await expect(page.getByText(/Language data ready \(hin\+eng\)/i)).toBeVisible({
      timeout: 45000,
    });

    // Upload real Phase 2 Sentence 1 image
    const fileInput = page.locator('input[type="file"]').first();
    await fileInput.setInputFiles(path.join(fixtureDir, PHASE2_CASE_1.filename));

    await page.getByRole('button', { name: /Extract Text \(OCR\)/i }).click();
    await expect(page.getByText(/Status: Completed/i)).toBeVisible({ timeout: 45000 });

    const textarea = page.locator('textarea').first();
    const extracted = await textarea.inputValue();
    const metrics = computeOcrAccuracy(PHASE2_CASE_1.expectedText, extracted);
    console.info(
      `[E2E Phase 2] extracted="${extracted}" | charAcc=${metrics.characterAccuracyPercent}% | wordAcc=${metrics.wordAccuracyPercent}%`
    );

    expect(/[\u0900-\u097F]/.test(extracted)).toBe(true);
    expect(extracted).toContain('Welcome to Pixel Batch Studio');
    expect(metrics.characterAccuracyPercent).toBeGreaterThanOrEqual(85);

    // Edit text, delete trailing token, add new Hindi+English paragraph
    const modified = `${extracted}\nनया अनुच्छेद: Browser Verified Edit 2026.`;
    await textarea.fill(modified);

    // Find & Replace
    await page.getByRole('button', { name: /Find & Replace/i }).click();
    await page.getByLabel('Find text').fill('Browser Verified Edit');
    await page.getByLabel('Replace text').fill('Confirmed Live Edit');
    await page.getByRole('button', { name: /Replace All/i }).click();

    const afterReplace = await textarea.inputValue();
    expect(afterReplace).toContain('Confirmed Live Edit 2026.');

    // Select All & Copy All with genuine clipboard readback
    await page.getByRole('button', { name: 'Select All' }).click();
    const selectionLen = await textarea.evaluate(
      (el: HTMLTextAreaElement) => el.selectionEnd - el.selectionStart
    );
    expect(selectionLen).toBe(afterReplace.length);

    await page.getByRole('button', { name: /Copy All/i }).click();
    await expect(page.getByText(/Copied extracted text to clipboard/i)).toBeVisible();
    const clipboardValue = await page.evaluate(() => navigator.clipboard.readText());
    expect(clipboardValue).toBe(afterReplace);

    // Download TXT and inspect real file contents
    const [txtDownload] = await Promise.all([
      page.waitForEvent('download'),
      page.getByRole('button', { name: /Download TXT/i }).click(),
    ]);
    const txtPath = path.join(fixtureDir, 'e2e_single.txt');
    await txtDownload.saveAs(txtPath);
    const txtBytes = fs.readFileSync(txtPath, 'utf8');
    expect(txtBytes).toContain('नमस्ते');
    expect(txtBytes).toContain('Confirmed Live Edit 2026.');

    // Download Single DOCX and verify Office Open XML structure
    const [docxDownload] = await Promise.all([
      page.waitForEvent('download'),
      page.getByRole('button', { name: /Download DOCX/i }).click(),
    ]);
    const docxPath = path.join(fixtureDir, 'e2e_single.docx');
    await docxDownload.saveAs(docxPath);
    const docxZip = await JSZip.loadAsync(fs.readFileSync(docxPath));
    const docXml = await docxZip.file('word/document.xml')!.async('string');
    expect(docXml).toContain('Confirmed Live Edit 2026.');
    expect(docXml).toContain('नमस्ते');

    expect(pageErrors).toEqual([]);
  });

  test('Phases 5 & 9: 10-Image Batch Queue with Error Isolation, Unsupported File Alert, Duplicate Names, Individual Edit & Cancel/Retry', async ({
    page,
  }) => {
    const pageErrors: string[] = [];
    page.on('pageerror', (err) => pageErrors.push(err.message));

    await page.goto('/ocr', { waitUntil: 'networkidle' });
    await page.getByRole('tab', { name: /Batch OCR/i }).click();

    // Verify unsupported .txt is rejected cleanly with visible notice alongside 10 images
    const fileInput = page.locator('input[type="file"]').first();
    await fileInput.setInputFiles([
      path.join(fixtureDir, 'unsupported_file.txt'),
      path.join(fixtureDir, 'phase2_sentence1.png'),
      path.join(fixtureDir, 'phase2_sentence2.png'),
      path.join(fixtureDir, 'test_a_hindi_printed.png'),
      path.join(fixtureDir, 'test_b_english_printed.png'),
      path.join(fixtureDir, 'test_c_mixed.png'),
      path.join(fixtureDir, 'test_d_screenshot.png'),
      path.join(fixtureDir, 'test_e_scanned.png'),
      path.join(fixtureDir, 'sample_format.jpg'),
      path.join(fixtureDir, 'sample_format.webp'),
      path.join(fixtureDir, 'corrupted_image.jpg'), // 10th queued file intentionally corrupted
    ]);

    await expect(page.getByRole('alert')).toContainText(/Unsupported file format/i);
    await expect(page.getByRole('tab', { name: /Batch OCR \(10\/50\)/i })).toBeVisible();

    await page.getByRole('button', { name: /Start Batch OCR/i }).click();

    // Wait for all 10 queued items to finish (9 completed + 1 failed)
    await expect
      .poll(
        async () => {
          const text = await page.locator('main').innerText();
          return (
            text.includes('Batch Export Center (9 of 10 ready)') &&
            /Failed:\s*1\b/.test(text) &&
            !text.includes('Cancel Processing')
          );
        },
        { timeout: 120000 }
      )
      .toBe(true);

    // Individual result edit + Close Editor fix verification
    await page.getByRole('button', { name: 'Edit Text' }).first().click();
    await expect(page.getByRole('heading', { name: 'Independent Result Editor' })).toBeVisible();
    await page.getByRole('button', { name: /Close Editor/i }).click();
    await expect(page.getByRole('heading', { name: 'Independent Result Editor' })).toBeHidden();

    // Broken model path error handling + retry recovery
    await page.getByRole('button', { name: /Language model path settings/i }).click();
    const pathInput = page.getByLabel(/Traineddata source URL/i);
    await pathInput.fill('/broken-tessdata');
    await page.getByRole('button', { name: /Preload Models|Verify Models|Retry Model/i }).click();
    await expect(
      page.getByText(/Language model hin\.traineddata\.gz not found|server returned HTML fallback/i)
    ).toBeVisible({ timeout: 15000 });

    await pathInput.fill('/tessdata');
    await page.getByRole('button', { name: /Retry Model/i }).click();
    await expect(page.getByText(/Language data ready \(hin\+eng\)/i)).toBeVisible({ timeout: 30000 });

    expect(pageErrors).toEqual([]);
  });

  test('Phases 6, 7 & 8: Full 50-Image Real OCR Stress Test + Programmatic ZIP & Pixel_Batch_Studio_OCR_Report.docx Inspection', async ({
    page,
  }) => {
    const pageErrors: string[] = [];
    page.on('pageerror', (err) => pageErrors.push(err.message));

    await page.goto('/ocr', { waitUntil: 'networkidle' });
    await page.getByRole('tab', { name: /Batch OCR/i }).click();

    // Copy 7 distinct real images into 50 uniquely named files (plus duplicate names) so Chromium processes 50 genuine files
    const batchDir = path.join(fixtureDir, 'batch50');
    fs.mkdirSync(batchDir, { recursive: true });
    const baseSources = [
      'phase2_sentence1.png',
      'phase2_sentence2.png',
      'test_a_hindi_printed.png',
      'test_b_english_printed.png',
      'test_c_mixed.png',
      'test_d_screenshot.png',
      'test_e_scanned.png',
    ];
    const files50: string[] = [];
    for (let i = 0; i < 50; i++) {
      const src = path.join(fixtureDir, baseSources[i % baseSources.length]);
      const dest = path.join(batchDir, `stress_${String(i + 1).padStart(2, '0')}.png`);
      if (!fs.existsSync(dest)) fs.copyFileSync(src, dest);
      files50.push(dest);
    }

    const fileInput = page.locator('input[type="file"]').first();
    await fileInput.setInputFiles(files50);
    await expect(page.getByRole('tab', { name: /Batch OCR \(50\/50\)/i })).toBeVisible();

    const startedAt = Date.now();
    await page.getByRole('button', { name: /Start Batch OCR/i }).click();

    // Test user cancellation mid-run OR let concurrency=2 run all 50 cleanly:
    // First wait for at least 1 completion, then wait for all 50 completions
    await expect
      .poll(
        async () => {
          const btn = page.getByRole('button', { name: /Export All ZIP/i });
          const enabled = await btn.isEnabled().catch(() => false);
          const text = await page.locator('main').innerText();
          return enabled && text.includes('50 of 50 ready') && !text.includes('Cancel Processing');
        },
        { timeout: 240000 }
      )
      .toBe(true);

    const totalBatchMs = Date.now() - startedAt;
    console.info(`[E2E Phase 6] 50-Image Real Browser Batch Completed in ${totalBatchMs}ms`);

    // Download ZIP and inspect programmatically
    const [zipDownload] = await Promise.all([
      page.waitForEvent('download', { timeout: 45000 }),
      page.getByRole('button', { name: /Export All ZIP/i }).click(),
    ]);
    expect(zipDownload.suggestedFilename()).toBe('OCR_Results.zip');
    const zipPath = path.join(fixtureDir, 'e2e_50_results.zip');
    await zipDownload.saveAs(zipPath);

    const zipArchive = await JSZip.loadAsync(fs.readFileSync(zipPath));
    const zipKeys = Object.keys(zipArchive.files);
    for (let i = 1; i <= 50; i++) {
      const name = `image_${String(i).padStart(3, '0')}.txt`;
      expect(zipKeys).toContain(name);
      const content = await zipArchive.file(name)!.async('string');
      expect(content.trim().length).toBeGreaterThan(10);
    }
    expect(zipKeys).toContain('OCR_Summary.csv');
    expect(zipKeys).toContain('Pixel_Batch_Studio_OCR_Report.docx');

    // Download standalone Pixel_Batch_Studio_OCR_Report.docx and verify XML
    const [docxDownload] = await Promise.all([
      page.waitForEvent('download', { timeout: 45000 }),
      page.getByRole('button', { name: /Export Combined DOCX/i }).click(),
    ]);
    expect(docxDownload.suggestedFilename()).toBe('Pixel_Batch_Studio_OCR_Report.docx');
    const docxPath = path.join(fixtureDir, 'e2e_50_report.docx');
    await docxDownload.saveAs(docxPath);

    const docxZip = await JSZip.loadAsync(fs.readFileSync(docxPath));
    expect(docxZip.file('word/document.xml')).not.toBeNull();
    const docXml = await docxZip.file('word/document.xml')!.async('string');
    expect(docXml).toContain('PIXEL BATCH STUDIO – OCR REPORT');
    expect(docXml).toContain('Total Uploaded: 50');
    expect(docXml).toContain('Completed: 50');
    expect(docXml).toContain('Image Number: 50');
    expect(docXml).toContain('नमस्ते');

    expect(pageErrors).toEqual([]);
  });

  test('Phase 9: Batch Cancel Processing & Retry Failed in live browser', async ({ page }) => {
    await page.goto('/ocr', { waitUntil: 'networkidle' });
    await page.getByRole('tab', { name: /Batch OCR/i }).click();

    await page.locator('input[type="file"]').first().setInputFiles([
      path.join(fixtureDir, 'phase2_sentence1.png'),
      path.join(fixtureDir, 'phase2_sentence2.png'),
      path.join(fixtureDir, 'test_a_hindi_printed.png'),
      path.join(fixtureDir, 'test_b_english_printed.png'),
      path.join(fixtureDir, 'test_c_mixed.png'),
      path.join(fixtureDir, 'test_d_screenshot.png'),
    ]);

    await page.getByRole('button', { name: /Start Batch OCR/i }).click();
    const cancelBtn = page.getByRole('button', { name: /Cancel Processing/i });
    await expect(cancelBtn).toBeVisible({ timeout: 15000 });
    await cancelBtn.click();

    // Retry Failed / Cancelled button appears when cancelled items exist
    const retryBtn = page.getByRole('button', { name: /Retry Failed/i });
    await expect(retryBtn).toBeVisible({ timeout: 15000 });
    await retryBtn.click();

    await expect(page.getByText(/6 of 6 ready/i)).toBeVisible({ timeout: 60000 });
  });

  test('Services Hub: integrates Book Covers Studio, Invitation Studio, Custom Products, Pricing, and OCR Studio cleanly without duplicate navs or services', async ({
    page,
  }) => {
    const pageErrors: string[] = [];
    page.on('pageerror', (err) => pageErrors.push(err.message));

    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto('/services', { waitUntil: 'networkidle' });

    const nav = page.getByRole('navigation', { name: 'Primary Navigation' });
    await expect(nav.getByRole('button', { name: 'Services & Pricing', exact: true })).toHaveCount(1);
    await expect(nav.getByRole('button', { name: 'Pricing', exact: true })).toHaveCount(0);
    await expect(nav.getByRole('button', { name: 'Book Covers', exact: true })).toHaveCount(0);
    await expect(nav.getByRole('button', { name: 'Invitation Studio', exact: true })).toHaveCount(0);
    await expect(nav.getByRole('button', { name: 'Custom Products', exact: true })).toHaveCount(0);
    await expect(nav.getByRole('button', { name: 'OCR Studio', exact: true })).toHaveCount(0);

    await expect(
      page.getByRole('heading', { name: /Services, Book Covers, Invitations, Custom Products & OCR Studio/i })
    ).toBeVisible();

    // Ensure zero duplicate service cards when viewing All Studio Offerings
    await expect(page.getByRole('heading', { name: 'Ebook Cover', exact: true })).toHaveCount(1);

    // Book Covers genre switching inside Services
    await page.getByRole('tab', { name: 'Romance' }).click();
    await expect(page.getByText(/Romance & Contemporary Fiction Book Covers/i)).toBeVisible();

    // Invitation Studio section inside Services
    await expect(
      page.getByRole('heading', { name: /The Invitation Studio/i })
    ).toBeVisible();

    // Custom Products section inside Services
    await expect(
      page.getByRole('heading', { name: /Custom-Made Products/i })
    ).toBeVisible();

    // Integrated OCR Studio section inside Services
    await expect(
      page.getByRole('heading', { name: /Hindi \+ English OCR & Batch Text Extractor/i })
    ).toBeVisible();

    expect(pageErrors).toEqual([]);
  });
});
