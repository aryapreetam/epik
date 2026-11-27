import type { Argument, Node, Parameter, Program } from './ast.ts';

const quote = JSON.stringify;
const identifier = (name: string) => '$k_' + Array.from(name, c => /[A-Za-z0-9_]/.test(c) ? c : '_' + c.codePointAt(0)!.toString(16) + '_').join('');
const coroutineBuilders = new Set(['runBlocking', 'coroutineScope', 'launch', 'async', 'flow', 'withLock']);
const awaitedCalls = new Set(['runBlocking', 'coroutineScope', 'delay', 'await', 'join', 'collect', 'withLock', 'lock', 'emit', 'awaitAll', 'joinAll']);
interface Context { async: boolean; generator: boolean; fields?: Set<string>; methods?: Set<string>; self?: string }

export class CodeGenerator {
  private scopes: Set<string>[] = [];
  private functions = new Map<string, Extract<Node, { kind: 'function' }>>();
  private classes = new Map<string, Extract<Node, { kind: 'class' }>>();
  private serial = 0;
  private types: Map<Node, string>;
  constructor(types: Map<Node, string>) { this.types = types; }
  private fresh() { return '$t' + this.serial++; }
  private type(node: Node) { return this.types.get(node) ?? 'Unknown'; }
  private bound(name: string) { return this.scopes.some(scope => scope.has(name)); }
  private bindings(nodes: Node[]) {
    const names = new Set<string>();
    for (const n of nodes) {
      if (n.kind === 'variable') n.names.forEach(name => names.add(name));
      if (n.kind === 'function') { names.add(n.name); this.functions.set(n.name, n); }
      if (n.kind === 'class') { names.add(n.name); this.classes.set(n.name, n); }
    }
    return names;
  }
  generate(program: Program): string {
    this.scopes.push(this.bindings(program.body));
    const body = program.body.map(node => this.statement(node, { async: true, generator: false })).join('\n');
    const main = this.bound('main') ? `return await ${identifier('main')}();` : '';
    this.scopes.pop();
    return `"use strict";return (async()=>{${body}\n${main}})();`;
  }
  private hasAwait(node: Node): boolean {
    if (node.kind === 'function' || node.kind === 'lambda' || node.kind === 'class') return false;
    if (node.kind === 'call') {
      const name = node.callee.kind === 'identifier' || node.callee.kind === 'member' ? node.callee.name : '';
      const isFlowTerminal = name === 'toList' && node.callee.kind === 'member' && this.isFlow(node.callee.object);
      if (awaitedCalls.has(name) || isFlowTerminal || this.functions.get(name)?.suspend) return true;
    }
    return Object.values(node).some(value => value && typeof value === 'object' && (Array.isArray(value) ? value.some(item => item?.kind && this.hasAwait(item) || item?.value?.kind && this.hasAwait(item.value)) : 'kind' in value && this.hasAwait(value as Node)));
  }
  private block(node: Node, context: Context, result = false): string {
    const statements = node.kind === 'block' ? node.statements : [node];
    this.scopes.push(this.bindings(statements));
    const code = statements.map((n, i) => this.statement(n, context, result && i === statements.length - 1)).join('\n');
    this.scopes.pop(); return code;
  }
  private statement(node: Node, context: Context, result = false): string {
    switch (node.kind) {
      case 'block': return `{${this.block(node, context, result)}}`;
      case 'function': return this.functionDeclaration(node, context);
      case 'class': return this.classDeclaration(node, context);
      case 'variable': {
        const init = node.init ? this.expression(node.init, context) : 'undefined';
        if (node.names.length === 1) return `${node.mutable ? 'let' : node.init ? 'const' : 'let'} ${identifier(node.names[0])}=${init};`;
        const temp = this.fresh();
        return `const ${temp}=${init};` + node.names.map((name, i) => name === '_' ? '' : `${node.mutable ? 'let' : 'const'} ${identifier(name)}=$R.method(${temp},${quote(`component${i + 1}`)},[]);`).join('');
      }
      case 'return': return `return${node.value ? ' ' + this.expression(node.value, context) : ''};`;
      case 'throw': return `throw ${this.expression(node.value, context)};`;
      case 'break': return 'break;';
      case 'continue': return 'continue;';
      case 'if': return `if(${this.expression(node.condition, context)}){${this.block(node.then, context, result)}}${node.otherwise ? `else{${this.block(node.otherwise, context, result)}}` : ''}`;
      case 'when': return this.when(node, context, result);
      case 'while': {
        const body = `$tick();${this.block(node.body, context)}`;
        return node.doWhile ? `do{${body}}while(${this.expression(node.condition, context)});` : `while(${this.expression(node.condition, context)}){${body}}`;
      }
      case 'for': {
        const iterable = this.expression(node.iterable, context); const item = node.names.length > 1 ? this.fresh() : identifier(node.names[0]);
        this.scopes.push(new Set(node.names));
        const destructure = node.names.length > 1 ? node.names.map((name, i) => name === '_' ? '' : `const ${identifier(name)}=$R.method(${item},${quote(`component${i + 1}`)},[]);`).join('') : '';
        const body = this.block(node.body, context); this.scopes.pop();
        return `for(const ${item} of $R.iterate(${iterable})){$tick();${destructure}${body}}`;
      }
      case 'try': {
        const caught = this.fresh();
        const catches = node.catches.map(({ param, body }, i) => {
          this.scopes.push(new Set([param.name])); const code = this.block(body, context, result); this.scopes.pop();
          return `${i ? 'else ' : ''}if($R.is(${caught},${quote(param.type)})){const ${identifier(param.name)}=${caught};${code}}`;
        }).join('');
        return `try{${this.block(node.body, context, result)}}${catches ? `catch(${caught}){${catches}else{throw ${caught};}}` : ''}${node.finallyBody ? `finally{${this.block(node.finallyBody, context)}}` : ''}`;
      }
      default: return `${result ? 'return ' : ''}${this.expression(node, context)};`;
    }
  }
  private functionDeclaration(node: Extract<Node, { kind: 'function' }>, outer: Context, method = false): string {
    const async = node.suspend || this.hasAwait(node.body);
    const context = { ...outer, async, generator: false };
    this.scopes.push(new Set(node.params.map(p => p.name)));
    const params = (node.suspend ? '$R' + (node.params.length ? ',' : '') : '') + this.parameters(node.params, context);
    const code = node.expressionBody ? `return ${this.expression(node.body, context)};` : this.block(node.body, context);
    this.scopes.pop();
    return `${async ? 'async ' : ''}${method ? `[${quote(node.name)}]` : 'function ' + identifier(node.name)}(${params}){$tick();${method ? 'const $self=this;' : ''}${code}}`;
  }
  private parameters(params: Parameter[], context: Context): string {
    return params.map(p => identifier(p.name) + (p.defaultValue ? '=' + this.expression(p.defaultValue, context) : '')).join(',');
  }
  private classDeclaration(node: Extract<Node, { kind: 'class' }>, outer: Context): string {
    const fields = new Set([...node.params.map(p => p.name), ...node.members.flatMap(m => m.kind === 'variable' ? m.names : [])]);
    const methods = new Set(node.members.filter(m => m.kind === 'function').map(m => m.name));
    const context: Context = { ...outer, fields, methods, self: '$self', async: false };
    this.scopes.push(new Set(node.params.map(p => p.name)));
    const params = this.parameters(node.params, context);
    const superCall = node.base ? `super(${node.base.kind === 'call' ? this.arguments(node.base.args, node.base.callee, context) : ''});` : '';
    const assignments = node.params.map(p => `this[${quote(p.name)}]=${identifier(p.name)};`).join('');
    const initializers = node.members.filter(m => m.kind === 'variable').map(m => m.kind === 'variable' ? m.names.map(name => `this[${quote(name)}]=${m.init ? this.expression(m.init, context) : 'undefined'};`).join('') : '').join('');
    this.scopes.pop();
    const declarations = node.members.filter(m => m.kind === 'function').map(m => this.functionDeclaration(m as Extract<Node, { kind: 'function' }>, context, true)).join('\n');
    const dataFields = node.params.filter(p => p.property).map(p => p.name);
    const name = identifier(node.name);
    let dataMethods = '';
    if (node.data) {
      dataMethods = `equals($other){return $other instanceof ${name}&&${dataFields.map(field => `$R.equals(this[${quote(field)}],$other[${quote(field)}])`).join('&&') || 'true'};}hashCode(){let $h=0;${dataFields.map(field => `$h=(Math.imul($h,31)+$R.hashCode(this[${quote(field)}]))|0;`).join('')}return $h;}toString(){return ${quote(node.name + '(')}+${dataFields.map((field, i) => `${quote((i ? ', ' : '') + field + '=')}+$R.str(this[${quote(field)}])`).join('+') || '""'}+")";}copy(${dataFields.map(f => `${identifier(f)}=this[${quote(f)}]`).join(',')}){return new ${name}(${dataFields.map(identifier).join(',')});}`;
      dataMethods += dataFields.map((field, i) => `component${i + 1}(){return this[${quote(field)}];}`).join('');
    }
    const baseExpr = node.base?.kind === 'call' ? node.base.callee : node.base;
    const base = baseExpr ? ' extends ' + this.expression(baseExpr, outer) : '';
    let code = `class ${name}${base}{constructor(${params}){${superCall}const $self=this;${assignments}${initializers}}${declarations}${dataMethods}}$R.registerClass(${quote(node.name)},${name},${quote([...fields])},${node.data});`;
    if (node.enumEntries.length) {
      code += node.enumEntries.map((entry, i) => `${name}[${quote(entry)}]=Object.assign(new ${name}(),{name:${quote(entry)},ordinal:${i},toString(){return this.name;}});`).join('');
    }
    return code;
  }
  private when(node: Extract<Node, { kind: 'when' }>, context: Context, result: boolean): string {
    const temp = this.fresh();
    let code = node.subject ? `const ${temp}=${this.expression(node.subject, context)};` : '';
    node.branches.forEach((branch, i) => {
      const conditions = branch.conditions.map(c => {
        if (c.kind === 'unary' && ['is', '!is'].includes(c.op)) return `${c.op === '!is' ? '!' : ''}$R.is(${temp},${quote(c.operand.kind === 'identifier' ? c.operand.name : '')})`;
        if (c.kind === 'unary' && ['in', '!in'].includes(c.op)) return `${c.op === '!in' ? '!' : ''}$R.method(${this.expression(c.operand, context)},"contains",[${temp}])`;
        return node.subject ? `$R.equals(${temp},${this.expression(c, context)})` : this.expression(c, context);
      }).join('||');
      code += `${i ? 'else ' : ''}${conditions ? `if(${conditions})` : ''}{${this.block(branch.body, context, result)}}`;
    });
    return `{${code}}`;
  }
  private arguments(args: Argument[], callee: Node, context: Context): string {
    const name = callee.kind === 'identifier' || callee.kind === 'member' ? callee.name : '';
    const params = this.functions.get(name)?.params ?? this.classes.get(name)?.params;
    const builtinParams: Record<string, string[]> = {
      joinToString: ['separator', 'prefix', 'postfix', 'limit', 'truncated', 'transform'],
      windowed: ['size', 'step', 'partialWindows', 'transform'], chunked: ['size', 'transform'],
      substring: ['startIndex', 'endIndex'], split: ['delimiter', 'ignoreCase', 'limit'],
    };
    const names = params?.map(p => p.name) ?? builtinParams[name];
    const emitted: string[] = [];
    args.forEach((a, index) => {
      const target = a.name && names ? names.indexOf(a.name) : index;
      if (target < 0) throw new Error(`Unknown argument '${a.name}' for ${name}`);
      const flowValue = name === 'collect' || (['map', 'filter'].includes(name) && callee.kind === 'member' && this.isFlow(callee.object));
      emitted[target] = this.expression(a.value, context, flowValue ? 'flowValue' : coroutineBuilders.has(name) ? 'coroutine' : name === 'sequence' ? 'sequence' : undefined);
    });
    return Array.from({ length: emitted.length }, (_, i) => emitted[i] ?? 'undefined').join(',');
  }
  private isFlow(node: Node): boolean {
    return this.type(node).startsWith('Flow') || (node.kind === 'call' && (node.callee.kind === 'identifier' && ['flow', 'flowOf'].includes(node.callee.name) || node.callee.kind === 'member' && this.isFlow(node.callee.object)));
  }
  private expression(node: Node, context: Context, lambdaMode?: 'coroutine' | 'sequence' | 'flowValue'): string {
    switch (node.kind) {
      case 'identifier': {
        if (node.name === 'this') return context.self ?? 'undefined';
        if (this.bound(node.name)) return identifier(node.name);
        if (context.fields?.has(node.name)) return `${context.self}[${quote(node.name)}]`;
        if (context.methods?.has(node.name)) return `${context.self}[${quote(node.name)}].bind(${context.self})`;
        return `$R.call(${quote(node.name)},[])`;
      }
      case 'literal':
        if (node.literalType === 'Long') return `$R.long(${quote(node.value.replace(/[Ll]$/, ''))})`;
        if (node.literalType === 'Char') return `$R.char(${quote(node.value)})`;
        if (node.literalType === 'String') return quote(node.value);
        return node.literalType === 'Double' ? node.value.replace(/[fF]$/, '') : node.value;
      case 'template': return '(' + node.parts.map(p => typeof p === 'string' ? quote(p) : `$R.str(${this.expression(p, context)})`).join('+') + ')';
      case 'member': {
        if (node.object.kind === 'identifier' && !this.bound(node.object.name) && !context.fields?.has(node.object.name)) {
          const constants: Record<string, string> = { 'Int.MAX_VALUE': '2147483647', 'Int.MIN_VALUE': '-2147483648', 'Long.MAX_VALUE': '$R.long("9223372036854775807")', 'Long.MIN_VALUE': '$R.long("-9223372036854775808")', 'Double.MAX_VALUE': 'Number.MAX_VALUE', 'Double.POSITIVE_INFINITY': 'Infinity', 'Double.NEGATIVE_INFINITY': '-Infinity', 'Math.PI': 'Math.PI' };
          const constant = constants[node.object.name + '.' + node.name]; if (constant) return constant;
        }
        const object = this.expression(node.object, context);
        return node.safe ? `((${this.safeParameter})=>${this.safeParameter}==null?null:$R.get(${this.safeParameter},${quote(node.name)}))(${object})` : `$R.get(${object},${quote(node.name)})`;
      }
      case 'index': return `$R.index(${this.expression(node.object, context)},${this.expression(node.index, context)})`;
      case 'call': {
        const name = node.callee.kind === 'identifier' || node.callee.kind === 'member' ? node.callee.name : '';
        const args = this.arguments(node.args, node.callee, context);
        if (name === 'yield' && context.generator) return `(yield ${args})`;
        if (name === 'yieldAll' && context.generator) return `(yield* $R.iterate(${args}))`;
        if (name === 'sequence') return `$R.sequence(${args})`;
        let code: string;
        if (node.callee.kind === 'member') {
          const member = node.callee;
          const staticMath = member.object.kind === 'identifier' && member.object.name === 'Math' && !this.bound('Math');
          if (staticMath && ['abs', 'floor', 'ceil', 'round', 'sqrt', 'pow', 'min', 'max', 'log', 'exp'].includes(name)) code = `Math.${name}(${args})`;
          else {
            const recv = this.expression(member.object, context);
            code = member.safe ? `((${this.safeParameter})=>${this.safeParameter}==null?null:$R.method(${this.safeParameter},${quote(name)},[${args}]))(${recv})` : `$R.method(${recv},${quote(name)},[${args}])`;
          }
        } else if (node.callee.kind === 'identifier' && (this.bound(name) || context.methods?.has(name))) {
          const hidden = this.functions.get(name)?.suspend ? '$R' + (args ? ',' : '') : '';
          code = `${this.classes.has(name) ? 'new ' : ''}${this.expression(node.callee, context)}(${hidden}${args})`;
        } else code = `$R.call(${quote(name)},[${args}],${quote(node.typeArgs)})`;
        const isFlowTerminal = name === 'toList' && node.callee.kind === 'member' && this.isFlow(node.callee.object);
        if (context.async && (awaitedCalls.has(name) || isFlowTerminal || this.functions.get(name)?.suspend || (this.functions.has(name) && this.hasAwait(this.functions.get(name)!.body)))) code = `(await ${code})`;
        return code;
      }
      case 'lambda': {
        const generator = lambdaMode === 'sequence';
        const coroutine = lambdaMode === 'coroutine' || lambdaMode === 'flowValue';
        const async = !generator && (coroutine || this.hasAwait(node.body));
        const params = node.params.length ? node.params.map(p => p.name) : ['it'];
        this.scopes.push(new Set(params));
        const body = this.block(node.body, { ...context, async, generator }, !generator); this.scopes.pop();
        if (coroutine) {
          const parameters = lambdaMode === 'flowValue' ? params.map(identifier).join(',') + ',$scope' : '$scope';
          return `(($parent)=>async(${parameters})=>{const $R=$parent.withScope($scope);${body}})($R)`;
        }
        return `${generator ? 'function*' : async ? 'async ' : ''}(${params.map(identifier).join(',')})${generator ? '' : '=>'}{${body}}`;
      }
      case 'binary': {
        if (['=', '+=', '-=', '*=', '/=', '%='].includes(node.op)) return this.assign(node.left, node.right, node.op, context);
        const left = this.expression(node.left, context);
        if (node.op === 'is' || node.op === '!is') return `${node.op === '!is' ? '!' : ''}$R.is(${left},${quote(node.right.kind === 'identifier' ? node.right.name : '')})`;
        if (node.op === 'as') return left;
        const right = this.expression(node.right, context);
        if (['&&', '||', '===', '!=='].includes(node.op)) return `(${left}${node.op}${right})`;
        if (node.op === '?:') return `(${left}??${right})`;
        return `$R.binary(${quote(node.op)},${left},${right},${quote(this.type(node.left))},${quote(this.type(node.right))})`;
      }
      case 'unary': {
        if (node.op === '++' || node.op === '--') {
          const one: Node = { kind: 'literal', literalType: 'Int', value: '1', start: node.start, end: node.end };
          return this.assign(node.operand, one, node.op === '++' ? '+=' : '-=', context, node.postfix);
        }
        if (node.op === '!!') return `$R.nonNull(${this.expression(node.operand, context)})`;
        if (node.op === '*') return `...$R.iterate(${this.expression(node.operand, context)})`;
        return `$R.unary(${quote(node.op)},${this.expression(node.operand, context)},${quote(this.type(node.operand))})`;
      }
      case 'if': case 'when': case 'block': {
        const async = context.async && this.hasAwait(node);
        return `(${async ? 'await ' : ''}(${async ? 'async ' : ''}()=>{${this.block(node, context, true)}})())`;
      }
      default: throw new Error(`Cannot use ${node.kind} as an expression`);
    }
  }
  private safeParameter = '$safe';
  private assign(target: Node, value: Node, op: string, context: Context, postfix = false): string {
    const right = this.expression(value, context);
    const old = this.fresh(); const next = this.fresh(); let setup = ''; let read: string; let write: (v: string) => string;
    if (target.kind === 'identifier') {
      read = this.expression(target, context); write = v => `${read}=${v}`;
    } else if (target.kind === 'index') {
      const object = this.fresh(); const index = this.fresh();
      setup = `const ${object}=${this.expression(target.object, context)},${index}=${this.expression(target.index, context)};`;
      read = `$R.index(${object},${index})`; write = v => `$R.setIndex(${object},${index},${v})`;
    } else if (target.kind === 'member') {
      const object = this.fresh(); setup = `const ${object}=${this.expression(target.object, context)};`;
      read = `$R.get(${object},${quote(target.name)})`; write = v => `$R.set(${object},${quote(target.name)},${v})`;
    } else throw new Error('Invalid assignment target');
    if (op === '=') return `(()=>{${setup}const ${next}=${right};${write(next)};return ${next};})()`;
    return `(()=>{${setup}const ${old}=${read};const ${next}=$R.binary(${quote(op[0])},${old},${right},${quote(this.type(target))},${quote(this.type(value))});${write(next)};return ${postfix ? old : next};})()`;
  }
}
