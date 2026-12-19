export const EMBED_CSS = `
@layer base, theme;

@layer base {
  :host {
    display: block;
    container-type: inline-size;
    margin: 1.15rem 0;
    font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
    --_epik-radius: var(--epik-radius, 10px);
    --_epik-font-mono: var(--epik-font-mono, "JetBrains Mono", ui-monospace, SFMono-Regular, Menlo, Consolas, monospace);
    --_epik-max-height: var(--epik-max-height, 420px);
    --_epik-min-height: var(--epik-min-height, 84px);
    --_epik-accent: var(--epik-accent, #3574f0);
    --_epik-run-bg: var(--epik-run-bg, #2da44e);
    --_epik-run-bg-hover: var(--epik-run-bg-hover, #238636);
  }

  :host([hidden]) {
    display: none;
  }

  slot {
    display: none;
  }

  .epik-shell {
    border-radius: var(--_epik-radius);
    border: 1px solid var(--_epik-border);
    background: var(--_epik-bg);
    color: var(--_epik-fg);
    overflow: hidden;
    box-shadow: var(--_epik-shadow);
  }

  .epik-shell[data-resolved-theme="dark"] {
    color-scheme: dark;
    --_epik-bg: var(--epik-bg-dark, #1e1f22);
    --_epik-surface: var(--epik-surface-dark, #2b2d30);
    --_epik-surface-subtle: var(--epik-surface-subtle-dark, #25272b);
    --_epik-border: var(--epik-border-dark, #393b40);
    --_epik-fg: var(--epik-fg-dark, #dfe1e5);
    --_epik-muted: var(--epik-muted-dark, #8c919a);
    --_epik-error: #f75454;
    --_epik-error-bg: rgba(247, 84, 84, 0.12);
    --_epik-success: #36b556;
    --_epik-shadow: 0 4px 18px rgba(0, 0, 0, 0.28);
  }

  .epik-shell[data-resolved-theme="light"] {
    color-scheme: light;
    --_epik-bg: var(--epik-bg-light, #ffffff);
    --_epik-surface: var(--epik-surface-light, #f6f8fa);
    --_epik-surface-subtle: var(--epik-surface-subtle-light, #fafbfc);
    --_epik-border: var(--epik-border-light, #d8dee4);
    --_epik-fg: var(--epik-fg-light, #1f2328);
    --_epik-muted: var(--epik-muted-light, #59636e);
    --_epik-error: #cf222e;
    --_epik-error-bg: rgba(207, 34, 46, 0.08);
    --_epik-success: #1a7f37;
    --_epik-shadow: 0 2px 12px rgba(31, 35, 40, 0.08);
  }

  .epik-toolbar {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 8px;
    padding: 7px 12px;
    background: var(--_epik-surface);
    border-bottom: 1px solid var(--_epik-border);
    font-size: 12px;
    user-select: none;
  }

  .epik-meta {
    display: flex;
    align-items: center;
    gap: 8px;
    min-width: 0;
  }

  .epik-brand-dot {
    width: 8px;
    height: 8px;
    border-radius: 999px;
    background: var(--_epik-accent);
    flex-shrink: 0;
  }

  :host(:state(running)) .epik-brand-dot {
    background: #e5a84b;
  }

  :host(:state(success)) .epik-brand-dot {
    background: var(--_epik-success);
  }

  :host(:state(error)) .epik-brand-dot {
    background: var(--_epik-error);
  }

  .epik-label {
    font-family: var(--_epik-font-mono);
    font-weight: 600;
    font-size: 12px;
    color: var(--_epik-fg);
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
  }

  .epik-badge {
    font-family: var(--_epik-font-mono);
    font-size: 10.5px;
    padding: 1px 6px;
    border-radius: 999px;
    border: 1px solid var(--_epik-border);
    color: var(--_epik-muted);
    background: var(--_epik-bg);
    white-space: nowrap;
  }

  .epik-actions {
    display: flex;
    align-items: center;
    gap: 6px;
    flex-shrink: 0;
  }

  .epik-btn,
  .epik-link {
    font: inherit;
    color: inherit;
    display: inline-flex;
    align-items: center;
    gap: 5px;
    border-radius: 6px;
    font-size: 12px;
    line-height: 1;
    cursor: pointer;
    text-decoration: none;
    transition: background-color 120ms ease, border-color 120ms ease, opacity 120ms ease;
  }

  .epik-btn:focus-visible,
  .epik-link:focus-visible {
    outline: 2px solid var(--_epik-accent);
    outline-offset: 2px;
  }

  .epik-btn-ghost,
  .epik-link {
    padding: 5px 8px;
    background: transparent;
    border: 1px solid transparent;
    color: var(--_epik-muted);
  }

  .epik-btn-ghost:hover,
  .epik-link:hover {
    background: var(--_epik-bg);
    border-color: var(--_epik-border);
    color: var(--_epik-fg);
  }

  .epik-btn-run {
    padding: 5px 11px;
    font-weight: 600;
    border: 1px solid transparent;
    background: var(--_epik-run-bg);
    color: #ffffff;
  }

  .epik-btn-run:hover:not(:disabled) {
    background: var(--_epik-run-bg-hover);
  }

  .epik-btn-run:disabled {
    opacity: 0.72;
    cursor: wait;
  }

  .epik-kbd {
    font-family: var(--_epik-font-mono);
    font-size: 10px;
    opacity: 0.85;
    background: rgba(0, 0, 0, 0.2);
    padding: 1px 4px;
    border-radius: 3px;
  }

  .epik-editor {
    background: var(--_epik-bg);
    min-height: var(--_epik-min-height);
    max-height: var(--_epik-max-height);
    overflow: auto;
  }

  .epik-editor .cm-editor {
    font-family: var(--_epik-font-mono);
    font-size: 13.5px;
    background: transparent;
  }

  .epik-editor .cm-scroller {
    font-family: var(--_epik-font-mono);
    overflow: auto;
  }

  .epik-stdin-panel {
    border-top: 1px solid var(--_epik-border);
    background: var(--_epik-surface-subtle);
    padding: 8px 12px;
  }

  .epik-stdin-panel[hidden] {
    display: none;
  }

  .epik-stdin-label {
    display: block;
    margin-bottom: 4px;
    font-family: var(--_epik-font-mono);
    font-size: 11px;
    color: var(--_epik-muted);
  }

  .epik-stdin-input {
    width: 100%;
    box-sizing: border-box;
    resize: vertical;
    min-height: 44px;
    padding: 6px 8px;
    border-radius: 6px;
    border: 1px solid var(--_epik-border);
    background: var(--_epik-bg);
    color: var(--_epik-fg);
    font-family: var(--_epik-font-mono);
    font-size: 12px;
    line-height: 1.45;
  }

  .epik-stdin-input:focus {
    outline: 1px solid var(--_epik-accent);
    border-color: var(--_epik-accent);
  }

  .epik-output-panel {
    border-top: 1px solid var(--_epik-border);
    background: var(--_epik-surface-subtle);
  }

  .epik-output-panel[hidden] {
    display: none;
  }

  .epik-output-header {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 8px;
    padding: 5px 12px;
    border-bottom: 1px solid var(--_epik-border);
    font-family: var(--_epik-font-mono);
    font-size: 11px;
    color: var(--_epik-muted);
  }

  .epik-output-status[data-status="success"] {
    color: var(--_epik-success);
    font-weight: 600;
  }

  .epik-output-status[data-status="error"] {
    color: var(--_epik-error);
    font-weight: 600;
  }

  .epik-output-notice {
    margin: 8px 12px 0;
    padding: 6px 10px;
    border-radius: 6px;
    border: 1px solid color-mix(in srgb, var(--_epik-accent) 45%, var(--_epik-border));
    background: color-mix(in srgb, var(--_epik-accent) 11%, transparent);
    color: var(--_epik-fg);
    font-size: 11.5px;
    line-height: 1.4;
  }

  .epik-output-notice[hidden] {
    display: none;
  }

  .epik-output-body {
    margin: 0;
    padding: 10px 14px;
    font-family: var(--_epik-font-mono);
    font-size: 12.5px;
    line-height: 1.55;
    white-space: pre-wrap;
    word-break: break-word;
    max-height: 240px;
    overflow: auto;
    color: var(--_epik-fg);
  }

  .epik-output-error {
    margin: 8px 12px 10px;
    padding: 8px 10px;
    border-radius: 6px;
    border: 1px solid var(--_epik-error);
    background: var(--_epik-error-bg);
    color: var(--_epik-error);
    font-family: var(--_epik-font-mono);
    font-size: 12px;
    line-height: 1.45;
    white-space: pre-wrap;
  }

  .epik-output-error[hidden] {
    display: none;
  }

  @container (max-width: 480px) {
    .epik-badge,
    .epik-kbd,
    .epik-link-text {
      display: none;
    }
    .epik-toolbar {
      padding: 6px 8px;
    }
  }
}
`;

let sharedStyleSheet: CSSStyleSheet | null = null;

export function applyEmbedStyles(shadow: ShadowRoot): void {
  if (typeof CSSStyleSheet !== 'undefined' && 'adoptedStyleSheets' in shadow) {
    if (!sharedStyleSheet) {
      sharedStyleSheet = new CSSStyleSheet();
      sharedStyleSheet.replaceSync(EMBED_CSS);
    }
    if (!shadow.adoptedStyleSheets.includes(sharedStyleSheet)) {
      shadow.adoptedStyleSheets = [...shadow.adoptedStyleSheets, sharedStyleSheet];
    }
    return;
  }

  if (!shadow.querySelector('style[data-epik-embed-style]')) {
    const style = document.createElement('style');
    style.setAttribute('data-epik-embed-style', '');
    style.textContent = EMBED_CSS;
    shadow.prepend(style);
  }
}
