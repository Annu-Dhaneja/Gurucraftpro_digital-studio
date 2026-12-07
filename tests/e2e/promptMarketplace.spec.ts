import { expect, test } from '@playwright/test';

test.describe('GuruPrompt AI Marketplace — End-to-End Flow', () => {
  test('Storefront browsing, Free Copy vs Premium Lock, ₹99 Combos, Prompt Builder, Customer Account & Library', async ({
    page,
  }) => {
    const pageErrors: string[] = [];
    page.on('pageerror', (err) => pageErrors.push(err.message));

    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto('/', { waitUntil: 'networkidle' });

    // Primary Navigation exposes AI Prompt Store without disturbing Services & Pricing
    const nav = page.getByRole('navigation', { name: 'Primary Navigation' });
    await expect(nav.getByRole('button', { name: 'Services & Pricing', exact: true })).toHaveCount(1);
    const promptNavBtn = nav.getByRole('button', { name: 'AI Prompt Store', exact: true });
    await expect(promptNavBtn).toBeVisible();

    await promptNavBtn.click();
    await expect(page.getByRole('heading', { name: /GuruPrompt AI Marketplace/i })).toBeVisible();

    // Free Prompts route displays Copy Prompt button
    await page.getByRole('button', { name: 'Free Prompts', exact: true }).click();
    await expect(page.getByRole('heading', { name: /Free Prompt Vault/i })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Copy Prompt' }).first()).toBeVisible();

    // Premium Prompts route hides prompt text behind Buy ₹ buttons
    await page.getByRole('button', { name: 'Premium Prompts', exact: true }).click();
    await expect(page.getByRole('heading', { name: /Locked Premium Prompts/i })).toBeVisible();
    await expect(page.getByRole('button', { name: /Buy ₹/i }).first()).toBeVisible();

    // Open a Premium Prompt Detail Page and confirm locked vault gate
    await page.getByRole('button', { name: /Preview Details/i }).first().click();
    await expect(page.getByText(/Premium Prompt Locked/i)).toBeVisible();
    await expect(page.getByText(/Prompt DNA & Technical Parameters/i)).toBeVisible();

    // ₹99 Combo Packs page
    await page.getByRole('button', { name: '₹99 Combo Packs', exact: true }).click();
    await expect(page.getByRole('heading', { name: /₹99 Combo Packs/i })).toBeVisible();
    await expect(page.getByText('AI Photo Editing Combo')).toBeVisible();
    await expect(page.getByText('AI Video Creator Combo')).toBeVisible();

    // AI Prompt Builder interactive workbench
    await page.getByRole('button', { name: 'AI Prompt Builder', exact: true }).click();
    await expect(page.getByRole('heading', { name: 'AI Prompt Builder' })).toBeVisible();
    const assembledTextarea = page.getByLabel('Assembled AI prompt text');
    await expect(assembledTextarea).toHaveValue(/Midjourney Direction/i);

    // Register a customer account, claim a Free Prompt, and verify My Library & Profile
    const testEmail = `e2e-creator-${Date.now()}@example.com`;
    await page.getByRole('button', { name: 'Login / Register', exact: true }).click();
    await page.getByRole('button', { name: 'Register', exact: true }).click();
    await page.getByPlaceholder('Full Name').fill('E2E Creator');
    await page.getByPlaceholder('Email address').fill(testEmail);
    await page.getByPlaceholder('Password (8+ characters)').fill('SecretPass123!');
    await page.getByRole('button', { name: /Register & Open Library/i }).click();

    await expect(page.getByRole('heading', { name: /My Library & Updates/i })).toBeVisible();

    // Save a Free Prompt into My Library
    await page.getByRole('button', { name: 'Free Prompts', exact: true }).click();
    await page.getByRole('button', { name: /Preview Details/i }).first().click();
    await expect(page.getByText(/Free Prompt · Ready to Copy/i)).toBeVisible();
    await page.getByRole('button', { name: /Save to My Library/i }).click();
    await expect(page.getByRole('button', { name: /Saved in My Library/i })).toBeVisible();

    // Verify inside My Library
    await page.getByRole('button', { name: 'My Library', exact: true }).click();
    await expect(page.getByRole('button', { name: 'Copy Prompt' }).first()).toBeVisible();

    // Verify FAQ page loads cleanly
    await page.getByRole('button', { name: 'FAQ', exact: true }).click();
    await expect(page.getByRole('heading', { name: /GuruPrompt AI & Studio FAQ/i })).toBeVisible();

    expect(pageErrors).toEqual([]);
  });
});
