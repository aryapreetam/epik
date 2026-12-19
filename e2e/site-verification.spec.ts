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

  test('Mobile viewport (375x812) keeps Play button visible and supports live 2/4-space re-indentation', async ({ page }) => {
    const pageErrors: string[] = [];
    page.on('pageerror', (err) => pageErrors.push(err.message));

    await page.setViewportSize({ width: 375, height: 812 });
    await page.goto('/epik/playground/');

    const editor = page.locator('.cm-editor');
    await expect(editor).toBeVisible({ timeout: 10_000 });

    // Default snippet uses 2-space indentation
    await expect(editor).toContainText('\n  val numbers = listOf');

    // Run button is compact Play icon only and strictly within 375px viewport
    const runBtn = page.locator('button[aria-label="Run Code"]');
    await expect(runBtn).toBeVisible();
    await expect(runBtn.locator('.pg-run-text')).toBeHidden();
    const runBox = await runBtn.boundingBox();
    expect(runBox).not.toBeNull();
    expect(runBox!.x).toBeGreaterThanOrEqual(0);
    expect(runBox!.x + runBox!.width).toBeLessThanOrEqual(375);

    // Selectors fit cleanly inside mobile viewport
    const engineBox = await page.locator('select[title="Execution Engine"]').boundingBox();
    expect(engineBox).not.toBeNull();
    expect(engineBox!.x + engineBox!.width).toBeLessThanOrEqual(375);

    // Clicking compact mobile Play icon runs Kotlin locally
    await runBtn.click();
    await expect(page.locator('text=Process finished with exit code 0')).toBeVisible({ timeout: 15_000 });

    // Open Settings popover and toggle 2 -> 4 -> 2 spaces (verifies live buffer re-indent)
    await page.locator('button[aria-label="Editor settings"]').click();
    const fourSpacesBtn = page.locator('button:has-text("4 spaces")');
    await expect(fourSpacesBtn).toBeVisible();
    await fourSpacesBtn.click();
    await expect(editor).toContainText('\n    val numbers = listOf');

    await page.locator('button:has-text("2 spaces")').click();
    await expect(editor).toContainText('\n  val numbers = listOf');

    // Also verify <epik-kotlin> embed Run button fits inside 375px viewport on Docs homepage
    await page.goto('/epik/');
    const embedRunBtn = page.locator('epik-kotlin').first().locator('button[data-action="run"]');
    await expect(embedRunBtn).toBeVisible({ timeout: 10_000 });
    const embedRunBox = await embedRunBtn.boundingBox();
    expect(embedRunBox).not.toBeNull();
    expect(embedRunBox!.x + embedRunBox!.width).toBeLessThanOrEqual(375);
    expect(pageErrors).toEqual([]);
  });

  test('Playground distinguishes Unsupported in Epik Local from regular type errors', async ({ page }) => {
    const pageErrors: string[] = [];
    page.on('pageerror', (err) => pageErrors.push(err.message));

    await page.goto('/epik/playground/');
    const editor = page.locator('.cm-editor');
    await expect(editor).toBeVisible({ timeout: 10_000 });

    await editor.click();
    await page.keyboard.press(process.platform === 'darwin' ? 'Meta+A' : 'Control+A');
    await page.keyboard.type('inline fun <reified T> id() {}');
    await page.locator('button[title*="Run Code"]').click();

    await expect(page.locator('.pg-problem-tag')).toHaveText('Unsupported in Epik Local', { timeout: 10_000 });

    await editor.click();
    await page.keyboard.press(process.platform === 'darwin' ? 'Meta+A' : 'Control+A');
    await page.keyboard.type('val n: Int = "mismatch"');
    await page.locator('button[title*="Run Code"]').click();

    await expect(page.locator('.pg-problems-content')).toContainText('Type mismatch', { timeout: 10_000 });
    await expect(page.locator('.pg-problem-tag')).toHaveCount(0);
    expect(pageErrors).toEqual([]);
  });

  test('Playground reads standard input (stdin) via readln() and readlnOrNull()', async ({ page }) => {
    const pageErrors: string[] = [];
    page.on('pageerror', (err) => pageErrors.push(err.message));

    await page.goto('/epik/playground/');
    const editor = page.locator('.cm-editor');
    await expect(editor).toBeVisible({ timeout: 10_000 });

    await page.locator('button:has-text("Input (stdin)")').click();
    await page.locator('textarea[aria-label="Standard input (stdin)"]').fill('19\n23\n');

    await editor.click();
    await page.keyboard.press(process.platform === 'darwin' ? 'Meta+A' : 'Control+A');
    await page.keyboard.type('fun main() { println(readln().toInt() + readln().toInt()); println(readlnOrNull()) }');
    await page.locator('button[title*="Run Code"]').click();

    await expect(page.locator('text=Process finished with exit code 0')).toBeVisible({ timeout: 15_000 });
    await expect(page.locator('.pg-stdout')).toContainText('42\nnull');
    expect(pageErrors).toEqual([]);
  });

  test('Conformance Matrix page renders kotlinc differential and codegen/box report', async ({ page }) => {
    const pageErrors: string[] = [];
    page.on('pageerror', (err) => pageErrors.push(err.message));

    await page.goto('/epik/reference/conformance/');
    await expect(page.locator('h1')).toContainText('Conformance & kotlinc Parity Matrix');
    await expect(page.locator('.md-content')).toContainText('41/41 (100.0%)');
    await expect(page.locator('.md-content')).toContainText('4,835');
    expect(pageErrors).toEqual([]);
  });

  test('MkDocs Blog renders release post and runs embedded Kotlin examples locally', async ({ page }) => {
    const pageErrors: string[] = [];
    page.on('pageerror', (err) => pageErrors.push(err.message));

    await page.goto('/epik/blog/');
    const postLink = page.locator('a[href*="introducing-epik"]').first();
    await expect(postLink).toBeVisible();
    await postLink.click();
    await expect(page).toHaveURL(/\/epik\/blog\/2026\/12\/07\/introducing-epik\/$/);
    await expect(page.locator('h1')).toContainText('Epik: Client-Side Kotlin Execution in the Browser');

    const embeds = page.locator('epik-kotlin');
    await expect(embeds).toHaveCount(2);

    const basicsEmbed = embeds.nth(0);
    await basicsEmbed.locator('button[data-action="run"]').click();
    await expect(basicsEmbed.locator('.epik-output-body')).toContainText('Focused topics : [Null Safety, Coroutines]', { timeout: 15_000 });
    await expect(basicsEmbed.locator('.epik-output-body')).toContainText('Total minutes  : 60');
    await expect(basicsEmbed.locator('.epik-output-status')).toContainText('Succeeded');

    const playgroundHref = await basicsEmbed.locator('a[data-action="playground"]').getAttribute('href');
    expect(playgroundHref).toMatch(/playground\/#code=/);
    expect(new URL(playgroundHref!, page.url()).pathname).toBe('/epik/playground/');

    const coroutinesEmbed = embeds.nth(1);
    await coroutinesEmbed.locator('button[data-action="run"]').click();
    await expect(coroutinesEmbed.locator('.epik-output-body')).toContainText('Combined score : 70', { timeout: 15_000 });
    await expect(coroutinesEmbed.locator('.epik-output-status')).toContainText('Succeeded');

    expect(pageErrors).toEqual([]);
  });

  test('FAQ page renders after Blog in sidebar with all 5 core questions', async ({ page }) => {
    const pageErrors: string[] = [];
    page.on('pageerror', (err) => pageErrors.push(err.message));

    await page.goto('/epik/faq/');
    await expect(page.locator('h1')).toContainText('Frequently Asked Questions');
    await expect(page.locator('.md-content h2')).toHaveCount(5);
    await expect(page.locator('.md-content')).toContainText('kotlin@1.9.25');
    await expect(page.locator('.md-content')).toContainText('41/41');
    await expect(page.locator('.md-content')).toContainText('1,133');

    const cspLink = page.locator('.md-content a[href*="getting-started/embed/#self-hosting-content-security-policy-csp"]');
    await expect(cspLink).toBeVisible();
    expect(pageErrors).toEqual([]);
  });
});
