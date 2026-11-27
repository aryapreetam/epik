import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  BookOpen,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Code2,
  Cpu,
  ExternalLink,
  Loader2,
  Moon,
  Play,
  RotateCcw,
  Share2,
  Square,
  Sun,
  Terminal,
  Trash2,
} from 'lucide-react';
import { ApiRunner, EpikRunner, RunnerAdapter } from '@epik-js/engine/runner';
import type { ExecutionResult, FallbackPolicy, RunnerMode } from '@epik-js/engine/runner';
import EpikWorker from './epik.worker.ts?worker';
import { CodeEditor } from './components/CodeEditor.tsx';
import { DEFAULT_KOTLIN_CODE, SNIPPETS } from './snippets.ts';
import { decodeCodeFromHash, encodeCodeToHash } from './share.ts';

type PlaygroundEngineOption = 'epik' | 'epik-fallback' | 'api';

function resolveInitialCode(): string {
  if (typeof window !== 'undefined') {
    const shared = decodeCodeFromHash(window.location.hash);
    if (shared !== null) return shared;
  }
  return DEFAULT_KOTLIN_CODE;
}

export const App: React.FC = () => {
  const adapter = useMemo(() => {
    const localRunner = new EpikRunner({
      createWorker: () => new EpikWorker(),
    });
    const remoteRunner = new ApiRunner();
    return new RunnerAdapter({ localRunner, remoteRunner });
  }, []);

  const [code, setCode] = useState<string>(resolveInitialCode);
  const [selectedSnippetId, setSelectedSnippetId] = useState<string>('collections');
  const [engineOption, setEngineOption] = useState<PlaygroundEngineOption>('epik');
  const [status, setStatus] = useState<'idle' | 'running' | 'success' | 'error'>('idle');
  const [output, setOutput] = useState<string>('');
  const [lastResult, setLastResult] = useState<ExecutionResult | null>(null);
  const [isConsoleOpen, setConsoleOpen] = useState<boolean>(true);
  const [activeTab, setActiveTab] = useState<'output' | 'problems'>('output');
  const [isAutocompleteEnabled, setAutocompleteEnabled] = useState<boolean>(true);
  const [isDark, setIsDark] = useState<boolean>(true);
  const [copiedShare, setCopiedShare] = useState<boolean>(false);

  const shareTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const codeRef = useRef(code);

  useEffect(() => {
    codeRef.current = code;
  }, [code]);

  useEffect(() => {
    document.documentElement.setAttribute('data-theme', isDark ? 'dark' : 'light');
  }, [isDark]);

  useEffect(() => {
    const onHashChange = () => {
      const decoded = decodeCodeFromHash(window.location.hash);
      if (decoded !== null) {
        setCode(decoded);
      }
    };
    window.addEventListener('hashchange', onHashChange);
    return () => window.removeEventListener('hashchange', onHashChange);
  }, []);

  useEffect(() => {
    return () => {
      adapter.terminate();
      if (shareTimerRef.current) clearTimeout(shareTimerRef.current);
    };
  }, [adapter]);

  const runCode = useCallback(async () => {
    if (status === 'running') return;
    setStatus('running');
    setOutput('');
    setConsoleOpen(true);
    setActiveTab('output');

    const mode: RunnerMode = engineOption === 'api' ? 'api' : 'epik';
    const fallback: FallbackPolicy = engineOption === 'epik-fallback' ? 'jetbrains' : 'never';

    try {
      const result = await adapter.run(
        codeRef.current,
        {
          fallback,
          onStdout: (chunk) => {
            setOutput((prev) => prev + chunk);
          },
        },
        mode
      );

      setLastResult(result);
      setOutput(result.output);
      setStatus(result.success ? 'success' : 'error');
      setActiveTab(result.success ? 'output' : 'problems');
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : 'Execution error occurred';
      setLastResult({
        success: false,
        output: '',
        compileTimeMs: 0,
        runTimeMs: 0,
        totalTimeMs: 0,
        diagnostics: [{ line: 1, col: 1, message, severity: 'error' }],
        error: message,
        runner: mode === 'api' ? 'api' : 'epik',
      });
      setStatus('error');
      setActiveTab('problems');
    }
  }, [adapter, engineOption, status]);

  const stopExecution = useCallback(() => {
    adapter.terminate();
    setStatus('idle');
  }, [adapter]);

  const handleShare = useCallback(async () => {
    const hash = encodeCodeToHash(codeRef.current);
    window.history.replaceState(null, '', hash);
    const fullUrl = `${window.location.origin}${window.location.pathname}${hash}`;
    try {
      await navigator.clipboard.writeText(fullUrl);
      setCopiedShare(true);
      if (shareTimerRef.current) clearTimeout(shareTimerRef.current);
      shareTimerRef.current = setTimeout(() => setCopiedShare(false), 1800);
    } catch {
      // URL hash is still updated even if clipboard permission is unavailable
      setCopiedShare(true);
      if (shareTimerRef.current) clearTimeout(shareTimerRef.current);
      shareTimerRef.current = setTimeout(() => setCopiedShare(false), 1800);
    }
  }, []);

  const handleReset = useCallback(() => {
    const snippet = SNIPPETS.find((s) => s.id === selectedSnippetId) ?? SNIPPETS[0];
    setCode(snippet.code);
    setOutput('');
    setLastResult(null);
    setStatus('idle');
    if (window.location.hash) {
      window.history.replaceState(null, '', window.location.pathname);
    }
  }, [selectedSnippetId]);

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key === 'Enter') {
        e.preventDefault();
        void runCode();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [runCode]);

  const isRunning = status === 'running';
  const engineStatusLabel = isRunning
    ? engineOption === 'api'
      ? 'Executing on JetBrains API…'
      : 'Compiling & running locally…'
    : engineOption === 'api'
    ? 'JetBrains API Ready'
    : engineOption === 'epik-fallback'
    ? 'Epik Local + Fallback Ready'
    : 'Epik Local Ready';

  return (
    <div className="pg-root">
      <header className="pg-header">
        <div className="pg-header-left">
          <a href="../" className="pg-brand" title="Back to Epik Documentation">
            <img src="./favicon.svg" alt="" className="pg-logo" width={24} height={24} />
            <span className="pg-brand-name">Epik</span>
            <span className="pg-brand-tag">Playground</span>
          </a>

          <div className="pg-file-tab">
            <Code2 size={13} className="pg-accent-icon" />
            <span>Main.kt</span>
          </div>

          <div className="pg-control-group">
            <label htmlFor="snippet-select" className="pg-label-muted">
              Example
            </label>
            <select
              id="snippet-select"
              aria-label="Example Kotlin snippet"
              className="pg-select"
              value={selectedSnippetId}
              onChange={(e) => {
                const next = SNIPPETS.find((s) => s.id === e.target.value);
                if (next) {
                  setSelectedSnippetId(next.id);
                  setCode(next.code);
                  setOutput('');
                  setLastResult(null);
                  setStatus('idle');
                }
              }}
            >
              {SNIPPETS.map((snippet) => (
                <option key={snippet.id} value={snippet.id}>
                  {snippet.name}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="pg-header-right">
          <div className="pg-engine-box">
            <Cpu size={13} className="pg-muted-icon" />
            <select
              aria-label="Execution Engine"
              title="Execution Engine"
              className="pg-select-bare"
              value={engineOption}
              onChange={(e) => setEngineOption(e.target.value as PlaygroundEngineOption)}
            >
              <option value="epik">Epik Local (Browser)</option>
              <option value="epik-fallback">Epik Local + JetBrains Fallback</option>
              <option value="api">JetBrains API (Remote)</option>
            </select>
          </div>

          <label className="pg-checkbox-pill" title="Toggle Kotlin Autocomplete (Ctrl+Space)">
            <input
              type="checkbox"
              checked={isAutocompleteEnabled}
              onChange={() => setAutocompleteEnabled((v) => !v)}
            />
            <span>Autocomplete</span>
          </label>

          <button
            type="button"
            className="pg-btn pg-btn-ghost"
            onClick={() => void handleShare()}
            title="Copy shareable #code= permalink"
          >
            {copiedShare ? <Check size={14} className="pg-success-icon" /> : <Share2 size={14} />}
            <span className="pg-hide-sm">{copiedShare ? 'Copied' : 'Share'}</span>
          </button>

          <button
            type="button"
            className="pg-btn pg-btn-icon"
            onClick={() => setIsDark((d) => !d)}
            title={isDark ? 'Switch to Light Theme' : 'Switch to Dark Theme'}
            aria-label={isDark ? 'Switch to Light Theme' : 'Switch to Dark Theme'}
          >
            {isDark ? <Sun size={14} /> : <Moon size={14} />}
          </button>

          <button
            type="button"
            className="pg-btn pg-btn-icon"
            onClick={handleReset}
            title="Reset code to selected example"
            aria-label="Reset code"
          >
            <RotateCcw size={14} />
          </button>

          <a href="../" className="pg-btn pg-btn-ghost pg-hide-md" title="Read Epik Documentation">
            <BookOpen size={14} />
            <span>Docs</span>
          </a>

          {isRunning ? (
            <button
              type="button"
              onClick={stopExecution}
              className="pg-btn pg-btn-stop"
              title="Stop execution"
            >
              <Square size={12} fill="currentColor" />
              <span>Stop</span>
            </button>
          ) : (
            <button
              type="button"
              onClick={() => void runCode()}
              className="pg-btn pg-btn-run"
              title="Run Code (⌘+Enter)"
            >
              <Play size={13} fill="currentColor" />
              <span>Run</span>
              <kbd className="pg-kbd">⌘↵</kbd>
            </button>
          )}
        </div>
      </header>

      <main className="pg-editor-area">
        <CodeEditor
          value={code}
          onChange={setCode}
          onRun={() => void runCode()}
          isDark={isDark}
          autocompleteEnabled={isAutocompleteEnabled}
        />
      </main>

      <section className={`pg-console ${isConsoleOpen ? 'is-open' : 'is-collapsed'}`}>
        <div className="pg-console-bar">
          <div className="pg-console-tabs">
            <button
              type="button"
              className={`pg-tab ${activeTab === 'output' && isConsoleOpen ? 'is-active' : ''}`}
              onClick={() => {
                setConsoleOpen(true);
                setActiveTab('output');
              }}
            >
              <Terminal size={12} className="pg-success-icon" />
              <span>Run / Output</span>
              {status === 'success' && <span className="pg-dot pg-dot-success" />}
            </button>

            <button
              type="button"
              className={`pg-tab ${activeTab === 'problems' && isConsoleOpen ? 'is-active' : ''}`}
              onClick={() => {
                setConsoleOpen(true);
                setActiveTab('problems');
              }}
            >
              <AlertCircle
                size={12}
                className={lastResult && lastResult.diagnostics.length > 0 ? 'pg-error-icon' : 'pg-muted-icon'}
              />
              <span>Problems</span>
              {lastResult && lastResult.diagnostics.length > 0 && (
                <span className="pg-count-badge">{lastResult.diagnostics.length}</span>
              )}
            </button>
          </div>

          <div className="pg-console-meta">
            {lastResult && (
              <div className="pg-telemetry pg-hide-sm">
                {lastResult.success ? (
                  <span className="pg-status-ok">
                    <CheckCircle2 size={12} />
                    <span>0 errors</span>
                  </span>
                ) : (
                  <span className="pg-status-err">
                    <AlertCircle size={12} />
                    <span>{lastResult.diagnostics.length || 1} error(s)</span>
                  </span>
                )}
                <span>·</span>
                <span>{Math.round(lastResult.totalTimeMs * 10) / 10}ms</span>
                <span>·</span>
                <span>
                  {lastResult.runner === 'api'
                    ? lastResult.fallbackUsed
                      ? 'JetBrains API (fallback)'
                      : 'JetBrains API'
                    : 'Epik Local'}
                </span>
              </div>
            )}

            <button
              type="button"
              className="pg-btn pg-btn-icon-sm"
              onClick={() => {
                setOutput('');
                setLastResult(null);
                setStatus('idle');
              }}
              title="Clear Console"
              aria-label="Clear Console"
            >
              <Trash2 size={12} />
            </button>

            <button
              type="button"
              className="pg-btn pg-btn-icon-sm"
              onClick={() => setConsoleOpen((o) => !o)}
              title={isConsoleOpen ? 'Collapse console' : 'Expand console'}
              aria-label={isConsoleOpen ? 'Collapse console' : 'Expand console'}
            >
              {isConsoleOpen ? <ChevronDown size={14} /> : <ChevronUp size={14} />}
            </button>
          </div>
        </div>

        {isConsoleOpen && (
          <div className="pg-console-body" role="status" aria-live="polite">
            {activeTab === 'output' ? (
              <div className="pg-output-content">
                {lastResult && (
                  <div className="pg-run-banner">
                    <span>
                      {lastResult.runner === 'api'
                        ? 'remote://api.kotlinlang.org Main.kt'
                        : 'epik://local-worker Main.kt'}
                    </span>
                    <span>
                      compile: {Math.round(lastResult.compileTimeMs * 10) / 10}ms · run:{' '}
                      {Math.round(lastResult.runTimeMs * 10) / 10}ms · total:{' '}
                      {Math.round(lastResult.totalTimeMs * 10) / 10}ms
                    </span>
                  </div>
                )}

                {isRunning && (
                  <div className="pg-running-row">
                    <Loader2 size={13} className="pg-spin" />
                    <span>
                      {engineOption === 'api'
                        ? 'Sending code to JetBrains remote compiler API…'
                        : 'Compiling & executing in warm Epik Web Worker…'}
                    </span>
                  </div>
                )}

                {output ? (
                  <pre className="pg-stdout">{output}</pre>
                ) : !isRunning && !lastResult?.error ? (
                  <div className="pg-placeholder">
                    Press Run or ⌘+Enter to execute Kotlin directly in your browser. Try typing{' '}
                    <code>numbers.</code> for IntelliJ-style stdlib autocomplete.
                  </div>
                ) : null}

                {lastResult?.error && <div className="pg-error-box">{lastResult.error}</div>}

                {lastResult && (
                  <div className="pg-exit-row">
                    Process finished with exit code {lastResult.success ? 0 : 1}
                  </div>
                )}
              </div>
            ) : (
              <div className="pg-problems-content">
                {lastResult && lastResult.diagnostics.length > 0 ? (
                  lastResult.diagnostics.map((diag, idx) => (
                    <div key={idx} className="pg-problem-row">
                      <AlertCircle size={14} className="pg-error-icon" />
                      <div>
                        <strong>
                          Line {diag.line}:{diag.col} —{' '}
                        </strong>
                        <span>{diag.message}</span>
                      </div>
                    </div>
                  ))
                ) : (
                  <div className="pg-placeholder-center">No problems found in Main.kt</div>
                )}
              </div>
            )}
          </div>
        )}
      </section>

      <footer className="pg-footer">
        <div className="pg-footer-left">
          <span className="pg-status-indicator">
            <span
              className={`pg-dot ${
                isRunning ? 'pg-dot-running' : status === 'error' ? 'pg-dot-error' : 'pg-dot-success'
              }`}
            />
            <span className="pg-footer-strong">{engineStatusLabel}</span>
          </span>
          <span className="pg-sep">·</span>
          <span>@epik-js/engine · kotlin-stdlib-js 1.9.25</span>
        </div>

        <div className="pg-footer-right">
          <a
            href="https://github.com/aryapreetam/epik"
            target="_blank"
            rel="noopener noreferrer"
            className="pg-footer-link"
          >
            <span>GitHub</span>
            <ExternalLink size={11} />
          </a>
        </div>
      </footer>
    </div>
  );
};

export default App;
