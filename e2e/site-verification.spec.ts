import { expect, test } from '@playwright/test';

test.describe('Epik GitHub Pages Site & Playground Verification', () => {
  test('MkDocs homepage upgrades <epik-kotlin> and executes Kotlin locally with zero errors', async ({ page }) => {
    const pageErrors: string[] = [];
    page.on('pageerror', (err) => pageErrors.push(err.message));

    await page.goto('/epik/');
    const embed = page.locator('epik-kotlin').first();
    await expect(embed).toBeVisible({ timeout: 10_000 });

    const runBtn = embed.locator('button[data-action="run"]');
    await expect(runBtn).toBeVisible();
    await runBtn.click();

    const outputBody = embed.locator('.epik-output-body');
    await expect(outputBody).toContainText('Evens   : [2, 4, 6]', { timeout: 15_000 });
    await expect(embed.locator('.epik-output-status')).toContainText('Succeeded');
    expect(pageErrors).toEqual([]);
  });

  test('MkDocs Examples page runs Coroutines & Flow and PriorityQueue embeds', async ({ page }) => {
    const pageErrors: string[] = [];
    page.on('pageerror', (err) => pageErrors.push(err.message));

    await page.goto('/epik/examples/');
    const embeds = page.locator('epik-kotlin');
    await expect(embeds).toHaveCount(5);

    // Run Coroutines & Flow embed
    const coroutinesEmbed = embeds.nth(0);
    await coroutinesEmbed.locator('button[data-action="run"]').click();
    await expect(coroutinesEmbed.locator('.epik-output-body')).toContainText('async total : 70', { timeout: 15_000 });
    await expect(coroutinesEmbed.locator('.epik-output-body')).toContainText('mutex count : 4');
    await expect(coroutinesEmbed.locator('.epik-output-body')).toContainText('flow output : [2, 4, 6]');

    // Run SealedWhen embed
    const sealedEmbed = embeds.nth(1);
    await sealedEmbed.locator('button[data-action="run"]').click();
    await expect(sealedEmbed.locator('.epik-output-body')).toContainText('Formatted          : Success(42) / Error(offline)', { timeout: 15_000 });

    // Run PriorityQueue & TreeMap embed (verifies HTML-escaped generics decoded cleanly!)
    const algoEmbed = embeds.nth(2);
    await algoEmbed.locator('button[data-action="run"]').click();
    await expect(algoEmbed.locator('.epik-output-body')).toContainText('Top 3 elements : [9, 7, 4]', { timeout: 15_000 });
    await expect(algoEmbed.locator('.epik-output-body')).toContainText('floorKey(25)   : 20');

    // Verify LiveDiagnostics embed shows wavy error squiggly inside shadow DOM
    const diagEmbed = embeds.nth(4);
    await expect(diagEmbed.locator('.cm-lintRange-error')).toBeVisible({ timeout: 5_000 });
    expect(pageErrors).toEqual([]);
  });

  test('Embed Guide live demo runs and links into Playground via #code=', async ({ page }) => {
    const pageErrors: string[] = [];
    page.on('pageerror', (err) => pageErrors.push(err.message));

    await page.goto('/epik/getting-started/embed/');
    const embed = page.locator('epik-kotlin').first();
    await expect(embed).toBeVisible({ timeout: 10_000 });
    await embed.locator('button[data-action="run"]').click();
    await expect(embed.locator('.epik-output-body')).toContainText('Cart total    : $520', { timeout: 15_000 });

    const playgroundHref = await embed.locator('a[data-action="playground"]').getAttribute('href');
    expect(playgroundHref).toMatch(/playground\/#code=/);
    expect(pageErrors).toEqual([]);
  });

  test('Playground runs Kotlin locally, shows live red squigglies, and supports #code= sharing', async ({ page }) => {
    const pageErrors: string[] = [];
    page.on('pageerror', (err) => pageErrors.push(err.message));

    await page.goto('/epik/playground/');
    const editor = page.locator('.cm-editor');
    await expect(editor).toBeVisible({ timeout: 10_000 });
    await expect(page.locator('text=Epik Local Ready')).toBeVisible();

    // 1. Run default snippet
    await page.locator('button[title*="Run Code"]').click();
    await expect(page.locator('text=Process finished with exit code 0')).toBeVisible({ timeout: 15_000 });
    await expect(page.locator('.pg-stdout')).toContainText('Doubled  : [2, 2, 4, 6, 8, 10, 12, 18]');

    // 2. Test engine selector options
    const engineSelect = page.locator('select[title="Execution Engine"]');
    await engineSelect.selectOption('epik-fallback');
    await expect(page.locator('text=Epik Local + Fallback Ready')).toBeVisible();
    await engineSelect.selectOption('api');
    await expect(page.locator('text=JetBrains API Ready')).toBeVisible();
    await engineSelect.selectOption('epik');
    await expect(page.locator('text=Epik Local Ready')).toBeVisible();

    // 3. Test live semantic diagnostics red squigglies
    await editor.click();
    await page.keyboard.press(process.platform === 'darwin' ? 'Meta+A' : 'Control+A');
    await page.keyboard.type('val n: Int = "mismatch"');
    const squiggly = page.locator('.cm-lintRange-error');
    await expect(squiggly).toBeVisible({ timeout: 5_000 });
    await squiggly.hover();
    await expect(page.locator('.cm-tooltip-lint')).toContainText('Type mismatch', { timeout: 5_000 });

    // 4. Test #code= URL sharing round-trip
    await editor.click();
    await page.keyboard.press(process.platform === 'darwin' ? 'Meta+A' : 'Control+A');
    await page.keyboard.type('fun main() { println("shared-ok") }');
    await page.locator('button[title*="Copy shareable"]').click();
    await expect(page).toHaveURL(/#code=/);

    const sharedUrl = page.url();
    await page.goto(sharedUrl);
    await expect(page.locator('.cm-editor')).toContainText('shared-ok', { timeout: 10_000 });
    await page.locator('button[title*="Run Code"]').click();
    await expect(page.locator('.pg-stdout')).toContainText('shared-ok', { timeout: 15_000 });
    expect(pageErrors).toEqual([]);
  });
});
