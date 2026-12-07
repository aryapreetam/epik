import { ApiRunner, EpikRunner, RunnerAdapter } from '@epik-js/engine/runner';
import type { EmbedRunnerAdapter } from './types.ts';

export interface EpikEmbedConfig {
  workerUrl?: string;
  apiEndpoint?: string;
}

const capturedScriptUrl: string | undefined = (() => {
  if (typeof document !== 'undefined') {
    const current = document.currentScript as HTMLScriptElement | null;
    if (current?.src) return current.src;
  }
  try {
    if (typeof import.meta !== 'undefined' && import.meta.url) {
      return import.meta.url;
    }
  } catch {
    // Ignore in environments without import.meta.url
  }
  return undefined;
})();

let globalConfig: EpikEmbedConfig = {};
const blobUrlCache = new Map<string, Promise<string>>();
const adapterCache = new Map<string, EmbedRunnerAdapter>();

export function configureEpikEmbed(config: EpikEmbedConfig): void {
  globalConfig = { ...globalConfig, ...config };
}

export function resolveWorkerUrl(override?: string | null): string {
  if (override) {
    return typeof location !== 'undefined' ? new URL(override, location.href).href : override;
  }
  if (globalConfig.workerUrl) {
    return typeof location !== 'undefined'
      ? new URL(globalConfig.workerUrl, location.href).href
      : globalConfig.workerUrl;
  }
  if (capturedScriptUrl) {
    return new URL('./epik-worker.js', capturedScriptUrl).href;
  }
  if (typeof location !== 'undefined') {
    return new URL('./epik-worker.js', location.href).href;
  }
  return './epik-worker.js';
}

async function fetchBlobWorkerUrl(workerUrl: string): Promise<string> {
  let pending = blobUrlCache.get(workerUrl);
  if (!pending) {
    pending = fetch(workerUrl, { mode: 'cors' })
      .then((res) => {
        if (!res.ok) {
          throw new Error(`Failed to load Epik worker (${res.status} ${res.statusText}) from ${workerUrl}`);
        }
        return res.text();
      })
      .then((source) => {
        const blob = new Blob([source], { type: 'application/javascript' });
        return URL.createObjectURL(blob);
      })
      .catch((err) => {
        blobUrlCache.delete(workerUrl);
        throw err;
      });
    blobUrlCache.set(workerUrl, pending);
  }
  return pending;
}

export async function createEmbedWorker(workerUrl: string): Promise<Worker> {
  const resolved = resolveWorkerUrl(workerUrl);
  const isSameOrigin =
    typeof location !== 'undefined' && new URL(resolved, location.href).origin === location.origin;

  if (isSameOrigin) {
    return new Worker(resolved);
  }

  const blobUrl = await fetchBlobWorkerUrl(resolved);
  return new Worker(blobUrl);
}

/**
 * Returns a shared warm RunnerAdapter per worker URL so multiple embeds on one page
 * reuse a single Web Worker isolate instead of spawning a worker per embed.
 */
export function getSharedRunnerAdapter(workerSrc?: string | null): EmbedRunnerAdapter {
  const resolved = resolveWorkerUrl(workerSrc);
  let adapter = adapterCache.get(resolved);
  if (!adapter) {
    const localRunner = new EpikRunner({
      createWorker: () => createEmbedWorker(resolved),
    });
    const remoteRunner = new ApiRunner(
      globalConfig.apiEndpoint ? { endpoint: globalConfig.apiEndpoint } : undefined
    );
    adapter = new RunnerAdapter({ localRunner, remoteRunner });
    adapterCache.set(resolved, adapter);
  }
  return adapter;
}
