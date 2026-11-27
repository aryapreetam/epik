import type { Completion, CompletionContext, CompletionResult } from '@codemirror/autocomplete';
import { snippet } from '@codemirror/autocomplete';
import { STDLIB_SCHEMA, type SchemaEntry } from './stdlib-schema.ts';
import { inspectTokenContext, type KnownType, type VisibleSymbol } from './token-inspector.ts';

const typeMap = STDLIB_SCHEMA.types;

/**
 * Render an IntelliJ Quick Documentation DOM panel for a completion entry
 */
export function renderKDocInfo(entry: SchemaEntry): Node {
  const container = document.createElement('div');
  container.className = 'cm-intellij-doc';

  const header = document.createElement('div');
  header.className = 'cm-intellij-doc-header';

  const badge = document.createElement('span');
  badge.className = `cm-intellij-doc-badge cm-intellij-doc-badge-${entry.kind}`;
  badge.textContent = entry.kind === 'ext' ? 'extension fun' : entry.kind === 'p' ? 'val' : 'fun';

  const sig = document.createElement('div');
  sig.className = 'cm-intellij-doc-sig';
  
  const nameSpan = document.createElement('span');
  nameSpan.className = 'cm-intellij-doc-name';
  nameSpan.textContent = entry.name;

  const paramsSpan = document.createElement('span');
  paramsSpan.className = 'cm-intellij-doc-params';
  paramsSpan.textContent = entry.params;

  const retSpan = document.createElement('span');
  retSpan.className = 'cm-intellij-doc-ret';
  retSpan.textContent = entry.returnType ? `: ${entry.returnType}` : '';

  sig.appendChild(nameSpan);
  sig.appendChild(paramsSpan);
  sig.appendChild(retSpan);

  header.appendChild(badge);
  header.appendChild(sig);
  container.appendChild(header);

  if (entry.doc) {
    const divider = document.createElement('div');
    divider.className = 'cm-intellij-doc-divider';
    container.appendChild(divider);

    const body = document.createElement('div');
    body.className = 'cm-intellij-doc-body';
    body.textContent = entry.doc;
    container.appendChild(body);
  }

  return container;
}

/**
 * Debounced KDoc provider: delays popup rendering by 300ms so fast navigation
 * does not cause flickering popups, matching IntelliJ Quick Documentation behavior.
 */
function debouncedKDoc(entry: SchemaEntry, delayMs = 300): () => Promise<Node> {
  return () =>
    new Promise((resolve) => {
      setTimeout(() => {
        resolve(renderKDocInfo(entry));
      }, delayMs);
    });
}

/**
 * Build a CodeMirror completion object with tabstop snippet and debounced KDocs info
 */
function createCompletionFromSchema(entry: SchemaEntry, baseBoost = 0): Completion {
  const isLambda = entry.params.includes('->');
  const isNoArg = entry.params === '()' || entry.params === '';
  const isProperty = entry.kind === 'p';

  let applyHandler: Completion['apply'] = entry.name;
  if (!isProperty) {
    if (isLambda) {
      // Place cursor inside the braces
      applyHandler = snippet(`${entry.name} { #{1} }`);
    } else if (isNoArg) {
      // Place cursor right after the parentheses
      applyHandler = snippet(`${entry.name}()#{0}`);
    } else {
      // Place cursor inside the parentheses for arguments
      applyHandler = snippet(`${entry.name}(#{1})`);
    }
  }

  return {
    label: entry.name,
    detail: `${entry.params} : ${entry.returnType}`,
    type: entry.kind === 'ext' ? 'extension' : entry.kind === 'p' ? 'property' : 'function',
    boost: baseBoost,
    info: debouncedKDoc(entry, 300),
    apply: applyHandler,
  };
}

function userCompletions(symbols: VisibleSymbol[]): Completion[] {
  return symbols.filter(symbol => symbol.name !== 'main').map(symbol => ({
    label: symbol.name,
    detail: `${symbol.kind === 'function' || symbol.kind === 'class' ? symbol.kind : symbol.isVal ? 'val' : 'var'}: ${symbol.type}`,
    type: symbol.kind === 'function' ? 'function' : symbol.kind === 'class' ? 'class' : 'variable',
    boost: 20,
    apply: symbol.kind === 'function' ? snippet(`${symbol.name}(#{1})`) : symbol.name,
  }));
}

export function kotlinCompletionSource(context: CompletionContext): CompletionResult | null {
  if (context.state.readOnly) return null;
  const doc = context.state.doc.toString();
  const pos = context.pos;

  const inspection = inspectTokenContext(doc, pos);
  if (!inspection) return null;

  const { contextType, receiverType, query, from } = inspection;

  // 1. Member completion (after a dot, e.g. "numbers." or "numbers.su" or "listOf().")
  if (contextType === 'member') {
    const options: Completion[] = [];
    const seen = new Set<string>();
    const targetType: KnownType = receiverType || 'Any';

    // If targetType is resolved to a specific standard type
    if (targetType !== 'Any') {
      const typeEntries = typeMap[targetType] || [];
      for (const entry of typeEntries) {
        if (!seen.has(entry.name)) {
          seen.add(entry.name);
          const startsWith = query && entry.name.toLowerCase().startsWith(query.toLowerCase());
          const boost = startsWith ? 30 : 15;
          options.push(createCompletionFromSchema(entry, boost));
        }
      }
    } else {
      // Receiver type is ambiguous: present union of standard member methods across common types
      const commonTypes: KnownType[] = ['String', 'List', 'Map', 'Set', 'Int'];
      for (const type of commonTypes) {
        const typeEntries = typeMap[type] || [];
        for (const entry of typeEntries) {
          if (!seen.has(entry.name)) {
            seen.add(entry.name);
            const startsWith = query && entry.name.toLowerCase().startsWith(query.toLowerCase());
            const boost = startsWith ? 20 : 5;
            options.push(createCompletionFromSchema(entry, boost));
          }
        }
      }
    }

    // Universal scope functions (Any: let, also, apply, run, takeIf, toString, hashCode, equals, etc.)
    const anyEntries = typeMap['Any'] || [];
    for (const entry of anyEntries) {
      if (!seen.has(entry.name)) {
        seen.add(entry.name);
        const startsWith = query && entry.name.toLowerCase().startsWith(query.toLowerCase());
        const boost = startsWith ? 18 : 8;
        options.push(createCompletionFromSchema(entry, boost));
      }
    }

    return {
      from,
      options,
      filter: true,
      validFor: /^[a-zA-Z0-9_]*$/,
    };
  }

  // 2. Top-level completion (typing words like "lis", "pri", "val")
  if (contextType === 'topLevel') {
    if (!context.explicit && query.length === 0) {
      return null;
    }

    const options: Completion[] = [];
    const seen = new Set<string>();

    const userSymbols = userCompletions(inspection.symbols);
    for (const sym of userSymbols) {
      if (!seen.has(sym.label)) {
        seen.add(sym.label);
        options.push(sym);
      }
    }

    // Top-level functions from schema (listOf, println, mapOf, repeat, etc.)
    const topLevelList = STDLIB_SCHEMA.topLevel;
    for (const entry of topLevelList) {
      if (!seen.has(entry.name)) {
        seen.add(entry.name);
        const isFunc = entry.kind === 'f';
        const startsWith = query && entry.name.toLowerCase().startsWith(query.toLowerCase());
        const boost = startsWith ? 20 : 10;
        
        let applyHandler: Completion['apply'] = entry.name;
        if (isFunc || entry.kind === 'c') {
          if (entry.params === '()') {
            applyHandler = snippet(`${entry.name}()#{0}`);
          } else {
            applyHandler = snippet(`${entry.name}(#{1})`);
          }
        }

        options.push({
          label: entry.name,
          detail: `${entry.params} : ${entry.returnType}`,
          type: isFunc ? 'function' : 'class',
          boost,
          info: debouncedKDoc(entry, 300),
          apply: applyHandler,
        });
      }
    }

    // Math top-level functions (sqrt, max, min, log, round, floor, etc.)
    const mathEntries = typeMap['Math'] || [];
    for (const entry of mathEntries) {
      if (!seen.has(entry.name)) {
        seen.add(entry.name);
        options.push({
          label: entry.name,
          detail: `${entry.params} : ${entry.returnType}`,
          type: 'function',
          boost: 6,
          info: debouncedKDoc(entry, 300),
          apply: snippet(`${entry.name}(#{1})`),
        });
      }
    }

    // Kotlin types
    for (const tName of STDLIB_SCHEMA.typesList) {
      if (!seen.has(tName)) {
        seen.add(tName);
        options.push({
          label: tName,
          detail: 'type',
          type: 'class',
          boost: 5,
        });
      }
    }

    // Kotlin keywords
    for (const kw of STDLIB_SCHEMA.keywords) {
      if (!seen.has(kw)) {
        seen.add(kw);
        options.push({
          label: kw,
          detail: 'keyword',
          type: 'keyword',
          boost: 2,
        });
      }
    }

    return {
      from,
      options,
      filter: true,
      validFor: /^[a-zA-Z0-9_]*$/,
    };
  }

  return null;
}
