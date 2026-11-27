import { diagnostic, type Argument, type Node, type Parameter, type Program, type Token } from './ast.ts';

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
  private statements(end: string): Node[] {
    const nodes: Node[] = [];
    this.lines();
    while (!this.at(end) && this.current.kind !== 'eof') {
      const before = this.pos;
      try { nodes.push(this.statement()); }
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
  private statement(): Node {
    this.lines();
    const start = this.current.start;
    if (this.at('import') || this.at('package')) {
      while (this.current.kind !== 'newline' && this.current.kind !== 'eof') this.take();
      return { kind: 'block', statements: [], start, end: this.previous.end };
    }
    const modifiers: string[] = [];
    while (['suspend', 'data', 'sealed', 'enum', 'open', 'override', 'private', 'public', 'internal', 'protected', 'inline', 'tailrec', 'operator', 'abstract', 'const', 'lateinit'].includes(this.current.text)) modifiers.push(this.take().text);
    if (this.match('fun')) return this.functionDeclaration(start, modifiers);
    if (this.at('class') || this.at('object')) return this.classDeclaration(start, modifiers);
    if (this.at('val') || this.at('var')) {
      const mutable = this.take().text === 'var';
      const names = this.names();
      const declaredType = this.match(':') ? this.type() : undefined;
      const init = this.match('=') ? this.expression() : undefined;
      return { kind: 'variable', names, mutable, declaredType, init, start, end: this.previous.end };
    }
    if (this.match('for')) {
      this.expect('('); this.lines(); const names = this.names(); this.expect('in');
      const iterable = this.expression(); this.lines(); this.expect(')');
      const body = this.body(); return { kind: 'for', names, iterable, body, start, end: body.end };
    }
    if (this.match('while')) {
      this.expect('('); const condition = this.expression(); this.expect(')'); const body = this.body();
      return { kind: 'while', condition, body, doWhile: false, start, end: body.end };
    }
    if (this.match('do')) {
      const body = this.body(); this.lines(); this.expect('while'); this.expect('('); const condition = this.expression(); this.expect(')');
      return { kind: 'while', condition, body, doWhile: true, start, end: this.previous.end };
    }
    if (this.match('return')) {
      const label = this.match('@') ? this.name() : undefined;
      const value = ['\n', ';', '}', '<eof>'].includes(this.current.text) ? undefined : this.expression();
      return { kind: 'return', value, label, start, end: this.previous.end };
    }
    if (this.at('break') || this.at('continue')) return { kind: this.take().text as 'break' | 'continue', start, end: this.previous.end };
    if (this.match('throw')) { const value = this.expression(); return { kind: 'throw', value, start, end: value.end }; }
    if (this.match('try')) {
      const body = this.block(); const catches: { param: Parameter; body: Node }[] = []; this.lines();
      while (this.match('catch')) { this.expect('('); const param = this.parameter(); this.expect(')'); catches.push({ param, body: this.block() }); this.lines(); }
      const finallyBody = this.match('finally') ? this.block() : undefined;
      return { kind: 'try', body, catches, finallyBody, start, end: this.previous.end };
    }
    if (this.at('{')) return this.block();
    if (modifiers.length) this.fail(`Unsupported declaration: ${modifiers.join(' ')}`);
    return this.expression();
  }
  private names() {
    if (!this.match('(')) return [this.name()];
    const names: string[] = [];
    do { names.push(this.name()); } while (this.match(','));
    this.expect(')'); return names;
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
        do { this.lines(); if (this.at('out') || this.at('in')) this.take(); args.push(this.type()); this.lines(); } while (this.match(','));
        this.expect('>'); result += `<${args.join(',')}>`;
      }
    }
    if (this.match('?')) result += '?';
    return result;
  }
  private parameter(): Parameter {
    this.lines(); const start = this.current.start;
    const property = this.at('val') || this.at('var') ? this.take().text as 'val' | 'var' : undefined;
    if (this.at('vararg') || this.at('crossinline') || this.at('noinline')) this.take();
    const name = this.name(); this.expect(':'); const type = this.type();
    const defaultValue = this.match('=') ? this.expression(2) : undefined;
    return { name, type, property, defaultValue, start, end: this.previous.end };
  }
  private parameters() {
    this.expect('('); this.lines(); const params: Parameter[] = [];
    while (!this.at(')') && this.current.kind !== 'eof') { params.push(this.parameter()); this.lines(); if (!this.match(',')) break; this.lines(); }
    this.expect(')'); return params;
  }
  private functionDeclaration(start: number, modifiers: string[]): Node {
    if (this.match('<')) { while (!this.at('>') && this.current.kind !== 'eof') this.take(); this.expect('>'); }
    let name = this.name(); let receiver: string | undefined;
    if (this.match('.')) { receiver = name; name = this.name(); }
    const params = this.parameters(); const returnType = this.match(':') ? this.type() : undefined;
    this.lines(); const expressionBody = this.match('=');
    const body = expressionBody ? this.expression() : this.block();
    return { kind: 'function', name, params, returnType, body, expressionBody, suspend: modifiers.includes('suspend'), receiver, start, end: body.end };
  }
  private classDeclaration(start: number, modifiers: string[]): Node {
    const object = this.take().text === 'object'; const name = this.name();
    if (this.match('<')) { while (!this.at('>') && this.current.kind !== 'eof') this.take(); this.expect('>'); }
    const params = this.at('(') ? this.parameters() : [];
    let base: Node | undefined;
    if (this.match(':')) { base = this.expression(12, false); }
    const members: Node[] = []; const enumEntries: string[] = [];
    if (this.match('{')) {
      this.lines();
      if (modifiers.includes('enum')) {
        do { this.lines(); enumEntries.push(this.name()); this.lines(); } while (this.match(','));
        this.match(';'); this.lines();
      }
      members.push(...this.statements('}')); this.expect('}');
    }
    return { kind: 'class', name, params, members, data: modifiers.includes('data'), sealed: modifiers.includes('sealed'), enumEntries, base, object, start, end: this.previous.end };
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
        const index = this.expression(); this.expect(']'); left = { kind: 'index', object: left, index, start: left.start, end: this.previous.end }; continue;
      }
      let typeArgs: string[] = [];
      if (this.at('<') && (left.kind === 'identifier' || left.kind === 'member')) {
        const saved = this.pos;
        try { this.take(); do { typeArgs.push(this.type()); } while (this.match(',')); this.expect('>'); if (!this.at('(') && !this.at('{')) throw new Error(); }
        catch { this.pos = saved; typeArgs = []; }
      }
      if (this.at('(')) {
        this.take(); this.lines(); const args: Argument[] = [];
        while (!this.at(')') && this.current.kind !== 'eof') {
          let name: string | undefined;
          if (this.current.kind === 'id' && this.tokens[this.pos + 1].text === '=') { name = this.take().text; this.take(); }
          args.push({ name, value: this.expression(2) }); this.lines(); if (!this.match(',')) break; this.lines();
        }
        this.expect(')');
        left = { kind: 'call', callee: left, args, typeArgs, start: left.start, end: this.previous.end }; continue;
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
    if (['!', '-', '+', '++', '--', '*'].includes(token.text)) {
      const operand = this.expression(12); return { kind: 'unary', op: token.text, operand, postfix: false, start, end: operand.end };
    }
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
      do {
        const begin = this.current.start; const name = this.name(); const type = this.match(':') ? this.type() : 'Unknown';
        params.push({ name, type, start: begin, end: this.previous.end });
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
