import type { Argument, Node, Parameter, Program } from './ast.ts';

const quote = JSON.stringify;
const rawIdentifier = (name: string) => '$k_' + Array.from(name, c => /[A-Za-z0-9_]/.test(c) ? c : '_' + c.codePointAt(0)!.toString(16) + '_').join('');
const coroutineBuilders = new Set(['runBlocking', 'coroutineScope', 'launch', 'async', 'flow', 'withLock']);
const awaitedCalls = new Set(['runBlocking', 'coroutineScope', 'delay', 'await', 'join', 'collect', 'withLock', 'lock', 'emit', 'awaitAll', 'joinAll']);
const receiverBuilders = new Set(['run', 'apply', 'with']);
interface Context {
  async: boolean;
  generator: boolean;
  fields?: Set<string>;
  methods?: Set<string>;
  self?: string;
  unitReturn?: boolean;
}

export class CodeGenerator {
  private scopes: Map<string, string>[] = [];
  private usedJsNames = new Set<string>();
  private functions = new Map<string, Extract<Node, { kind: 'function' }>>();
  private classes = new Map<string, Extract<Node, { kind: 'class' }>>();
  private classJsNames = new Set<string>();
  private hoistedGlobals = new Set<string>();
  private topObjectGetters = new Map<string, string>();
  private hoistedClosures: string[] = [];
  private serial = 0;
  private types: Map<Node, string>;
  private implicitMembers: Set<Node>;
  private callParamNames: Map<Node, string[]>;
  private whenBranchSubjectTypes: Map<object, string>;
  constructor(
    types: Map<Node, string>,
    implicitMembers: Set<Node> = new Set(),
    callParamNames: Map<Node, string[]> = new Map(),
    whenBranchSubjectTypes: Map<object, string> = new Map(),
  ) {
    this.types = types;
    this.implicitMembers = implicitMembers;
    this.callParamNames = callParamNames;
    this.whenBranchSubjectTypes = whenBranchSubjectTypes;
  }
  private fresh() { return '$t' + this.serial++; }
  private type(node: Node) { return this.types.get(node) ?? 'Unknown'; }
  private resolveId(name: string): string | undefined {
    for (let i = this.scopes.length - 1; i >= 0; i--) {
      const hit = this.scopes[i].get(name);
      if (hit !== undefined) return hit;
    }
    return undefined;
  }
  private bound(name: string) { return this.resolveId(name) !== undefined; }
  private allocId(name: string, scope = this.scopes[this.scopes.length - 1]): string {
    const base = rawIdentifier(name);
    let candidate = base;
    let n = 1;
    while (this.usedJsNames.has(candidate)) candidate = `${base}_${n++}`;
    this.usedJsNames.add(candidate);
    scope?.set(name, candidate);
    return candidate;
  }
  private isBuiltinCoroutine(callee: Node, context: Context, set: Set<string>): boolean {
    if (callee.kind === 'identifier') {
      return !this.bound(callee.name) && !context.fields?.has(callee.name) && !context.methods?.has(callee.name) && set.has(callee.name);
    }
    if (callee.kind === 'member') return set.has(callee.name);
    return false;
  }
  private bindings(nodes: Node[], hoistVars = false) {
    const scope = new Map<string, string>();
    for (const n of nodes) {
      if (n.kind === 'function') { this.allocId(n.name, scope); this.functions.set(n.name, n); }
      if (n.kind === 'class') {
        const js = this.allocId(n.name, scope);
        this.classes.set(n.name, n);
        if (!n.object) this.classJsNames.add(js);
      }
      if (hoistVars && n.kind === 'variable') {
        for (const name of n.names) {
          if (name !== '_' && !scope.has(name)) this.hoistedGlobals.add(this.allocId(name, scope));
        }
      }
    }
    return scope;
  }
  private isPureLambda(node: Extract<Node, { kind: 'lambda' }>, outer: Context): boolean {
    const locals = new Set<string>(node.params.length ? node.params.map(p => p.name) : ['it']);
    const walk = (n: Node, bound: Set<string>): boolean => {
      switch (n.kind) {
        case 'identifier': {
          if (n.name === 'this' || this.implicitMembers.has(n)) return false;
          if (bound.has(n.name)) return true;
          if (outer.fields?.has(n.name) || outer.methods?.has(n.name)) return false;
          for (let i = this.scopes.length - 1; i >= 1; i--) if (this.scopes[i].has(n.name)) return false;
          if (this.scopes[0]?.has(n.name) && !this.functions.has(n.name) && !this.topObjectGetters.has(this.scopes[0].get(n.name)!)) return false;
          return true;
        }
        case 'return': return !!n.label && (!n.value || walk(n.value, bound));
        case 'block': {
          const inner = new Set(bound);
          for (const s of n.statements) {
            if (s.kind === 'function' || s.kind === 'class') inner.add(s.name);
            else if (s.kind === 'variable') for (const nm of s.names) inner.add(nm);
          }
          return n.statements.every(s => walk(s, inner));
        }
        case 'lambda': {
          const inner = new Set(bound);
          for (const nm of n.params.length ? n.params.map(p => p.name) : ['it']) inner.add(nm);
          return walk(n.body, inner);
        }
        case 'for': {
          if (!walk(n.iterable, bound)) return false;
          const inner = new Set(bound);
          for (const nm of n.names) inner.add(nm);
          return walk(n.body, inner);
        }
        case 'try': {
          if (!walk(n.body, bound)) return false;
          for (const c of n.catches) {
            const inner = new Set(bound); inner.add(c.param.name);
            if (!walk(c.body, inner)) return false;
          }
          return !n.finallyBody || walk(n.finallyBody, bound);
        }
        case 'class': case 'function': return false;
        case 'member': return walk(n.object, bound);
        case 'call': return walk(n.callee, bound) && n.args.every(a => walk(a.value, bound));
        case 'index': return walk(n.object, bound) && walk(n.index, bound);
        case 'binary': return walk(n.left, bound) && walk(n.right, bound);
        case 'unary': return (n.op === 'is' || n.op === '!is') ? true : walk(n.operand, bound);
        case 'variable': return !n.init || walk(n.init, bound);
        case 'template': return n.parts.every(p => typeof p === 'string' || walk(p, bound));
        case 'if': return walk(n.condition, bound) && walk(n.then, bound) && (!n.otherwise || walk(n.otherwise, bound));
        case 'when': return (!n.subject || walk(n.subject, bound)) && n.branches.every(b => b.conditions.every(c => walk(c, bound)) && walk(b.body, bound));
        case 'while': return walk(n.condition, bound) && walk(n.body, bound);
        case 'throw': return walk(n.value, bound);
        default: return true;
      }
    };
    return walk(node.body, locals);
  }
  generate(program: Program): string {
    const rootScope = this.bindings(program.body, true);
    this.scopes.push(rootScope);
    const topObjects = new Map<string, string>();
    for (const n of program.body) {
      if (n.kind === 'class' && n.object) {
        const clsName = rootScope.get(n.name);
        if (clsName) {
          const getId = this.fresh();
          topObjects.set(clsName, getId);
          this.topObjectGetters.set(clsName, `${getId}()`);
        }
      }
    }
    const hoistedDecl = this.hoistedGlobals.size ? `let ${[...this.hoistedGlobals].join(',')};` : '';
    const topClasses = new Map<string, Extract<Node, { kind: 'class' }>>();
    for (const n of program.body) if (n.kind === 'class') topClasses.set(n.name, n);
    const emitted = new Set<Node>();
    const visiting = new Set<Node>();
    const classDefs: string[] = [];
    const emitClassWithBases = (cls: Extract<Node, { kind: 'class' }>, out: string[]) => {
      if (emitted.has(cls) || visiting.has(cls)) return;
      visiting.add(cls);
      const baseExpr = cls.base?.kind === 'call' ? cls.base.callee : cls.base;
      const baseName = baseExpr?.kind === 'identifier' ? baseExpr.name : '';
      const baseCls = baseName ? topClasses.get(baseName) : undefined;
      if (baseCls && baseCls.enumEntries.length === 0) emitClassWithBases(baseCls, out);
      visiting.delete(cls);
      emitted.add(cls);
      const clsJsName = rootScope.get(cls.name) ?? rawIdentifier(cls.name);
      out.push(this.classDeclaration(cls, { async: true, generator: false }, undefined, topObjects.get(clsJsName)));
    };
    for (const node of program.body) {
      if (node.kind === 'class' && node.enumEntries.length === 0) emitClassWithBases(node, classDefs);
    }
    const constStmts: string[] = [];
    const restStmts: string[] = [];
    for (const node of program.body) {
      if (emitted.has(node)) continue;
      if (node.kind === 'class') {
        emitClassWithBases(node, restStmts);
      } else if (node.kind === 'variable' && node.isConst) {
        constStmts.push(this.statement(node, { async: true, generator: false }));
      } else {
        restStmts.push(this.statement(node, { async: true, generator: false }));
      }
    }
    const body = [hoistedDecl, ...classDefs, ...this.hoistedClosures, ...constStmts, ...restStmts].filter(Boolean).join('\n');
    const main = this.resolveId('main');
    const mainCall = main ? `return await ${main}();` : '';
    this.scopes.pop();
    return `"use strict";return (async()=>{${body}\n${mainCall}})();`;
  }
  private hasAwait(node: Node): boolean {
    if (node.kind === 'function' || node.kind === 'lambda' || node.kind === 'class') return false;
    if (node.kind === 'call') {
      const name = node.callee.kind === 'identifier' || node.callee.kind === 'member' ? node.callee.name : '';
      const isFlowTerminal = name === 'toList' && node.callee.kind === 'member' && this.isFlow(node.callee.object);
      if ((awaitedCalls.has(name) && !(node.callee.kind === 'identifier' && this.bound(name))) || isFlowTerminal || this.functions.get(name)?.suspend) return true;
    }
    return Object.values(node).some(value => value && typeof value === 'object' && (Array.isArray(value) ? value.some(item => item?.kind && this.hasAwait(item) || item?.value?.kind && this.hasAwait(item.value)) : 'kind' in value && this.hasAwait(value as Node)));
  }
  private block(node: Node, context: Context, result = false): string {
    const statements = node.kind === 'block' ? node.statements : [node];
    if (statements.length === 0) return result ? 'return $R.unit;' : '';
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
        let stmt: string;
        const bindVar = (name: string) => {
          const hoisted = this.scopes.length === 1 ? this.scopes[0].get(name) : undefined;
          if (hoisted && this.hoistedGlobals.delete(hoisted)) return { jsName: hoisted, assignOnly: true };
          return { jsName: this.allocId(name), assignOnly: false };
        };
        if (!node.destructured && node.names.length <= 1) {
          const { jsName, assignOnly } = bindVar(node.names[0]);
          stmt = assignOnly ? `${jsName}=${init};` : `${node.mutable ? 'let' : node.init ? 'const' : 'let'} ${jsName}=${init};`;
        } else {
          const temp = this.fresh();
          stmt = `const ${temp}=${init};` + node.names.map((name, i) => {
            if (name === '_') return '';
            const { jsName, assignOnly } = bindVar(name);
            const val = `$R.method(${temp},${quote(`component${i + 1}`)},[])`;
            return assignOnly ? `${jsName}=${val};` : `${node.mutable ? 'let' : 'const'} ${jsName}=${val};`;
          }).join('');
        }
        return result ? `${stmt}return $R.unit;` : stmt;
      }
      case 'return': {
        if (node.value) return `return ${this.expression(node.value, context)};`;
        return context.unitReturn ? 'return $R.unit;' : 'return;';
      }
      case 'throw': return `throw ${this.expression(node.value, context)};`;
      case 'break': return 'break;';
      case 'continue': return 'continue;';
      case 'if': return `if(${this.expression(node.condition, context)}){${this.block(node.then, context, result)}}${node.otherwise ? `else{${this.block(node.otherwise, context, result)}}` : result ? 'else{return $R.unit;}' : ''}`;
      case 'when': return this.when(node, context, result);
      case 'while': {
        const body = `$tick();${this.block(node.body, { ...context, unitReturn: false })}`;
        const loop = node.doWhile ? `do{${body}}while(${this.expression(node.condition, context)});` : `while(${this.expression(node.condition, context)}){${body}}`;
        return result ? `${loop}return $R.unit;` : loop;
      }
      case 'for': {
        const iterable = this.expression(node.iterable, context);
        const loopScope = new Map<string, string>();
        const isDestr = !!node.destructured || node.names.length > 1;
        const item = isDestr ? this.fresh() : this.allocId(node.names[0], loopScope);
        const destructure = isDestr ? node.names.map((name, i) => {
          if (name === '_') return '';
          const jsName = this.allocId(name, loopScope);
          return `const ${jsName}=$R.method(${item},${quote(`component${i + 1}`)},[]);`;
        }).join('') : '';
        this.scopes.push(loopScope);
        const body = this.block(node.body, { ...context, unitReturn: false });
        this.scopes.pop();
        const loop = `for(const ${item} of $R.iterate(${iterable})){$tick();${destructure}${body}}`;
        return result ? `${loop}return $R.unit;` : loop;
      }
      case 'try': {
        const caught = this.fresh();
        const catches = node.catches.map(({ param, body }, i) => {
          const catchScope = new Map<string, string>();
          const paramJs = this.allocId(param.name, catchScope);
          this.scopes.push(catchScope);
          const code = this.block(body, context, result);
          this.scopes.pop();
          return `${i ? 'else ' : ''}if($R.is(${caught},${quote(param.type)})){const ${paramJs}=${caught};${code}}`;
        }).join('');
        return `try{${this.block(node.body, context, result)}}${catches ? `catch(${caught}){${catches}else{throw ${caught};}}` : ''}${node.finallyBody ? `finally{${this.block(node.finallyBody, { ...context, unitReturn: false })}}` : ''}`;
      }
      default: return `${result ? 'return ' : ''}${this.expression(node, context)};`;
    }
  }
  private functionDeclaration(node: Extract<Node, { kind: 'function' }>, outer: Context, method = false): string {
    const async = node.suspend || this.hasAwait(node.body);
    const returnsUnit = !node.expressionBody && (!node.returnType || node.returnType === 'Unit');
    const methodSelf = method ? this.fresh() : outer.self;
    const context: Context = { ...outer, self: methodSelf, async, generator: false, unitReturn: returnsUnit };
    const fnScope = new Map<string, string>();
    this.scopes.push(fnScope);
    const params = (node.suspend ? '$R' + (node.params.length ? ',' : '') : '') + this.parameters(node.params, context, fnScope);
    const code = node.expressionBody
      ? `return ${this.expression(node.body, context)};`
      : `${this.block(node.body, context)}${returnsUnit ? ';return $R.unit;' : ''}`;
    this.scopes.pop();
    const header = method ? `[${quote(node.name)}]` : `function ${this.resolveId(node.name) ?? rawIdentifier(node.name)}`;
    return `${async ? 'async ' : ''}${header}(${params}){$tick();${method ? `const ${methodSelf}=this;` : ''}${code}}`;
  }
  private parameters(params: Parameter[], context: Context, targetScope?: Map<string, string>): string {
    return params.map(p => {
      const def = p.defaultValue ? '=' + this.expression(p.defaultValue, context) : '';
      const jsName = this.allocId(p.name, targetScope);
      return jsName + def;
    }).join(',');
  }
  private classDeclaration(
    node: Extract<Node, { kind: 'class' }>,
    outer: Context,
    ownerQual?: string,
    lazyGetterId?: string,
    parentContainerExpr?: string,
  ): string {
    const qualName = ownerQual ? `${ownerQual}.${node.name}` : node.name;
    const astKey = `${node.start}:${node.end}`;
    const varMembers = node.members.filter((m): m is Extract<Node, { kind: 'variable' }> => m.kind === 'variable');
    const orderedVars = [...varMembers.filter(m => m.isConst), ...varMembers.filter(m => !m.isConst)];
    const methodMembers = node.members.filter((m): m is Extract<Node, { kind: 'function' }> => m.kind === 'function');
    const nestedMembers = node.members.filter((m): m is Extract<Node, { kind: 'class' }> => m.kind === 'class');
    const fields = new Set([...node.params.map(p => p.name), ...varMembers.flatMap(m => m.names)]);
    const methods = new Set(methodMembers.map(m => m.name));
    const clsSelf = this.fresh();
    const outerCaptureScope = new Map<string, string>();
    if (outer.self) {
      for (const f of outer.fields ?? []) if (!fields.has(f) && !methods.has(f)) outerCaptureScope.set(f, `${outer.self}[${quote(f)}]`);
      for (const m of outer.methods ?? []) if (!fields.has(m) && !methods.has(m)) outerCaptureScope.set(m, `${outer.self}[${quote(m)}].bind(${outer.self})`);
    }
    this.scopes.push(outerCaptureScope);
    const clsName = parentContainerExpr ? this.fresh() : (this.resolveId(node.name) ?? rawIdentifier(node.name));
    const ctorId = node.object ? this.fresh() : clsName;
    const instId = lazyGetterId ? this.fresh() : clsName;
    const containerRef = node.object ? instId : ctorId;
    const enumTarget = parentContainerExpr ?? clsName;
    const memberScope = new Map<string, string>();
    if (node.enumEntries.length) {
      for (const entry of node.enumEntries) memberScope.set(entry.name, `${enumTarget}[${quote(entry.name)}]`);
    }
    const nestedClassDecls: string[] = [];
    const nestedObjectDecls: string[] = [];
    const nestedAttach: string[] = [];
    const nestedHelpers = new Map<string, string>();
    for (const nested of nestedMembers) {
      const nHelper = this.fresh();
      nestedHelpers.set(nested.name, nHelper);
      memberScope.set(nested.name, nHelper);
    }
    this.scopes.push(memberScope);
    const ctorScope = new Map<string, string>();
    const context: Context = { ...outer, fields, methods, self: clsSelf, async: false, unitReturn: false };
    this.scopes.push(ctorScope);
    const params = this.parameters(node.params, { ...context, self: undefined }, ctorScope);
    const superCall = node.base ? `super(${node.base.kind === 'call' ? this.arguments(node.base.args, node.base.callee, context, node.base) : ''});` : '';
    const assignments = node.params.map(p => `this[${quote(p.name)}]=${ctorScope.get(p.name) ?? rawIdentifier(p.name)};`).join('');
    const initializers = orderedVars.map(m => m.names.map(name => `this[${quote(name)}]=${m.init ? this.expression(m.init, context) : 'undefined'};`).join('')).join('');
    this.scopes.pop();
    const declarations = methodMembers.map(m => this.functionDeclaration(m, context, true)).join('\n');
    const dataFields = node.params.filter(p => p.property).map(p => p.name);
    let dataMethods = '';
    if (node.data) {
      if (!methods.has('equals')) {
        dataMethods += `equals($other){return $other instanceof ${ctorId}&&${dataFields.map(field => `$R.equals(this[${quote(field)}],$other[${quote(field)}])`).join('&&') || 'true'};}`;
      }
      if (!methods.has('hashCode')) {
        dataMethods += `hashCode(){let $h=0;${dataFields.map(field => `$h=(Math.imul($h,31)+$R.hashCode(this[${quote(field)}]))|0;`).join('')}return $h;}`;
      }
      if (!methods.has('toString')) {
        dataMethods += `toString(){return ${quote(node.name + '(')}+${dataFields.map((field, i) => `${quote((i ? ', ' : '') + field + '=')}+$R.dataStr(this[${quote(field)}])`).join('+') || '""'}+")";}`;
      }
      if (!methods.has('copy')) {
        const copyParams = dataFields.map((f, i) => `$cp${i}=this[${quote(f)}]`).join(',');
        const copyArgs = dataFields.map((_, i) => `$cp${i}`).join(',');
        dataMethods += `copy(${copyParams}){return new ${ctorId}(${copyArgs});}`;
      }
      dataFields.forEach((field, i) => {
        const comp = `component${i + 1}`;
        if (!methods.has(comp)) dataMethods += `${comp}(){return this[${quote(field)}];}`;
      });
    }
    const baseExpr = node.base?.kind === 'call' ? node.base.callee : node.base;
    const base = baseExpr ? ' extends ' + this.expression(baseExpr, outer) : '';
    const enumCode = node.enumEntries.length ? (() => {
      const dummyCallee: Node = { kind: 'identifier', name: node.name, start: node.start, end: node.end };
      return node.enumEntries.map((entry, i) => {
        const argCode = entry.args.length ? this.arguments(entry.args, dummyCallee, outer) : '';
        return `${enumTarget}[${quote(entry.name)}]=Object.assign(new ${ctorId}(${argCode}),{name:${quote(entry.name)},ordinal:${i},toString(){return this.name;}});`;
      }).join('');
    })() : '';
    const nestedOuter: Context = node.object ? { ...outer, fields, methods, self: instId } : outer;
    for (const nested of nestedMembers) {
      const nHelper = nestedHelpers.get(nested.name)!;
      const nestedCode = this.classDeclaration(nested, nestedOuter, qualName, undefined, nHelper);
      if (nested.object) nestedObjectDecls.push(nestedCode);
      else nestedClassDecls.push(nestedCode);
      nestedAttach.push(`${containerRef}[${quote(nested.name)}]=${nHelper};`);
    }
    const allNestedDecls = [...nestedClassDecls, ...nestedObjectDecls].join('');
    this.scopes.pop();
    this.scopes.pop();
    if (node.object) {
      if (lazyGetterId) {
        const selfInit = `${instId}=this;`;
        return `let ${instId};const ${ctorId}=class${base}{constructor(${params}){${superCall}const ${clsSelf}=this;${selfInit}${assignments}${initializers}}${declarations}${dataMethods}};$R.registerClass(${quote(qualName)},${ctorId},${quote([...fields])},${node.data},${quote(astKey)});${nestedClassDecls.join('')}function ${lazyGetterId}(){if(!${instId}){${instId}=new ${ctorId}();${nestedObjectDecls.join('')}${nestedAttach.join('')}}return ${instId};}`;
      }
      const prefix = parentContainerExpr ? `let ${instId};` : `let ${instId};`;
      const attachHelper = parentContainerExpr ? `const ${parentContainerExpr}=${instId};` : '';
      return `${prefix}const ${ctorId}=class${base}{constructor(${params}){${superCall}const ${clsSelf}=this;${instId}=this;${assignments}${initializers}}${declarations}${dataMethods}};$R.registerClass(${quote(qualName)},${ctorId},${quote([...fields])},${node.data},${quote(astKey)});${instId}=new ${ctorId}();${attachHelper}${allNestedDecls}${nestedAttach.join('')}`;
    }
    if (parentContainerExpr) {
      return `const ${ctorId}=class${base}{constructor(${params}){${superCall}const ${clsSelf}=this;${assignments}${initializers}}${declarations}${dataMethods}};$R.registerClass(${quote(qualName)},${ctorId},${quote([...fields])},${node.data},${quote(astKey)});const ${parentContainerExpr}=function(...$a){return new ${ctorId}(...$a);};${enumCode}${allNestedDecls}${nestedAttach.join('')}`;
    }
    return `class ${clsName}${base}{constructor(${params}){${superCall}const ${clsSelf}=this;${assignments}${initializers}}${declarations}${dataMethods}}$R.registerClass(${quote(qualName)},${clsName},${quote([...fields])},${node.data},${quote(astKey)});${enumCode}${allNestedDecls}${nestedAttach.join('')}`;
  }
  private when(node: Extract<Node, { kind: 'when' }>, context: Context, result: boolean): string {
    const temp = this.fresh();
    let code = node.subject ? `const ${temp}=${this.expression(node.subject, context)};` : '';
    let hasElse = false;
    node.branches.forEach((branch, i) => {
      if (branch.conditions.length === 0) hasElse = true;
      const subjType = this.whenBranchSubjectTypes.get(branch) ?? (node.subject ? this.type(node.subject) : 'Unknown');
      const conditions = branch.conditions.map(c => {
        if (c.kind === 'unary' && ['is', '!is'].includes(c.op)) return `${c.op === '!is' ? '!' : ''}$R.is(${temp},${quote(c.operand.kind === 'identifier' ? c.operand.name : '')})`;
        if (c.kind === 'unary' && ['in', '!in'].includes(c.op)) return `${c.op === '!in' ? '!' : ''}$R.method(${this.expression(c.operand, context)},"contains",[${temp}])`;
        return node.subject ? `$R.binary("==",${temp},${this.expression(c, context)},${quote(subjType)},${quote(this.type(c))})` : this.expression(c, context);
      }).join('||');
      code += `${i ? 'else ' : ''}${conditions ? `if(${conditions})` : ''}{${this.block(branch.body, context, result)}}`;
    });
    if (result && !hasElse) code += `${node.branches.length ? 'else ' : ''}{return $R.unit;}`;
    return `{${code}}`;
  }
  private arguments(args: Argument[], callee: Node, context: Context, callNode?: Node): string {
    const name = callee.kind === 'identifier' || callee.kind === 'member' ? callee.name : '';
    const params = (callNode ? this.callParamNames.get(callNode) : undefined) ??
      this.functions.get(name)?.params.map(p => p.name) ??
      this.classes.get(name)?.params.map(p => p.name);
    const builtinParams: Record<string, string[]> = {
      joinToString: ['separator', 'prefix', 'postfix', 'limit', 'truncated', 'transform'],
      windowed: ['size', 'step', 'partialWindows', 'transform'], chunked: ['size', 'transform'],
      substring: ['startIndex', 'endIndex'], split: ['delimiter', 'ignoreCase', 'limit'],
    };
    const names = params ?? builtinParams[name];
    const items: { target: number; expr: string }[] = [];
    const useCoroutine = this.isBuiltinCoroutine(callee, context, coroutineBuilders);
    const useReceiver = !useCoroutine && receiverBuilders.has(name) && !(callee.kind === 'identifier' && (this.bound(name) || context.methods?.has(name)));
    let maxTarget = -1;
    let reordered = false;
    args.forEach((a, index) => {
      const target = a.name && names ? names.indexOf(a.name) : index;
      if (target < 0) throw new Error(`Unknown argument '${a.name}' for ${name}`);
      if (target < maxTarget) reordered = true;
      maxTarget = Math.max(maxTarget, target);
      const flowValue = (name === 'collect' || (['map', 'filter'].includes(name) && callee.kind === 'member' && this.isFlow(callee.object)));
      const mode = flowValue ? 'flowValue' : useCoroutine ? 'coroutine' : name === 'sequence' && !this.bound('sequence') ? 'sequence' : useReceiver ? 'receiver' : undefined;
      items.push({ target, expr: this.expression(a.value, context, mode) });
    });
    if (!reordered) {
      const emitted: string[] = [];
      for (const item of items) emitted[item.target] = item.expr;
      return Array.from({ length: emitted.length }, (_, i) => emitted[i] ?? 'undefined').join(',');
    }
    const temps = items.map(() => this.fresh());
    const slots = Array.from({ length: maxTarget + 1 }, () => 'undefined');
    items.forEach((item, i) => { slots[item.target] = temps[i]; });
    return `...((${temps.join(',')})=>[${slots.join(',')}])(${items.map(item => item.expr).join(',')})`;
  }
  private isFlow(node: Node): boolean {
    return this.type(node).startsWith('Flow') || (node.kind === 'call' && (node.callee.kind === 'identifier' && ['flow', 'flowOf'].includes(node.callee.name) || node.callee.kind === 'member' && this.isFlow(node.callee.object)));
  }
  private expression(node: Node, context: Context, lambdaMode?: 'coroutine' | 'sequence' | 'flowValue' | 'receiver'): string {
    switch (node.kind) {
      case 'identifier': {
        if (node.name === 'this') return context.self ?? 'undefined';
        const resolved = this.resolveId(node.name);
        if (resolved !== undefined) return this.topObjectGetters.get(resolved) ?? resolved;
        if (context.fields?.has(node.name) && context.self) return `${context.self}[${quote(node.name)}]`;
        if (context.methods?.has(node.name) && context.self) return `${context.self}[${quote(node.name)}].bind(${context.self})`;
        if (this.implicitMembers.has(node) && context.self) return `$R.get(${context.self},${quote(node.name)})`;
        return `$R.call(${quote(node.name)},[])`;
      }
      case 'literal': {
        if (node.literalType === 'Long') return `$R.long(${quote(node.value.replace(/[Ll]$/, ''))})`;
        if (node.literalType === 'Char') return `$R.char(${quote(node.value)})`;
        if (node.literalType === 'String') return quote(node.value);
        if (node.literalType === 'Int' && /^0[bBxX]/i.test(node.value)) return `(${node.value}|0)`;
        return node.literalType === 'Double' ? node.value.replace(/[fF]$/, '') : node.value;
      }
      case 'template': return '(' + node.parts.map(p => typeof p === 'string' ? quote(p) : `$R.str(${this.expression(p, context)},${quote(this.type(p))})`).join('+') + ')';
      case 'member': {
        if (node.object.kind === 'identifier' && !this.bound(node.object.name) && !context.fields?.has(node.object.name)) {
          const constants: Record<string, string> = {
            'Int.MAX_VALUE': '2147483647', 'Int.MIN_VALUE': '-2147483648',
            'Byte.MAX_VALUE': '127', 'Byte.MIN_VALUE': '-128',
            'Short.MAX_VALUE': '32767', 'Short.MIN_VALUE': '-32768',
            'Long.MAX_VALUE': '$R.long("9223372036854775807")', 'Long.MIN_VALUE': '$R.long("-9223372036854775808")',
            'Double.MAX_VALUE': 'Number.MAX_VALUE', 'Double.POSITIVE_INFINITY': 'Infinity', 'Double.NEGATIVE_INFINITY': '-Infinity',
            'Math.PI': 'Math.PI', 'Math.E': 'Math.E',
          };
          const constant = constants[node.object.name + '.' + node.name]; if (constant) return constant;
        }
        const object = this.expression(node.object, context);
        const propHint = node.name === 'absoluteValue' ? `,${quote(this.type(node.object))}` : '';
        return node.safe ? `((${this.safeParameter})=>${this.safeParameter}==null?null:$R.get(${this.safeParameter},${quote(node.name)}${propHint}))(${object})` : `$R.get(${object},${quote(node.name)}${propHint})`;
      }
      case 'index': return `$R.index(${this.expression(node.object, context)},${this.expression(node.index, context)})`;
      case 'call': {
        const name = node.callee.kind === 'identifier' || node.callee.kind === 'member' ? node.callee.name : '';
        const args = this.arguments(node.args, node.callee, context, node);
        if (name === 'yield' && context.generator) return `(yield ${args})`;
        if (name === 'yieldAll' && context.generator) return `(yield* $R.iterate(${args}))`;
        if (name === 'sequence' && !this.bound('sequence')) return `$R.sequence(${args})`;
        let code: string;
        if (node.callee.kind === 'member') {
          const member = node.callee;
          const staticMath = member.object.kind === 'identifier' && member.object.name === 'Math' && !this.bound('Math');
          if (staticMath && ['abs', 'floor', 'ceil', 'round', 'sqrt', 'pow', 'min', 'max', 'log', 'exp', 'sin', 'cos', 'tan', 'asin', 'acos', 'atan', 'atan2', 'hypot', 'log10'].includes(name)) {
            const argTypes = node.args.map(a => quote(this.type(a.value))).join(',');
            code = `$R.call(${quote('Math.' + name)},[${args}],[],[${argTypes}])`;
          } else {
            const recv = this.expression(member.object, context);
            const recvType = this.type(member.object);
            const hint = name === 'sumOf'
              ? this.type(node)
              : ((name === 'inc' || name === 'dec') && node.args.length === 0 && /^(Byte|Short)\??$/.test(recvType)) || name === 'mod' || name === 'rem' || name === 'roundToInt' || name === 'roundToLong' || name === 'orEmpty'
                ? recvType
                : '';
            const passType = hint ? `,${quote(hint)}` : '';
            code = member.safe ? `((${this.safeParameter})=>${this.safeParameter}==null?null:$R.method(${this.safeParameter},${quote(name)},[${args}]${passType}))(${recv})` : `$R.method(${recv},${quote(name)},[${args}]${passType})`;
          }
        } else if (node.callee.kind === 'identifier' && this.implicitMembers.has(node.callee) && context.self) {
          code = `$R.method(${context.self},${quote(name)},[${args}])`;
        } else if (node.callee.kind === 'identifier' && (this.bound(name) || context.fields?.has(name) || context.methods?.has(name))) {
          const hidden = this.functions.get(name)?.suspend ? '$R' + (args ? ',' : '') : '';
          const calleeExpr = this.expression(node.callee, context);
          const resolvedCls = this.classJsNames.has(calleeExpr) ? 'new ' : '';
          code = `${resolvedCls}${calleeExpr}(${hidden}${args})`;
        } else if (node.callee.kind !== 'identifier') {
          code = `(${this.expression(node.callee, context)})(${args})`;
        } else if (['print', 'println', 'abs', 'min', 'max', 'minOf', 'maxOf', 'round', 'floor', 'ceil', 'sqrt', 'ln', 'log', 'log2', 'log10', 'exp', 'sign', 'truncate'].includes(name)) {
          const argTypes = node.args.map(a => quote(this.type(a.value))).join(',');
          code = `$R.call(${quote(name)},[${args}],${quote(node.typeArgs)},[${argTypes}])`;
        } else code = `$R.call(${quote(name)},[${args}],${quote(node.typeArgs)})`;
        const isFlowTerminal = name === 'toList' && node.callee.kind === 'member' && this.isFlow(node.callee.object);
        const isBuiltinAwait = this.isBuiltinCoroutine(node.callee, context, awaitedCalls);
        if (context.async && (isBuiltinAwait || isFlowTerminal || this.functions.get(name)?.suspend || (this.functions.has(name) && this.hasAwait(this.functions.get(name)!.body)))) code = `(await ${code})`;
        return code;
      }
      case 'lambda': {
        const generator = lambdaMode === 'sequence';
        const coroutine = lambdaMode === 'coroutine' || lambdaMode === 'flowValue';
        const isReceiverLambda = lambdaMode === 'receiver' && node.params.length === 0;
        const async = !generator && (coroutine || this.hasAwait(node.body));
        const lambdaScope = new Map<string, string>();
        let paramCode: string;
        let nextSelf = context.self;
        if (isReceiverLambda) {
          nextSelf = this.fresh();
          paramCode = nextSelf;
        } else {
          const names = node.params.length ? node.params.map(p => p.name) : ['it'];
          paramCode = names.map(n => this.allocId(n, lambdaScope)).join(',');
        }
        this.scopes.push(lambdaScope);
        const body = this.block(node.body, { ...context, self: nextSelf, async, generator, unitReturn: false }, !generator);
        this.scopes.pop();
        if (coroutine) {
          const parameters = lambdaMode === 'flowValue' ? paramCode + ',$scope' : '$scope';
          return `(($parent)=>async(${parameters})=>{const $R=$parent.withScope($scope);${body}})($R)`;
        }
        const fnExpr = `${generator ? 'function*' : async ? 'async ' : ''}(${paramCode})${generator ? '' : '=>'}{${body}}`;
        if (!generator && !async && !isReceiverLambda && this.isPureLambda(node, context)) {
          const fnId = this.fresh();
          this.hoistedClosures.push(`const ${fnId}=${fnExpr};`);
          return fnId;
        }
        return fnExpr;
      }
      case 'binary': {
        if (['=', '+=', '-=', '*=', '/=', '%='].includes(node.op)) return this.assign(node.left, node.right, node.op, context);
        if (node.op === 'in' || node.op === '!in') {
          const right = this.expression(node.right, context);
          const left = this.expression(node.left, context);
          return `${node.op === '!in' ? '!' : ''}$R.method(${right},"contains",[${left}])`;
        }
        const left = this.expression(node.left, context);
        if (node.op === 'is' || node.op === '!is') return `${node.op === '!is' ? '!' : ''}$R.is(${left},${quote(node.right.kind === 'identifier' ? node.right.name : '')})`;
        if (node.op === 'as') return `$R.cast(${left},${quote(node.right.kind === 'identifier' ? node.right.name : 'Any')})`;
        const right = this.expression(node.right, context);
        if (['&&', '||', '===', '!=='].includes(node.op)) return `(${left}${node.op}${right})`;
        if (node.op === '?:') return `(${left}??${right})`;
        return `$R.binary(${quote(node.op)},${left},${right},${quote(this.type(node.left))},${quote(this.type(node.right))})`;
      }
      case 'unary': {
        if (node.op === '++' || node.op === '--') {
          return this.assign(node.operand, node, node.op, context, node.postfix ? 'postfix' : 'prefix');
        }
        if (node.op === '!!') return `$R.nonNull(${this.expression(node.operand, context)})`;
        if (node.op === '*') return `...$R.iterate(${this.expression(node.operand, context)})`;
        return `$R.unary(${quote(node.op)},${this.expression(node.operand, context)},${quote(this.type(node.operand))})`;
      }
      case 'if': case 'when': case 'block': case 'try': {
        const async = context.async && this.hasAwait(node);
        return `(${async ? 'await ' : ''}(${async ? 'async ' : ''}()=>{${this.block(node, context, true)}})())`;
      }
      default: throw new Error(`Cannot use ${node.kind} as an expression`);
    }
  }
  private safeParameter = '$safe';
  private assign(target: Node, value: Node, op: string, context: Context, incDec?: 'prefix' | 'postfix'): string {
    const old = this.fresh(); const next = this.fresh(); let setup = ''; let safeGuard = ''; let read: string; let write: (v: string) => string;
    if (target.kind === 'identifier') {
      read = this.expression(target, context); write = v => `${read}=${v}`;
    } else if (target.kind === 'index') {
      const object = this.fresh(); const index = this.fresh();
      setup = `const ${object}=${this.expression(target.object, context)},${index}=${this.expression(target.index, context)};`;
      read = `$R.index(${object},${index})`; write = v => `$R.setIndex(${object},${index},${v})`;
    } else if (target.kind === 'member') {
      const object = this.fresh(); setup = `const ${object}=${this.expression(target.object, context)};`;
      if (target.safe) safeGuard = `if(${object}==null)return ${incDec ? 'null' : '$R.unit'};`;
      read = `$R.get(${object},${quote(target.name)})`; write = v => `$R.set(${object},${quote(target.name)},${v})`;
    } else throw new Error('Invalid assignment target');
    const async = context.async && (this.hasAwait(target) || (!incDec && this.hasAwait(value)));
    const wrap = (body: string) => `(${async ? 'async ' : ''}()=>{${setup}${safeGuard}${body}})()`;
    const aw = async ? 'await ' : '';
    if (op === '=') return `${aw}${wrap(`const ${next}=${this.expression(value, context)};${write(next)};return $R.unit;`)}`;
    if (incDec) return `${aw}${wrap(`const ${old}=${read};const ${next}=$R.unary(${quote(op)},${old},${quote(this.type(target))});${write(next)};return ${incDec === 'postfix' ? old : next};`)}`;
    return `${aw}${wrap(`const ${old}=${read};const ${next}=$R.binary(${quote(op[0])},${old},${this.expression(value, context)},${quote(this.type(target))},${quote(this.type(value))});${write(next)};return $R.unit;`)}`;
  }
}
