import { diagnostic, type AccessorDecl, type Argument, type Node, type Parameter, type Program, type Span, type SuperType, type Token } from './ast.js';

class ParseError extends Error {
  readonly token: Token;
  constructor(message: string, token: Token) { super(message); this.token = token; }
}
const operators = ['===', '!==', '..<', '?.', '?:', '!!', '++', '--', '+=', '-=', '*=', '/=', '%=', '==', '!=', '<=', '>=', '&&', '||', '->', '..', '::', '!in', '!is'];
const precedence: Record<string, number> = { '=': 1, '+=': 1, '-=': 1, '*=': 1, '/=': 1, '%=': 1, '?:': 2, '||': 3, '&&': 4, '==': 5, '!=': 5, '===': 5, '!==': 5, '<': 6, '>': 6, '<=': 6, '>=': 6, in: 6, '!in': 6, is: 6, '!is': 6, to: 7, and: 7, or: 7, xor: 7, shl: 7, shr: 7, ushr: 7, until: 8, downTo: 8, step: 8, '..': 8, '..<': 8, '+': 9, '-': 9, '*': 10, '/': 10, '%': 10, as: 11 };

function stringEnd(source: string, from: number): number {
  const quote = source[from];
  const triple = source.startsWith('"""', from);
  let i = from + (triple ? 3 : 1);
  while (i < source.length) {
    if (triple && source.startsWith('"""', i)) return i + 3;
    if (!triple && source[i] === quote) return i + 1;
    if (!triple && source[i] === '\\') { i += 2; continue; }
    if (quote === '"' && source.startsWith('${', i)) {
      i += 2;
      let depth = 1;
      while (i < source.length && depth) {
        if (source[i] === '"' || source[i] === "'") { i = stringEnd(source, i); continue; }
        if (source[i] === '{') depth++;
        if (source[i] === '}') depth--;
        i++;
      }
      continue;
    }
    i++;
  }
  throw new ParseError('Unterminated string literal', { kind: 'string', text: source.slice(from), start: from, end: source.length });
}
export function tokenize(source: string, offset = 0): Token[] {
  const tokens: Token[] = [];
  let i = 0;
  const push = (kind: Token['kind'], start: number, end: number, text = source.slice(start, end)) => tokens.push({ kind, text, start: start + offset, end: end + offset });
  while (i < source.length) {
    const start = i;
    const c = source[i];
    if (c === '\n') { push('newline', i, ++i); continue; }
    if (/\s/.test(c)) { i++; continue; }
    if (source.startsWith('//', i)) { while (i < source.length && source[i] !== '\n') i++; continue; }
    if (source.startsWith('/*', i)) {
      i += 2;
      let depth = 1;
      while (i < source.length && depth) {
        if (source.startsWith('/*', i)) { depth++; i += 2; }
        else if (source.startsWith('*/', i)) { depth--; i += 2; }
        else { if (source[i] === '\n') push('newline', i, i + 1); i++; }
      }
      if (depth) throw new ParseError('Unterminated block comment', { kind: 'symbol', text: '/*', start, end: i });
      continue;
    }
    if (c === '"' || c === "'") { i = stringEnd(source, i); push(c === '"' ? 'string' : 'char', start, i); continue; }
    if (c === '`') {
      i = source.indexOf('`', start + 1);
      if (i < 0) throw new ParseError('Unterminated escaped identifier', { kind: 'id', text: '', start, end: source.length });
      push('id', start, ++i, source.slice(start + 1, i - 1)); continue;
    }
    if (/[A-Za-z_]/.test(c)) { while (i < source.length && /[A-Za-z_0-9]/.test(source[i])) i++; push('id', start, i); continue; }
    if (/\d/.test(c)) {
      const text = /^(?:0[xX][0-9a-fA-F_]+|0[bB][01_]+|\d[\d_]*(?:\.(?!\.)\d[\d_]*)?(?:[eE][+-]?\d+)?)[lLfF]?/.exec(source.slice(i))![0];
      i += text.length; push('number', start, i); continue;
    }
    const op = operators.find(op => source.startsWith(op, i));
    i += op?.length ?? 1; push('symbol', start, i);
  }
  push('eof', source.length, source.length, '<eof>');
  return tokens;
}

export class KotlinParser {
  private tokens: Token[];
  private pos = 0;
  readonly program: Program;
  readonly source: string;
  constructor(source: string, offset = 0, wholeSource = source) {
    this.source = source;
    this.program = { source: wholeSource, body: [], diagnostics: [] };
    try { this.tokens = tokenize(source, offset); }
    catch (error) {
      if (!(error instanceof ParseError)) throw error;
      this.program.diagnostics.push(diagnostic(wholeSource, error.token, error.message));
      this.tokens = [{ kind: 'eof', text: '<eof>', start: source.length, end: source.length }];
    }
  }
  private get current() { return this.tokens[this.pos]; }
  private get previous() { return this.tokens[Math.max(0, this.pos - 1)]; }
  private at(text: string) { return this.current.text === text; }
  private take() { return this.tokens[this.pos++]; }
  private match(text: string) { if (this.at(text)) { this.take(); return true; } return false; }
  private expect(text: string) { if (!this.at(text)) this.fail(`Expected '${text}', found '${this.current.text}'`); return this.take(); }
  private fail(message: string): never { throw new ParseError(message, this.current); }
  private lines() { while (this.current.kind === 'newline' || this.at(';')) this.take(); }
  private name() { if (this.current.kind !== 'id') this.fail('Expected identifier'); return this.take().text; }
  parse(): Program {
    this.program.body = this.statements('<eof>');
    return this.program;
  }
  private reportUnsupported(span: Span, feature: string, message: string) {
    this.program.diagnostics.push(diagnostic(this.program.source, span, message, { kind: 'unsupported', feature }));
  }
  private skipBalanced(open: string, close: string) {
    if (!this.match(open)) return;
    let depth = 1;
    while (depth > 0 && this.current.kind !== 'eof') {
      if (this.at(open)) depth++;
      else if (this.at(close)) depth--;
      this.take();
    }
  }
  private callArgs(): Argument[] {
    this.expect('('); this.lines(); const args: Argument[] = [];
    while (!this.at(')') && this.current.kind !== 'eof') {
      let name: string | undefined;
      if (this.current.kind === 'id' && this.tokens[this.pos + 1].text === '=') { name = this.take().text; this.take(); }
      this.lines();
      const spread = this.match('*');
      args.push({ name, value: this.expression(2), ...(spread ? { spread: true } : {}) }); this.lines(); if (!this.match(',')) break; this.lines();
    }
    this.expect(')');
    return args;
  }
  private parseTypeParams(allowReified: boolean): { names: string[]; bounds: Record<string, string> } {
    if (!this.match('<')) return { names: [], bounds: {} };
    const names: string[] = [];
    const bounds: Record<string, string> = {};
    do {
      this.lines();
      while (this.at('reified') || this.at('in') || this.at('out')) {
        const tok = this.take();
        if (allowReified && tok.text === 'reified') {
          this.reportUnsupported(tok, 'reified-type-parameter', "Reified type parameters ('reified') are not supported in Epik local execution");
        } else if (tok.text === 'in' || tok.text === 'out') {
          this.reportUnsupported(tok, 'variance-projection', `Generic variance modifier ('${tok.text}') is not yet supported in Epik local execution`);
        }
      }
      if (this.at('>')) break;
      const name = this.name();
      names.push(name);
      if (this.match(':')) bounds[name] = this.type();
      this.lines();
    } while (this.match(','));
    this.expect('>');
    return { names, bounds };
  }
  private scanTypeParams(allowReified: boolean) {
    this.parseTypeParams(allowReified);
  }
  private checkImport(start: number) {
    const parts: string[] = [];
    let hasAlias = false;
    while (this.current.kind !== 'newline' && this.current.text !== ';' && this.current.kind !== 'eof') {
      const tok = this.take();
      if (tok.text === 'as') { hasAlias = true; break; }
      parts.push(tok.text);
    }
    while (this.current.kind !== 'newline' && this.current.text !== ';' && this.current.kind !== 'eof') this.take();
    const span = { start, end: this.previous.end };
    if (hasAlias) {
      this.reportUnsupported(span, 'import-alias', 'Import aliases are not yet supported in Epik local execution');
      return;
    }
    const path = parts.join('');
    if (!path) return;
    if (/^(?:kotlin\.reflect\.|java\.lang\.reflect\.)/.test(path)) {
      this.reportUnsupported(span, 'reflection', `Reflection import '${path}' is not supported in Epik local execution`);
      return;
    }
    const allowed = /^(?:kotlin\.(?!js\.|wasm\.|coroutines\.intrinsics\.)|kotlinx\.coroutines\.|java\.lang\.)/.test(path) ||
      path === 'java.util.*' ||
      ['java.util.PriorityQueue', 'java.util.TreeMap', 'java.util.TreeSet', 'java.util.ArrayDeque', 'java.util.HashMap', 'java.util.LinkedHashMap', 'java.util.HashSet', 'java.util.LinkedHashSet', 'java.util.ArrayList', 'java.util.Comparator'].includes(path);
    if (allowed) return;
    if (/^(?:java\.|javax\.|kotlin\.js\.|kotlin\.wasm\.|kotlin\.coroutines\.intrinsics\.)/.test(path)) {
      this.reportUnsupported(span, 'jvm-platform-api', `Import '${path}' requires platform APIs not available in Epik local execution`);
      return;
    }
    this.reportUnsupported(span, 'external-import', `Import '${path}' is not supported in Epik local execution`);
  }
  private parseReturn(start: number, inExpression: boolean): Node {
    const label = this.match('@') ? this.name() : undefined;
    const stops = inExpression ? ['\n', ';', '}', ')', ',', ']', '<eof>'] : ['\n', ';', '}', '<eof>'];
    const value = stops.includes(this.current.text) ? undefined : this.expression();
    return { kind: 'return', value, label, start, end: this.previous.end };
  }
  private parseJump(tok: Token, start: number): Node {
    if (this.match('@')) {
      const lbl = this.name();
      this.reportUnsupported({ start, end: this.previous.end }, 'labeled-loop', `Labeled jump '${tok.text}@${lbl}' is not yet supported in Epik local execution`);
    }
    return { kind: tok.text as 'break' | 'continue', start, end: this.previous.end };
  }
  private skipLine(): void {
    while (this.current.kind !== 'newline' && this.current.text !== ';' && this.current.kind !== 'eof') this.take();
  }
  private statement(inClass = false, inInterface = false): Node {
    this.lines();
    const start = this.current.start;
    if (this.current.kind === 'id' && !['return', 'break', 'continue'].includes(this.current.text) && this.tokens[this.pos + 1]?.text === '@') {
      const labelTok = this.take();
      this.take();
      if (labelTok.text === 'this' || labelTok.text === 'super') {
        if (this.current.kind === 'id') this.take();
        this.skipLine();
        this.reportUnsupported({ start: labelTok.start, end: this.previous.end }, 'qualified-this', `Qualified '${labelTok.text}@...' expression is not yet supported in Epik local execution`);
        return { kind: 'block', statements: [], start: labelTok.start, end: this.previous.end };
      }
      this.reportUnsupported({ start: labelTok.start, end: this.previous.end }, 'labeled-loop', `Statement label '${labelTok.text}@' is not yet supported in Epik local execution`);
      return this.statement(inClass, inInterface);
    }
    if (this.match('@')) {
      const nameTok = this.current.kind === 'id' ? this.take() : this.current;
      if (this.match(':') && this.current.kind === 'id') this.take();
      if (this.at('(')) this.skipBalanced('(', ')');
      this.reportUnsupported({ start, end: this.previous.end }, 'annotations', `Annotations ('@${nameTok.text}') are not supported in Epik local execution`);
      return { kind: 'block', statements: [], start, end: this.previous.end };
    }
    if (this.at('package')) {
      while (this.current.kind !== 'newline' && this.current.text !== ';' && this.current.kind !== 'eof') this.take();
      return { kind: 'block', statements: [], start, end: this.previous.end };
    }
    if (this.match('import')) {
      this.checkImport(start);
      return { kind: 'block', statements: [], start, end: this.previous.end };
    }
    if (inClass && this.at('init') && this.tokens[this.pos + 1]?.text === '{') {
      this.take();
      const body = this.block();
      return { kind: 'init', body, start, end: body.end };
    }
    if (this.match('typealias')) {
      while (this.current.kind !== 'newline' && this.current.text !== ';' && this.current.kind !== 'eof') this.take();
      this.reportUnsupported({ start, end: this.previous.end }, 'typealias', "Type aliases ('typealias') are not yet supported in Epik local execution");
      return { kind: 'block', statements: [], start, end: this.previous.end };
    }
    const modifierSet = new Set(['suspend', 'data', 'sealed', 'enum', 'open', 'override', 'private', 'public', 'internal', 'protected', 'inline', 'value', 'inner', 'tailrec', 'operator', 'abstract', 'const', 'lateinit', 'companion', 'expect', 'actual', 'external', 'annotation', 'infix']);
    const declFollow = new Set(['fun', 'class', 'object', 'interface', 'val', 'var', 'constructor', ...modifierSet]);
    const modifiers: string[] = [];
    while (modifierSet.has(this.current.text)) {
      let look = this.pos + 1;
      while (this.tokens[look]?.kind === 'newline') look++;
      const next = this.tokens[look]?.text;
      if (!next || !declFollow.has(next)) break;
      modifiers.push(this.take().text);
      this.lines();
    }
    if (modifiers.some(m => ['expect', 'actual', 'external', 'annotation'].includes(m))) {
      const mod = modifiers.find(m => ['expect', 'actual', 'external', 'annotation'].includes(m))!;
      if (this.at('class') || this.at('object') || this.at('interface') || this.at('fun')) {
        this.take();
        if (this.current.kind === 'id') this.take();
        if (this.at('(')) this.skipBalanced('(', ')');
        this.lines();
        if (this.at('{')) this.skipBalanced('{', '}');
      }
      this.reportUnsupported({ start, end: this.previous.end }, 'platform-modifier', `Modifier '${mod}' is not supported in Epik local execution`);
      return { kind: 'block', statements: [], start, end: this.previous.end };
    }
    if (inClass && this.at('constructor') && this.tokens[this.pos + 1]?.text === '(') {
      this.take();
      const params = this.parameters();
      this.lines();
      let delegateKind: 'this' | 'super' | undefined;
      let delegateArgs: Argument[] = [];
      if (this.match(':')) {
        this.lines();
        if (this.at('this') || this.at('super')) {
          delegateKind = this.take().text as 'this' | 'super';
          delegateArgs = this.callArgs();
        }
      }
      this.lines();
      const body = this.at('{') ? this.block() : undefined;
      return { kind: 'constructor', params, delegateKind, delegateArgs, body, start, end: this.previous.end };
    }
    if (this.match('fun')) return this.functionDeclaration(start, modifiers, inClass, inInterface);
    if (this.at('class') || this.at('object') || this.at('interface')) {
      if ((modifiers.includes('value') || modifiers.includes('inline')) && this.at('class')) {
        this.take();
        if (this.current.kind === 'id') this.take();
        if (this.at('<')) this.skipBalanced('<', '>');
        if (this.at('(')) this.skipBalanced('(', ')');
        if (this.match(':')) { while (!this.at('{') && this.current.kind !== 'newline' && this.current.kind !== 'eof') this.take(); }
        this.lines();
        if (this.at('{')) this.skipBalanced('{', '}');
        this.reportUnsupported({ start, end: this.previous.end }, 'inline-class', 'Value / inline classes are not yet supported in Epik local execution');
        return { kind: 'block', statements: [], start, end: this.previous.end };
      }
      return this.classDeclaration(start, modifiers);
    }
    if (this.at('val') || this.at('var')) {
      const mutable = this.take().text === 'var';
      if (modifiers.includes('lateinit')) {
        this.reportUnsupported({ start, end: this.previous.end }, 'lateinit-property', "Late-initialized properties ('lateinit') are not yet supported in Epik local execution");
      }
      const { names, destructured } = this.names();
      const declaredType = this.match(':') ? this.type() : undefined;
      if (this.match('by')) {
        const delegated = this.expression();
        this.reportUnsupported({ start, end: delegated.end }, 'delegated-property', "Delegated properties ('by') are not yet supported in Epik local execution");
        return { kind: 'variable', names, destructured, declaredType, mutable, init: undefined, start, end: delegated.end };
      }
      const init = this.match('=') ? this.expression() : undefined;
      let getter: AccessorDecl | undefined;
      let setter: AccessorDecl | undefined;
      if (inClass && !destructured) {
        for (let pass = 0; pass < 2; pass++) {
          const savedAcc = this.pos;
          this.lines();
          if (this.at('get') && this.tokens[this.pos + 1]?.text === '(' && this.tokens[this.pos + 2]?.text === ')') {
            this.take(); this.take(); this.take(); this.lines();
            const expressionBody = this.match('=');
            if (!expressionBody && !this.at('{')) { this.pos = savedAcc; break; }
            const body = expressionBody ? this.expression() : this.block();
            getter = { body, expressionBody };
          } else if (mutable && this.at('set') && this.tokens[this.pos + 1]?.text === '(') {
            this.take(); this.take();
            if (this.current.kind !== 'id') { this.pos = savedAcc; break; }
            const param = this.take().text;
            if (!this.match(')')) { this.pos = savedAcc; break; }
            this.lines();
            const expressionBody = this.match('=');
            if (!expressionBody && !this.at('{')) { this.pos = savedAcc; break; }
            const body = expressionBody ? this.expression() : this.block();
            setter = { param, body, expressionBody };
          } else {
            this.pos = savedAcc;
            break;
          }
        }
      }
      const isAbstract = modifiers.includes('abstract') || (inInterface && !init && !getter);
      return {
        kind: 'variable', names, destructured, declaredType, mutable,
        ...(modifiers.includes('const') ? { isConst: true } : {}),
        ...(isAbstract ? { isAbstract: true } : {}),
        ...(modifiers.includes('override') ? { isOverride: true } : {}),
        ...(modifiers.includes('open') ? { isOpen: true } : {}),
        ...(modifiers.includes('private') ? { isPrivate: true } : {}),
        ...(getter ? { getter } : {}),
        ...(setter ? { setter } : {}),
        init, start, end: this.previous.end,
      };
    }
    if (this.match('for')) {
      this.expect('('); this.lines(); const { names, destructured } = this.names(); this.expect('in');
      const iterable = this.expression(); this.lines(); this.expect(')');
      const body = this.body(); return { kind: 'for', names, destructured, iterable, body, start, end: body.end };
    }
    if (this.match('while')) {
      this.expect('('); const condition = this.expression(); this.expect(')'); const body = this.body();
      return { kind: 'while', condition, body, doWhile: false, start, end: body.end };
    }
    if (this.match('do')) {
      const body = this.body(); this.lines(); this.expect('while'); this.expect('('); const condition = this.expression(); this.expect(')');
      return { kind: 'while', condition, body, doWhile: true, start, end: this.previous.end };
    }
    if (this.match('return')) return this.parseReturn(start, false);
    if (this.at('break') || this.at('continue')) return this.parseJump(this.take(), start);
    if (this.match('throw')) { const value = this.expression(); return { kind: 'throw', value, start, end: value.end }; }
    if (this.at('{')) return this.block();
    if (modifiers.length) this.fail(`Unsupported declaration: ${modifiers.join(' ')}`);
    return this.expression();
  }
  private parseTry(start: number): Node {
    const body = this.block(); const catches: { param: Parameter; body: Node }[] = []; this.lines();
    while (this.match('catch')) { this.expect('('); const param = this.parameter(); this.expect(')'); catches.push({ param, body: this.block() }); this.lines(); }
    const finallyBody = this.match('finally') ? this.block() : undefined;
    return { kind: 'try', body, catches, finallyBody, start, end: this.previous.end };
  }
  private statements(end: string, inClass = false, inInterface = false): Node[] {
    const nodes: Node[] = [];
    this.lines();
    while (!this.at(end) && this.current.kind !== 'eof') {
      const before = this.pos;
      try { nodes.push(this.statement(inClass, inInterface)); }
      catch (error) {
        if (!(error instanceof ParseError)) throw error;
        this.program.diagnostics.push(diagnostic(this.program.source, error.token, error.message));
        while ((this.current.kind as string) !== 'eof' && this.current.kind !== 'newline' && !this.at(end)) this.take();
      }
      if (this.pos === before) this.take();
      this.lines();
    }
    return nodes;
  }
  private names(): { names: string[]; destructured: boolean } {
    if (!this.match('(')) return { names: [this.name()], destructured: false };
    const names: string[] = [];
    do {
      this.lines();
      const rawTok = this.current;
      const nm = this.name();
      names.push(nm === '_' && this.source[rawTok.start] !== '`' ? '$_skip' : nm);
      this.lines();
    } while (this.match(','));
    this.expect(')'); return { names, destructured: true };
  }
  private type(): string {
    this.lines();
    let result = '';
    if (this.match('(')) {
      const types: string[] = [];
      if (!this.at(')')) do { types.push(this.type()); } while (this.match(','));
      this.expect(')'); this.expect('->'); result = `(${types.join(',')})->${this.type()}`;
    } else {
      if (this.match('*')) return '*';
      result = this.name();
      while (this.match('.')) result += '.' + this.name();
      if (this.match('<')) {
        const args: string[] = [];
        do {
          this.lines();
          if (this.at('out') || this.at('in')) {
            const varTok = this.take();
            this.reportUnsupported(varTok, 'variance-projection', `Generic variance projection ('${varTok.text}') is not yet supported in Epik local execution`);
          }
          args.push(this.type());
          this.lines();
        } while (this.match(','));
        this.expect('>'); result += `<${args.join(',')}>`;
      }
    }
    if (this.match('?')) result += '?';
    return result;
  }
  private parameter(): Parameter {
    this.lines(); const start = this.current.start;
    const property = this.at('val') || this.at('var') ? this.take().text as 'val' | 'var' : undefined;
    let vararg = false;
    let noinline = false;
    let crossinline = false;
    while (this.at('vararg') || this.at('crossinline') || this.at('noinline')) {
      const mod = this.take().text;
      if (mod === 'vararg') vararg = true;
      else if (mod === 'noinline') noinline = true;
      else if (mod === 'crossinline') crossinline = true;
    }
    const name = this.name(); this.expect(':'); const type = this.type();
    const defaultValue = this.match('=') ? this.expression(2) : undefined;
    return {
      name, type, property, defaultValue,
      ...(vararg ? { vararg: true } : {}),
      ...(noinline ? { noinline: true } : {}),
      ...(crossinline ? { crossinline: true } : {}),
      start, end: this.previous.end,
    };
  }
  private parameters() {
    this.expect('('); this.lines(); const params: Parameter[] = [];
    while (!this.at(')') && this.current.kind !== 'eof') { params.push(this.parameter()); this.lines(); if (!this.match(',')) break; this.lines(); }
    this.expect(')'); return params;
  }
  private parseSuperTypes(): SuperType[] {
    const supers: SuperType[] = [];
    do {
      this.lines();
      const sStart = this.current.start;
      const fullType = this.type();
      const plain = fullType.replace(/\?$/, '').replace(/<.*>$/, '');
      const parts = plain.split('.');
      let callee: Node = { kind: 'identifier', name: parts[0], start: sStart, end: sStart + parts[0].length };
      for (let i = 1; i < parts.length; i++) {
        callee = { kind: 'member', object: callee, name: parts[i], safe: false, start: sStart, end: this.previous.end };
      }
      if (this.at('(')) {
        const args = this.callArgs();
        supers.push({ type: fullType, node: { kind: 'call', callee, args, typeArgs: [], start: sStart, end: this.previous.end }, hasArgs: true, start: sStart, end: this.previous.end });
      } else {
        supers.push({ type: fullType, node: callee, hasArgs: false, start: sStart, end: this.previous.end });
      }
      if (this.match('by')) {
        const del = this.expression(12, false);
        this.reportUnsupported({ start: sStart, end: del.end }, 'class-delegation', "Class delegation ('by') is not yet supported in Epik local execution");
      }
      this.lines();
    } while (this.match(','));
    return supers;
  }
  private parseExtTypeArgs(): string | undefined {
    if (!this.at('<')) return undefined;
    const saved = this.pos;
    try {
      this.take();
      const args: string[] = [];
      do { args.push(this.type()); } while (this.match(','));
      this.expect('>');
      return `<${args.join(',')}>`;
    } catch {
      this.pos = saved;
      return undefined;
    }
  }
  private functionDeclaration(start: number, modifiers: string[], inClass = false, inInterface = false): Node {
    const { names: typeParams, bounds: typeParamBounds } = this.parseTypeParams(true);
    let name: string;
    let receiver: string | undefined;
    if (this.at('(')) {
      const savedFnRecv = this.pos;
      try {
        this.take();
        let recvType = this.type();
        this.expect(')');
        if (this.match('?.')) {
          recvType = `${recvType}?`;
          receiver = recvType;
          name = this.name();
        } else {
          if (this.match('?')) recvType = `${recvType}?`;
          if (!this.match('.')) throw new Error();
          receiver = recvType;
          name = this.name();
        }
      } catch {
        this.pos = savedFnRecv;
        name = this.name();
      }
    } else {
      const parts: string[] = [];
      while (true) {
        let part = this.name();
        const typeArgsText = this.parseExtTypeArgs();
        if (typeArgsText) part += typeArgsText;
        if (this.match('?.')) {
          parts.push(`${part}?`);
          continue;
        }
        if (this.match('?')) part += '?';
        parts.push(part);
        if (this.match('.')) continue;
        break;
      }
      if (parts.length > 1) {
        name = parts.pop()!;
        receiver = parts.join('.');
      } else {
        name = parts[0];
      }
    }
    if (modifiers.includes('infix')) {
      this.reportUnsupported({ start, end: this.previous.end }, 'infix-function', "Infix functions ('infix') are not yet supported in Epik local execution");
    }
    const params = this.parameters(); const returnType = this.match(':') ? this.type() : undefined;
    const savedBody = this.pos;
    this.lines();
    const expressionBody = this.match('=');
    const hasBody = expressionBody || this.at('{');
    let body: Node;
    let isAbstract = false;
    if (!hasBody && (inInterface || modifiers.includes('abstract'))) {
      this.pos = savedBody;
      isAbstract = true;
      body = { kind: 'block', statements: [], start: this.previous.end, end: this.previous.end };
    } else {
      body = expressionBody ? this.expression() : this.block();
    }
    const fn: Extract<Node, { kind: 'function' }> = {
      kind: 'function', name, ...(typeParams.length ? { typeParams } : {}), ...(Object.keys(typeParamBounds).length ? { typeParamBounds } : {}), params, returnType, body, expressionBody,
      suspend: modifiers.includes('suspend'),
      ...(modifiers.includes('tailrec') ? { tailrec: true } : {}),
      ...(isAbstract ? { isAbstract: true } : {}),
      ...(modifiers.includes('override') ? { isOverride: true } : {}),
      ...(modifiers.includes('private') ? { isPrivate: true } : {}),
      ...(modifiers.includes('open') || inInterface || modifiers.includes('override') || (inClass && isAbstract) ? { isOpen: true } : {}),
      ...(modifiers.includes('operator') ? { isOperator: true } : {}),
      ...(modifiers.includes('inline') ? { isInline: true } : {}),
      receiver, start, end: body.end,
    };
    return fn;
  }
  private classDeclaration(start: number, modifiers: string[]): Node {
    const kindTok = this.take().text;
    const object = kindTok === 'object';
    const isInterface = kindTok === 'interface';
    const isCompanion = modifiers.includes('companion');
    const name = isCompanion && (this.at('{') || this.at(':') || this.at('by') || this.current.kind === 'newline' || this.current.kind === 'eof') ? 'Companion' : this.name();
    this.scanTypeParams(false);
    while (['private', 'public', 'internal', 'protected'].includes(this.current.text)) this.take();
    this.match('constructor');
    const params = this.at('(') ? this.parameters() : [];
    const bases = this.match(':') ? this.parseSuperTypes() : [];
    const members: Node[] = []; const enumEntries: { name: string; args: Argument[] }[] = [];
    if (this.match('{')) {
      this.lines();
      if (modifiers.includes('enum')) {
        while (!this.at(';') && !this.at('}') && this.current.kind !== 'eof') {
          this.lines();
          if (['companion', 'fun', 'val', 'var', 'abstract', 'override', 'init', 'constructor', 'private', 'open', 'operator', '@'].includes(this.current.text)) break;
          const entryName = this.name();
          const args = this.at('(') ? this.callArgs() : [];
          this.lines();
          if (this.at('{')) {
            const bodyStart = this.current.start;
            this.skipBalanced('{', '}');
            this.reportUnsupported({ start: bodyStart, end: this.previous.end }, 'enum-entry-body', 'Enum entry class bodies are not yet supported in Epik local execution');
          }
          enumEntries.push({ name: entryName, args });
          this.lines();
          if (!this.match(',')) break;
          this.lines();
        }
        this.match(';'); this.lines();
      }
      members.push(...this.statements('}', true, isInterface)); this.expect('}');
    }
    return {
      kind: 'class', name, params, members,
      data: modifiers.includes('data'),
      sealed: modifiers.includes('sealed'),
      enumEntries, bases, object,
      ...(isInterface ? { isInterface: true } : {}),
      ...(modifiers.includes('inner') ? { isInner: true } : {}),
      ...(isCompanion ? { isCompanion: true } : {}),
      ...(modifiers.includes('open') ? { isOpen: true } : {}),
      ...(modifiers.includes('abstract') ? { isAbstract: true } : {}),
      start, end: this.previous.end,
    };
  }
  private body(): Node { this.lines(); return this.at('{') ? this.block() : this.statement(); }
  private block(): Node {
    this.lines(); const start = this.expect('{').start; const statements = this.statements('}'); this.expect('}');
    return { kind: 'block', statements, start, end: this.previous.end };
  }
  expression(min = 0, trailingLambda = true): Node {
    this.lines(); let left = this.prefix();
    for (;;) {
      if (this.current.kind === 'newline') {
        let next = this.pos; while (this.tokens[next].kind === 'newline') next++;
        if (['.', '?.', '?:'].includes(this.tokens[next].text)) this.pos = next;
        else break;
      }
      if (this.at('.') || this.at('?.')) {
        const safe = this.take().text === '?.'; this.lines(); const name = this.name();
        left = { kind: 'member', object: left, name, safe, start: left.start, end: this.previous.end }; continue;
      }
      if (this.match('[')) {
        const index = this.expression();
        const extraIndices: Node[] = [];
        while (this.match(',')) extraIndices.push(this.expression());
        this.expect(']');
        left = { kind: 'index', object: left, index, ...(extraIndices.length ? { extraIndices } : {}), start: left.start, end: this.previous.end };
        continue;
      }
      if (left.kind === 'identifier' && left.name === 'super' && this.at('<')) {
        const savedSup = this.pos;
        try {
          this.take(); const superTarget = this.type(); this.expect('>');
          if (this.at('.')) {
            this.take(); this.lines(); const name = this.name();
            left = { kind: 'member', object: left, name, safe: false, superTarget, start: left.start, end: this.previous.end };
            continue;
          }
        } catch { /* fall back */ }
        this.pos = savedSup;
      }
      let typeArgs: string[] = [];
      if (this.at('<') && (left.kind === 'identifier' || left.kind === 'member')) {
        const saved = this.pos;
        try { this.take(); do { typeArgs.push(this.type()); } while (this.match(',')); this.expect('>'); if (!this.at('(') && !this.at('{')) throw new Error(); }
        catch { this.pos = saved; typeArgs = []; }
      }
      if (this.at('(')) {
        const args = this.callArgs();
        left = { kind: 'call', callee: left, args, typeArgs, start: left.start, end: this.previous.end }; continue;
      }
      if (this.match('::')) {
        const isClass = this.match('class');
        if (!isClass && this.current.kind === 'id') this.take();
        if (isClass && this.match('.') && this.current.text === 'java') this.take();
        this.reportUnsupported({ start: left.start, end: this.previous.end }, isClass ? 'reflection' : 'callable-reference', isClass ? "Reflection ('::class') is not supported in Epik local execution" : "Callable references ('::') are not yet supported in Epik local execution");
        continue;
      }
      if (trailingLambda && this.at('{')) {
        const lambda = this.lambda();
        if (left.kind === 'call') { left.args.push({ value: lambda }); left.end = lambda.end; }
        else left = { kind: 'call', callee: left, args: [{ value: lambda }], typeArgs, start: left.start, end: lambda.end };
        continue;
      }
      if (['!!', '++', '--'].includes(this.current.text)) {
        const op = this.take().text; left = { kind: 'unary', op, operand: left, postfix: true, start: left.start, end: this.previous.end }; continue;
      }
      const op = this.current.text; const prec = precedence[op];
      if (prec === undefined || prec < min) break;
      this.take();
      let right: Node;
      if (op === 'is' || op === '!is' || op === 'as') { const start = this.current.start; const name = this.type(); right = { kind: 'identifier', name, start, end: this.previous.end }; }
      else right = this.expression(prec + (prec <= 2 ? 0 : 1), trailingLambda);
      left = { kind: 'binary', op, left, right, start: left.start, end: right.end };
    }
    return left;
  }
  private prefix(): Node {
    const token = this.take(); const start = token.start;
    if (token.kind === 'number') return { kind: 'literal', value: token.text.replaceAll('_', ''), literalType: /[lL]$/.test(token.text) ? 'Long' : /[.eEfF]/.test(token.text) && !/^0x/i.test(token.text) ? 'Double' : 'Int', start, end: token.end };
    if (token.kind === 'char') return { kind: 'literal', value: this.decode(token.text.slice(1, -1)), literalType: 'Char', start, end: token.end };
    if (token.kind === 'string') return this.template(token);
    if (['true', 'false', 'null'].includes(token.text)) return { kind: 'literal', value: token.text, literalType: token.text === 'null' ? 'Nothing?' : 'Boolean', start, end: token.end };
    if (token.text === '(') { const result = this.expression(); this.lines(); this.expect(')'); return result; }
    if (token.text === 'object') {
      const bases = this.match(':') ? this.parseSuperTypes() : [];
      this.lines();
      let members: Node[] = [];
      if (this.match('{')) {
        members = this.statements('}', true);
        this.expect('}');
      }
      return { kind: 'objectExpr', bases, members, start, end: this.previous.end };
    }
    if (token.text === '::') {
      const isClass = this.match('class');
      if (!isClass && this.current.kind === 'id') this.take();
      if (isClass && this.match('.') && this.current.text === 'java') this.take();
      this.reportUnsupported({ start, end: this.previous.end }, isClass ? 'reflection' : 'callable-reference', isClass ? "Reflection ('::class') is not supported in Epik local execution" : "Callable references ('::') are not yet supported in Epik local execution");
      return { kind: 'identifier', name: 'Unit', start, end: this.previous.end };
    }
    if (['!', '-', '+', '++', '--'].includes(token.text)) {
      const operand = this.expression(12);
      return { kind: 'unary', op: token.text, operand, postfix: false, start, end: operand.end };
    }
    if (token.text === 'return') return this.parseReturn(start, true);
    if (token.text === 'break' || token.text === 'continue') return this.parseJump(token, start);
    if (token.text === 'throw') { const value = this.expression(); return { kind: 'throw', value, start, end: value.end }; }
    if (token.text === 'try') return this.parseTry(start);
    if (token.text === '{') { this.pos--; return this.lambda(); }
    if (token.text === 'if') {
      this.expect('('); const condition = this.expression(); this.expect(')'); const then = this.body();
      const saved = this.pos; this.lines(); const hasElse = this.match('else'); if (!hasElse) this.pos = saved;
      const otherwise = hasElse ? this.body() : undefined;
      return { kind: 'if', condition, then, otherwise, start, end: this.previous.end };
    }
    if (token.text === 'when') {
      const subject = this.match('(') ? this.expression() : undefined; if (subject) this.expect(')');
      this.lines(); this.expect('{'); this.lines(); const branches: { conditions: Node[]; body: Node }[] = [];
      while (!this.at('}') && this.current.kind !== 'eof') {
        const conditions: Node[] = [];
        if (!this.match('else')) do {
          if (['is', '!is', 'in', '!in'].includes(this.current.text)) {
            const op = this.take().text; const at = this.current;
            const right: Node = op.endsWith('is') ? { kind: 'identifier', name: this.type(), start: at.start, end: this.previous.end } : this.expression();
            conditions.push({ kind: 'unary', op, operand: right, postfix: false, start: at.start, end: right.end });
          } else conditions.push(this.expression());
        } while (this.match(','));
        this.expect('->'); branches.push({ conditions, body: this.body() }); this.lines();
      }
      this.expect('}'); return { kind: 'when', subject, branches, start, end: this.previous.end };
    }
    if (token.kind === 'id') return { kind: 'identifier', name: token.text, start, end: token.end };
    throw new ParseError(`Expected expression, found '${token.text}'`, token);
  }
  private lambda(): Node {
    const start = this.expect('{').start; this.lines(); const params: Parameter[] = [];
    const saved = this.pos;
    try {
      let dIdx = 0;
      do {
        this.lines();
        const begin = this.current.start;
        if (this.match('(')) {
          const parts: { name: string; type?: string }[] = [];
          do {
            this.lines();
            const rawTok = this.current;
            const pName = this.name();
            const pType = this.match(':') ? this.type() : undefined;
            parts.push({ name: pName === '_' && this.source[rawTok.start] !== '`' ? '$_skip' : pName, ...(pType ? { type: pType } : {}) });
            this.lines();
          } while (this.match(','));
          this.expect(')');
          params.push({ name: `$d${dIdx++}`, type: 'Unknown', destructured: parts, start: begin, end: this.previous.end });
        } else {
          const name = this.name(); const type = this.match(':') ? this.type() : 'Unknown';
          params.push({ name, type, start: begin, end: this.previous.end });
        }
        this.lines();
      } while (this.match(','));
      if (!this.match('->')) throw new Error();
    } catch { this.pos = saved; params.length = 0; }
    const statements = this.statements('}'); this.expect('}');
    const body: Node = { kind: 'block', statements, start, end: this.previous.end };
    return { kind: 'lambda', params, body, start, end: body.end };
  }
  private decode(value: string) {
    return value.replace(/\\(u[\da-fA-F]{4}|.)/gs, (_, c: string) => c[0] === 'u' ? String.fromCharCode(parseInt(c.slice(1), 16)) : ({ n: '\n', r: '\r', t: '\t', b: '\b', '"': '"', "'": "'", '\\': '\\', '$': '$' }[c] ?? c));
  }
  private template(token: Token): Node {
    const triple = token.text.startsWith('"""'); const skip = triple ? 3 : 1;
    const raw = token.text.slice(skip, -skip); const parts: (string | Node)[] = []; let text = '';
    for (let i = 0; i < raw.length;) {
      if (!triple && raw[i] === '\\') { const len = raw[i + 1] === 'u' ? 6 : 2; text += this.decode(raw.slice(i, i + len)); i += len; continue; }
      if (raw[i] !== '$' || !/[{A-Za-z_]/.test(raw[i + 1] ?? '')) { text += raw[i++]; continue; }
      parts.push(text); text = ''; i++;
      if (raw[i] === '{') {
        const begin = ++i; let depth = 1;
        while (i < raw.length && depth) {
          if (raw[i] === '"' || raw[i] === "'") { i = stringEnd(raw, i); continue; }
          if (raw[i] === '{') depth++; if (raw[i] === '}') depth--; if (depth) i++;
        }
        const parser = new KotlinParser(raw.slice(begin, i), token.start + skip + begin, this.program.source);
        parts.push(parser.expression()); i++;
      } else {
        const begin = i; while (/[A-Za-z_0-9]/.test(raw[i] ?? '') && i < raw.length) i++;
        parts.push({ kind: 'identifier', name: raw.slice(begin, i), start: token.start + skip + begin, end: token.start + skip + i });
      }
    }
    parts.push(text);
    return parts.length === 1 ? { kind: 'literal', literalType: 'String', value: text, start: token.start, end: token.end } : { kind: 'template', parts, start: token.start, end: token.end };
  }
}
export function parseKotlin(source: string): Program { return new KotlinParser(source).parse(); }
