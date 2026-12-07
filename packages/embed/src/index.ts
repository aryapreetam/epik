import { EpikKotlinElement } from './epik-kotlin-element.ts';
import { configureEpikEmbed, createEmbedWorker, getSharedRunnerAdapter, resolveWorkerUrl } from './worker-loader.ts';
import { dedentCode, encodeShareHash } from './utils.ts';

export { EpikKotlinElement, configureEpikEmbed, createEmbedWorker, getSharedRunnerAdapter, resolveWorkerUrl, dedentCode, encodeShareHash };
export type { EmbedDiagnostic, EmbedExecutionResult, EmbedFallbackPolicy, EmbedIndentSize, EmbedRunOptions, EmbedRunnerAdapter, EmbedRunnerMode, EmbedThemeMode } from './types.ts';
export type { EpikEmbedConfig } from './worker-loader.ts';

export const EPIK_ELEMENT_TAG = 'epik-kotlin';

export function defineEpikElement(): void {
  if (typeof customElements !== 'undefined' && !customElements.get(EPIK_ELEMENT_TAG)) {
    customElements.define(EPIK_ELEMENT_TAG, EpikKotlinElement);
  }
}

/**
 * Upgrades `<pre><code data-epik>...</code></pre>` and `<pre data-epik><code>...</code></pre>` blocks
 * into interactive `<epik-kotlin>` custom elements.
 */
export function mountEpikEmbeds(root: ParentNode = document): EpikKotlinElement[] {
  defineEpikElement();
  const created: EpikKotlinElement[] = [];
  const targets = root.querySelectorAll('pre > code[data-epik], pre[data-epik], div.highlight[data-epik]');

  for (const node of targets) {
    const container = node.tagName === 'CODE' ? node.parentElement : node;
    const codeEl = node.tagName === 'CODE' ? node : node.querySelector('code');
    if (!container || !container.parentElement || container.closest(EPIK_ELEMENT_TAG)) continue;

    const sourceEl = node as HTMLElement;
    const host = document.createElement(EPIK_ELEMENT_TAG) as EpikKotlinElement;
    const rawCode = dedentCode(codeEl?.textContent ?? container.textContent ?? '');
    host.setAttribute('code', rawCode);

    const forwardAttrs: [string, string][] = [
      ['data-theme', 'theme'],
      ['data-label', 'label'],
      ['data-indent', 'indent'],
      ['data-fallback', 'fallback'],
      ['data-runner', 'runner'],
      ['data-playground-url', 'playground-url'],
      ['data-worker-src', 'worker-src'],
    ];

    for (const [dataAttr, targetAttr] of forwardAttrs) {
      const val = sourceEl.getAttribute(dataAttr) ?? container.getAttribute(dataAttr);
      if (val) host.setAttribute(targetAttr, val);
    }

    if (sourceEl.hasAttribute('data-autorun') || container.hasAttribute('data-autorun')) {
      host.setAttribute('autorun', '');
    }
    if (sourceEl.hasAttribute('data-readonly') || container.hasAttribute('data-readonly')) {
      host.setAttribute('readonly', '');
    }

    container.replaceWith(host);
    created.push(host);
  }

  return created;
}

function autoInit(): void {
  if (typeof window === 'undefined' || typeof document === 'undefined') return;
  defineEpikElement();

  const runMount = () => {
    mountEpikEmbeds(document);
  };

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', runMount, { once: true });
  } else {
    runMount();
  }

  // Compatibility with MkDocs Material `navigation.instant`
  const maybeDocument$ = (window as unknown as { document$?: { subscribe?: (fn: () => void) => void } }).document$;
  if (maybeDocument$ && typeof maybeDocument$.subscribe === 'function') {
    maybeDocument$.subscribe(runMount);
  }
}

autoInit();
