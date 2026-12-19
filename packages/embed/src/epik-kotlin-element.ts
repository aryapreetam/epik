import { Compartment, EditorState } from '@codemirror/state';
import {
  EditorView,
  dropCursor,
  highlightActiveLine,
  highlightActiveLineGutter,
  keymap,
  lineNumbers,
} from '@codemirror/view';
import { defaultKeymap, history, historyKeymap } from '@codemirror/commands';
import {
  getIntelliJTheme,
  kotlinAutocomplete,
  kotlinIndent,
  kotlinLanguage,
  kotlinLintStyle,
  kotlinLinter,
  normalizeIndentSize,
  reindentCode,
} from '@epik-js/codemirror';
import { formatUnsupportedFallbackNotice } from '@epik-js/engine/runner';
import type {
  EmbedExecutionResult,
  EmbedFallbackPolicy,
  EmbedIndentSize,
  EmbedRunnerMode,
  EmbedThemeMode,
} from './types.js';
import { applyEmbedStyles } from './styles.js';
import { dedentCode, encodeShareHash } from './utils.js';
import { getSharedRunnerAdapter } from './worker-loader.js';

const template = typeof document !== 'undefined' ? document.createElement('template') : null;
if (template) {
  template.innerHTML = `
    <slot></slot>
    <section class="epik-shell" part="container" data-resolved-theme="dark" aria-label="Interactive Kotlin code runner">
      <div class="epik-toolbar" part="toolbar">
        <div class="epik-meta">
          <span class="epik-brand-dot" aria-hidden="true"></span>
          <span class="epik-label">Main.kt</span>
          <span class="epik-badge">Epik Local</span>
        </div>
        <div class="epik-actions">
          <button type="button" class="epik-btn epik-btn-ghost" data-action="copy" aria-label="Copy Kotlin code">Copy</button>
          <button type="button" class="epik-btn epik-btn-ghost" data-action="reset" aria-label="Reset Kotlin code">Reset</button>
          <a class="epik-link" data-action="playground" target="_blank" rel="noopener noreferrer" hidden>
            <span class="epik-link-text">Playground</span>
            <span aria-hidden="true">↗</span>
          </a>
          <button type="button" class="epik-btn epik-btn-run" part="run-button" data-action="run" aria-label="Run Kotlin code">
            <span class="epik-run-icon" aria-hidden="true">▶</span>
            <span class="epik-run-label">Run</span>
            <kbd class="epik-kbd">⌘↵</kbd>
          </button>
        </div>
      </div>
      <div class="epik-editor" part="editor"></div>
      <div class="epik-stdin-panel" part="stdin" hidden>
        <label class="epik-stdin-label" for="epik-stdin">Input (stdin)</label>
        <textarea id="epik-stdin" class="epik-stdin-input" rows="2" spellcheck="false" placeholder="Line-by-line input for readln() / readLine()"></textarea>
      </div>
      <div class="epik-output-panel" part="output" role="status" aria-live="polite" hidden>
        <div class="epik-output-header">
          <span class="epik-output-status" data-status="idle">Output</span>
          <span class="epik-output-timing"></span>
        </div>
        <div class="epik-output-notice" hidden></div>
        <pre class="epik-output-body"></pre>
        <div class="epik-output-error" hidden></div>
      </div>
    </section>
  `;
}

export type { EmbedThemeMode } from './types.js';

const BaseHTMLElement = typeof HTMLElement !== 'undefined' ? HTMLElement : (class {} as typeof HTMLElement);

export class EpikKotlinElement extends BaseHTMLElement {
  static observedAttributes = [
    'code',
    'label',
    'theme',
    'indent',
    'readonly',
    'autorun',
    'fallback',
    'runner',
    'playground-url',
    'worker-src',
    'stdin',
    'show-stdin',
  ];

  #shadow: ShadowRoot;
  #internals: ElementInternals | null = null;
  #shell!: HTMLElement;
  #labelEl!: HTMLElement;
  #badgeEl!: HTMLElement;
  #editorHost!: HTMLElement;
  #runBtn!: HTMLButtonElement;
  #runLabelEl!: HTMLElement;
  #copyBtn!: HTMLButtonElement;
  #resetBtn!: HTMLButtonElement;
  #playgroundLink!: HTMLAnchorElement;
  #stdinPanel!: HTMLElement;
  #stdinInputEl!: HTMLTextAreaElement;
  #outputPanel!: HTMLElement;
  #outputStatusEl!: HTMLElement;
  #outputTimingEl!: HTMLElement;
  #outputNoticeEl!: HTMLElement;
  #outputBodyEl!: HTMLElement;
  #outputErrorEl!: HTMLElement;
  #slotEl!: HTMLSlotElement;

  #view: EditorView | null = null;
  #themeCompartment = new Compartment();
  #readOnlyCompartment = new Compartment();
  #autocompleteCompartment = new Compartment();
  #indentCompartment = new Compartment();
  #activeIndentSize: EmbedIndentSize = 2;

  #initialCode = '';
  #initialStdin = '';
  #currentCode = '';
  #isRunning = false;
  #hasAutoRun = false;
  #isMounted = false;
  #themeObserver: MutationObserver | null = null;
  #mediaQuery: MediaQueryList | null = null;
  #copyResetTimer: ReturnType<typeof setTimeout> | null = null;

  #handleSlotChange = () => {
    if (!this.#initialCode) {
      const extracted = this.#extractLightDomCode();
      if (extracted) {
        this.#initialCode = extracted;
        this.#setEditorCode(extracted);
      }
    }
  };

  #handleThemeSignal = () => {
    this.#syncTheme();
  };

  constructor() {
    super();
    this.#shadow = this.attachShadow({ mode: 'open', delegatesFocus: true });
    if (typeof this.attachInternals === 'function') {
      this.#internals = this.attachInternals();
    }
    applyEmbedStyles(this.#shadow);
    if (template) {
      this.#shadow.append(template.content.cloneNode(true));
    }

    this.#shell = this.#shadow.querySelector('.epik-shell') as HTMLElement;
    this.#labelEl = this.#shadow.querySelector('.epik-label') as HTMLElement;
    this.#badgeEl = this.#shadow.querySelector('.epik-badge') as HTMLElement;
    this.#editorHost = this.#shadow.querySelector('.epik-editor') as HTMLElement;
    this.#runBtn = this.#shadow.querySelector('[data-action="run"]') as HTMLButtonElement;
    this.#runLabelEl = this.#shadow.querySelector('.epik-run-label') as HTMLElement;
    this.#copyBtn = this.#shadow.querySelector('[data-action="copy"]') as HTMLButtonElement;
    this.#resetBtn = this.#shadow.querySelector('[data-action="reset"]') as HTMLButtonElement;
    this.#playgroundLink = this.#shadow.querySelector('[data-action="playground"]') as HTMLAnchorElement;
    this.#stdinPanel = this.#shadow.querySelector('.epik-stdin-panel') as HTMLElement;
    this.#stdinInputEl = this.#shadow.querySelector('.epik-stdin-input') as HTMLTextAreaElement;
    this.#outputPanel = this.#shadow.querySelector('.epik-output-panel') as HTMLElement;
    this.#outputStatusEl = this.#shadow.querySelector('.epik-output-status') as HTMLElement;
    this.#outputTimingEl = this.#shadow.querySelector('.epik-output-timing') as HTMLElement;
    this.#outputNoticeEl = this.#shadow.querySelector('.epik-output-notice') as HTMLElement;
    this.#outputBodyEl = this.#shadow.querySelector('.epik-output-body') as HTMLElement;
    this.#outputErrorEl = this.#shadow.querySelector('.epik-output-error') as HTMLElement;
    this.#slotEl = this.#shadow.querySelector('slot') as HTMLSlotElement;

    this.#runBtn.addEventListener('click', () => void this.run());
    this.#resetBtn.addEventListener('click', () => this.reset());
    this.#copyBtn.addEventListener('click', () => void this.#copyCode());
    this.#slotEl.addEventListener('slotchange', this.#handleSlotChange);
  }

  get code(): string {
    return this.#view ? this.#view.state.doc.toString() : this.#currentCode;
  }

  set code(value: string) {
    const next = String(value ?? '');
    this.#currentCode = next;
    this.#setEditorCode(next);
  }

  get label(): string {
    return this.getAttribute('label') ?? 'Main.kt';
  }

  set label(value: string) {
    if (value) this.setAttribute('label', value);
    else this.removeAttribute('label');
  }

  get theme(): EmbedThemeMode {
    const raw = this.getAttribute('theme');
    if (raw === 'dark' || raw === 'light') return raw;
    return 'auto';
  }

  set theme(value: EmbedThemeMode) {
    if (value && value !== 'auto') this.setAttribute('theme', value);
    else this.removeAttribute('theme');
  }

  get indent(): EmbedIndentSize {
    return normalizeIndentSize(this.getAttribute('indent'));
  }

  set indent(value: EmbedIndentSize) {
    const normalized = normalizeIndentSize(value);
    if (normalized === 2) this.removeAttribute('indent');
    else this.setAttribute('indent', String(normalized));
  }

  get readOnly(): boolean {
    return this.hasAttribute('readonly');
  }

  set readOnly(on: boolean) {
    this.toggleAttribute('readonly', Boolean(on));
  }

  get autorun(): boolean {
    return this.hasAttribute('autorun');
  }

  set autorun(on: boolean) {
    this.toggleAttribute('autorun', Boolean(on));
  }

  get fallback(): EmbedFallbackPolicy {
    return this.getAttribute('fallback') === 'jetbrains' ? 'jetbrains' : 'never';
  }

  set fallback(value: EmbedFallbackPolicy) {
    if (value === 'jetbrains') this.setAttribute('fallback', 'jetbrains');
    else this.removeAttribute('fallback');
  }

  get runner(): EmbedRunnerMode {
    const raw = this.getAttribute('runner');
    if (raw === 'api' || raw === 'epik') return raw;
    return 'auto';
  }

  set runner(value: EmbedRunnerMode) {
    if (value && value !== 'auto') this.setAttribute('runner', value);
    else this.removeAttribute('runner');
  }

  get playgroundUrl(): string {
    return this.getAttribute('playground-url') ?? '';
  }

  set playgroundUrl(value: string) {
    if (value) this.setAttribute('playground-url', value);
    else this.removeAttribute('playground-url');
  }

  get workerSrc(): string {
    return this.getAttribute('worker-src') ?? '';
  }

  set workerSrc(value: string) {
    if (value) this.setAttribute('worker-src', value);
    else this.removeAttribute('worker-src');
  }

  get stdin(): string {
    return this.#stdinInputEl.value;
  }

  set stdin(value: string) {
    this.setAttribute('stdin', String(value ?? ''));
  }

  get showStdin(): boolean {
    return this.hasAttribute('show-stdin');
  }

  set showStdin(on: boolean) {
    this.toggleAttribute('show-stdin', Boolean(on));
  }

  connectedCallback(): void {
    this.#isMounted = true;

    if (!this.#initialCode) {
      const attrCode = this.getAttribute('code');
      const extracted = attrCode != null ? dedentCode(attrCode) : this.#extractLightDomCode();
      this.#initialCode = extracted;
      this.#currentCode = extracted;
    }

    const attrStdin = this.getAttribute('stdin') ?? '';
    this.#initialStdin = attrStdin;
    this.#stdinInputEl.value = attrStdin;

    this.#syncMetadata();
    this.#syncStdin();
    this.#mountEditorIfNeeded();
    this.#attachThemeObservers();
    this.#syncTheme();

    if (this.autorun && !this.#hasAutoRun && this.code.trim().length > 0) {
      this.#hasAutoRun = true;
      void this.run();
    }
  }

  connectedMoveCallback(): void {
    // Preserve CodeMirror state and focus across Node.moveBefore() moves.
    this.#syncTheme();
  }

  disconnectedCallback(): void {
    this.#isMounted = false;
    this.#detachThemeObservers();
    if (this.#copyResetTimer) {
      clearTimeout(this.#copyResetTimer);
      this.#copyResetTimer = null;
    }
    if (this.#view) {
      this.#view.destroy();
      this.#view = null;
    }
  }

  /** Tears down CodeMirror view, observers, and pending UI timers. */
  destroy(): void {
    this.disconnectedCallback();
  }

  attributeChangedCallback(name: string, oldVal: string | null, newVal: string | null): void {
    if (oldVal === newVal) return;
    if (name === 'code' && newVal !== null) {
      const next = dedentCode(newVal);
      if (!this.#initialCode) this.#initialCode = next;
      this.#setEditorCode(next);
    } else if (name === 'theme') {
      this.#syncTheme();
    } else if (name === 'indent') {
      this.#syncIndent();
    } else if (name === 'readonly') {
      this.#syncReadOnly();
    } else if (name === 'stdin') {
      this.#stdinInputEl.value = newVal ?? '';
      this.#syncStdin();
    } else if (name === 'show-stdin') {
      this.#syncStdin();
    } else if (name === 'label' || name === 'runner' || name === 'fallback' || name === 'playground-url') {
      this.#syncMetadata();
    }
  }

  reset(): void {
    this.#setEditorCode(this.#initialCode);
    this.#stdinInputEl.value = this.#initialStdin;
    this.#outputPanel.hidden = true;
    this.#outputNoticeEl.hidden = true;
    this.#outputNoticeEl.textContent = '';
    this.#outputBodyEl.textContent = '';
    this.#outputErrorEl.hidden = true;
    this.#outputErrorEl.textContent = '';
    this.#setVisualState('idle');
  }

  async run(): Promise<EmbedExecutionResult | null> {
    if (this.#isRunning) return null;
    const source = this.code;
    this.#isRunning = true;
    this.#setVisualState('running');
    this.#runBtn.disabled = true;
    this.#runLabelEl.textContent = 'Running…';
    this.#shell.setAttribute('aria-busy', 'true');

    this.#outputPanel.hidden = false;
    this.#outputStatusEl.dataset.status = 'running';
    this.#outputStatusEl.textContent = 'Compiling & running…';
    this.#outputTimingEl.textContent = '';
    this.#outputNoticeEl.hidden = true;
    this.#outputNoticeEl.textContent = '';
    this.#outputBodyEl.textContent = '';
    this.#outputErrorEl.hidden = true;
    this.#outputErrorEl.textContent = '';

    let streamed = '';
    try {
      const adapter = getSharedRunnerAdapter(this.workerSrc || undefined);
      const hasStdin = this.hasAttribute('stdin') || this.hasAttribute('show-stdin') || this.#stdinInputEl.value.length > 0;
      const result = await adapter.run(
        source,
        {
          fallback: this.fallback,
          ...(hasStdin ? { stdin: this.#stdinInputEl.value } : {}),
          onStdout: (chunk) => {
            streamed += chunk;
            this.#outputBodyEl.textContent = streamed;
          },
        },
        this.runner
      );

      this.#renderResult(result);
      this.dispatchEvent(
        new CustomEvent<EmbedExecutionResult>('epik-result', {
          detail: result,
          bubbles: true,
          composed: true,
        })
      );
      return result;
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : String(err);
      const failure: EmbedExecutionResult = {
        success: false,
        output: streamed,
        error: message,
        compileTimeMs: 0,
        runTimeMs: 0,
        totalTimeMs: 0,
        diagnostics: [],
        runner: 'epik',
      };
      this.#renderResult(failure);
      return failure;
    } finally {
      this.#isRunning = false;
      this.#runBtn.disabled = false;
      this.#runLabelEl.textContent = 'Run';
      this.#shell.setAttribute('aria-busy', 'false');
    }
  }

  #extractLightDomCode(): string {
    const codeNode = this.querySelector('pre > code, code, script[type="text/plain"]');
    if (codeNode?.textContent) {
      return dedentCode(codeNode.textContent);
    }
    const raw = this.textContent ?? '';
    return dedentCode(raw);
  }

  #mountEditorIfNeeded(): void {
    if (this.#view) return;
    const isDark = this.#resolveDarkMode();
    const readOnly = this.readOnly;
    this.#activeIndentSize = this.indent;

    const state = EditorState.create({
      doc: this.#currentCode,
      extensions: [
        lineNumbers(),
        highlightActiveLineGutter(),
        highlightActiveLine(),
        dropCursor(),
        history(),
        kotlinLanguage(),
        kotlinLintStyle,
        kotlinLinter({ delay: 250 }),
        this.#indentCompartment.of(kotlinIndent(this.#activeIndentSize)),
        this.#autocompleteCompartment.of(kotlinAutocomplete(!readOnly)),
        this.#themeCompartment.of(getIntelliJTheme(isDark)),
        this.#readOnlyCompartment.of([
          EditorState.readOnly.of(readOnly),
          EditorView.editable.of(!readOnly),
        ]),
        keymap.of([
          {
            key: 'Mod-Enter',
            run: () => {
              void this.run();
              return true;
            },
          },
          ...defaultKeymap,
          ...historyKeymap,
        ]),
        EditorView.updateListener.of((update) => {
          if (update.docChanged) {
            this.#currentCode = update.state.doc.toString();
            this.#syncPlaygroundLink();
          }
        }),
      ],
    });

    this.#view = new EditorView({
      state,
      parent: this.#editorHost,
      root: this.#shadow,
    });
  }

  #setEditorCode(next: string): void {
    this.#currentCode = next;
    if (this.#view) {
      const current = this.#view.state.doc.toString();
      if (current !== next) {
        this.#view.dispatch({
          changes: { from: 0, to: current.length, insert: next },
        });
      }
    }
    this.#syncPlaygroundLink();
  }

  #resolveDarkMode(): boolean {
    const mode = this.theme;
    if (mode === 'dark') return true;
    if (mode === 'light') return false;

    if (typeof document !== 'undefined') {
      const mdScheme = document.body?.getAttribute('data-md-color-scheme');
      if (mdScheme === 'slate') return true;
      if (mdScheme === 'default') return false;

      const htmlTheme =
        document.documentElement.getAttribute('data-theme') ||
        document.documentElement.getAttribute('data-color-mode');
      if (htmlTheme === 'dark') return true;
      if (htmlTheme === 'light') return false;
      if (document.documentElement.classList.contains('dark')) return true;
    }

    if (typeof window !== 'undefined' && typeof window.matchMedia === 'function') {
      return window.matchMedia('(prefers-color-scheme: dark)').matches;
    }
    return true;
  }

  #syncTheme(): void {
    const isDark = this.#resolveDarkMode();
    this.#shell.setAttribute('data-resolved-theme', isDark ? 'dark' : 'light');
    if (this.#view) {
      this.#view.dispatch({
        effects: this.#themeCompartment.reconfigure(getIntelliJTheme(isDark)),
      });
    }
  }

  #syncIndent(): void {
    const next = this.indent;
    const prev = this.#activeIndentSize;
    this.#activeIndentSize = next;
    if (prev !== next) {
      const updated = reindentCode(this.code, prev, next);
      this.#setEditorCode(updated);
    }
    if (this.#view) {
      this.#view.dispatch({
        effects: this.#indentCompartment.reconfigure(kotlinIndent(next)),
      });
    }
  }

  #syncReadOnly(): void {
    const readOnly = this.readOnly;
    if (this.#view) {
      this.#view.dispatch({
        effects: [
          this.#readOnlyCompartment.reconfigure([
            EditorState.readOnly.of(readOnly),
            EditorView.editable.of(!readOnly),
          ]),
          this.#autocompleteCompartment.reconfigure(kotlinAutocomplete(!readOnly)),
        ],
      });
    }
    this.#resetBtn.hidden = readOnly;
    this.#stdinInputEl.readOnly = readOnly;
  }

  #syncStdin(): void {
    this.#stdinPanel.hidden = !(this.hasAttribute('stdin') || this.hasAttribute('show-stdin'));
  }

  #syncMetadata(): void {
    this.#labelEl.textContent = this.label;
    if (this.runner === 'api') {
      this.#badgeEl.textContent = 'JetBrains API';
    } else if (this.fallback === 'jetbrains') {
      this.#badgeEl.textContent = 'Epik Local · Fallback';
    } else {
      this.#badgeEl.textContent = 'Epik Local';
    }
    this.#syncPlaygroundLink();
  }

  #syncPlaygroundLink(): void {
    const baseUrl = this.playgroundUrl;
    if (!baseUrl) {
      this.#playgroundLink.hidden = true;
      return;
    }
    this.#playgroundLink.hidden = false;
    this.#playgroundLink.href = `${baseUrl}${encodeShareHash(this.code)}`;
  }

  #renderResult(result: EmbedExecutionResult): void {
    this.#outputPanel.hidden = false;
    const totalMs = Math.round(result.totalTimeMs * 10) / 10;
    const engineLabel =
      result.runner === 'api'
        ? result.fallbackUsed
          ? 'JetBrains API (fallback)'
          : 'JetBrains API'
        : 'Epik Local';

    if (result.fallbackUsed) {
      this.#outputNoticeEl.hidden = false;
      this.#outputNoticeEl.textContent = formatUnsupportedFallbackNotice(result.unsupportedFeatures);
    } else {
      this.#outputNoticeEl.hidden = true;
      this.#outputNoticeEl.textContent = '';
    }

    if (result.success) {
      this.#setVisualState('success');
      this.#outputStatusEl.dataset.status = 'success';
      this.#outputStatusEl.textContent = '✓ Succeeded';
      this.#outputTimingEl.textContent = `${engineLabel} · ${totalMs}ms`;
      this.#outputBodyEl.textContent = result.output || '(no stdout)';
      this.#outputErrorEl.hidden = true;
    } else {
      this.#setVisualState('error');
      this.#outputStatusEl.dataset.status = 'error';
      this.#outputStatusEl.textContent = '✕ Failed';
      this.#outputTimingEl.textContent = `${engineLabel} · ${totalMs}ms`;
      this.#outputBodyEl.textContent = result.output;
      this.#outputErrorEl.hidden = false;
      this.#outputErrorEl.textContent = result.error || 'Execution failed';
    }
  }

  #setVisualState(state: 'idle' | 'running' | 'success' | 'error'): void {
    const states = this.#internals?.states;
    if (!states) return;
    states.delete('running');
    states.delete('success');
    states.delete('error');
    if (state !== 'idle') {
      states.add(state);
    }
  }

  async #copyCode(): Promise<void> {
    try {
      await navigator.clipboard.writeText(this.code);
      this.#copyBtn.textContent = 'Copied';
      if (this.#copyResetTimer) clearTimeout(this.#copyResetTimer);
      this.#copyResetTimer = setTimeout(() => {
        if (this.#isMounted) this.#copyBtn.textContent = 'Copy';
      }, 1500);
    } catch {
      this.#copyBtn.textContent = 'Copy failed';
    }
  }

  #attachThemeObservers(): void {
    this.#detachThemeObservers();
    if (typeof window !== 'undefined' && typeof window.matchMedia === 'function') {
      this.#mediaQuery = window.matchMedia('(prefers-color-scheme: dark)');
      this.#mediaQuery.addEventListener('change', this.#handleThemeSignal);
    }
    if (typeof MutationObserver !== 'undefined' && typeof document !== 'undefined') {
      this.#themeObserver = new MutationObserver(this.#handleThemeSignal);
      if (document.body) {
        this.#themeObserver.observe(document.body, {
          attributes: true,
          attributeFilter: ['data-md-color-scheme', 'class'],
        });
      }
      this.#themeObserver.observe(document.documentElement, {
        attributes: true,
        attributeFilter: ['data-theme', 'data-color-mode', 'class'],
      });
    }
  }

  #detachThemeObservers(): void {
    this.#mediaQuery?.removeEventListener('change', this.#handleThemeSignal);
    this.#mediaQuery = null;
    this.#themeObserver?.disconnect();
    this.#themeObserver = null;
  }
}
