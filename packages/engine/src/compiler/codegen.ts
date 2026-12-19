import type { Argument, ForIteratorOps, InheritedBridge, Node, Parameter, Program, ResolvedExtensionCall, SuperType, VarargCallInfo } from './ast.js';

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
  outerFieldDepths?: Map<string, number>;
  outerMethodDepths?: Map<string, number>;
  outerRefOverride?: string;
  privateMap?: Map<string, string>;
  outerPrivateMaps?: Map<string, Map<string, string>>;
  innerClasses?: Map<string, string>;
  ownerQual?: string;
  companionSelf?: string;
  dispatchHost?: string;
  inheritedHostFields?: Set<string>;
  inheritedHostMethods?: Set<string>;
  superNames?: string[];
  unitReturn?: boolean;
  inIife?: boolean;
  fnRetToken?: string;
  lambdaLabel?: string;
  lambdaTokens?: Map<string, string>;
  loopJumpToken?: string;
  tailRec?: {
    fn: Extract<Node, { kind: 'function' }>;
    label: string;
    slots: string[];
    tailCalls: Set<Node>;
  };
}

const inlineLambdaCalls = new Set([
  'run', 'with', 'let', 'also', 'apply', 'takeIf', 'takeUnless', 'repeat',
  'forEach', 'forEachIndexed', 'map', 'mapIndexed', 'mapNotNull', 'flatMap',
  'filter', 'filterNot', 'filterIndexed', 'any', 'all', 'none', 'count',
  'first', 'firstOrNull', 'last', 'lastOrNull', 'find', 'findLast',
  'onEach', 'onEachIndexed', 'sortedBy', 'sortedByDescending', 'groupBy',
  'associate', 'associateBy', 'associateWith', 'fold', 'reduce', 'sumOf',
]);
const asyncCallBoundary = (name: string) => awaitedCalls.has(name) || coroutineBuilders.has(name) || name === 'sequence';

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
  private companionImplicitMembers: Set<Node>;
  private callCtorIndices: Map<Node, number>;
  private implicitMemberDepths: Map<Node, number>;
  private inheritedDefaults: Map<Node, (Node | undefined)[]>;
  private privateTargets: Map<Node, Node>;
  private inheritedBridges: Map<Node, InheritedBridge[]>;
  private resolvedExtensions: Map<Node, ResolvedExtensionCall>;
  private varargCalls: Map<Node, VarargCallInfo>;
  private assignOpNodes: Map<Node, string>;
  private invokeCalls: Set<Node>;
  private inlineLambdaArgs: Set<Node>;
  private erasedCastTargets: Map<Node, string>;
  private indexSetExtensions: Map<Node, ResolvedExtensionCall>;
  private indexSetOverloads: Map<Node, string>;
  private forIteratorOps: Map<Node, ForIteratorOps>;
  private overloadKeys: Map<Node, string>;
  private resolvedOverloads: Map<Node, string>;
  private extImplicitMembers: Set<Node>;
  private extFnIds = new Map<Node, string>();
  private constObjectValues = new Map<string, Node>();
  constructor(
    types: Map<Node, string>,
    implicitMembers: Set<Node> = new Set(),
    callParamNames: Map<Node, string[]> = new Map(),
    whenBranchSubjectTypes: Map<object, string> = new Map(),
    companionImplicitMembers: Set<Node> = new Set(),
    callCtorIndices: Map<Node, number> = new Map(),
    implicitMemberDepths: Map<Node, number> = new Map(),
    inheritedDefaults: Map<Node, (Node | undefined)[]> = new Map(),
    privateTargets: Map<Node, Node> = new Map(),
    inheritedBridges: Map<Node, InheritedBridge[]> = new Map(),
    resolvedExtensions: Map<Node, ResolvedExtensionCall> = new Map(),
    varargCalls: Map<Node, VarargCallInfo> = new Map(),
    assignOpNodes: Map<Node, string> = new Map(),
    invokeCalls: Set<Node> = new Set(),
    inlineLambdaArgs: Set<Node> = new Set(),
    erasedCastTargets: Map<Node, string> = new Map(),
    indexSetExtensions: Map<Node, ResolvedExtensionCall> = new Map(),
    indexSetOverloads: Map<Node, string> = new Map(),
    forIteratorOps: Map<Node, ForIteratorOps> = new Map(),
    overloadKeys: Map<Node, string> = new Map(),
    resolvedOverloads: Map<Node, string> = new Map(),
    extImplicitMembers: Set<Node> = new Set(),
  ) {
    this.types = types;
    this.implicitMembers = implicitMembers;
    this.callParamNames = callParamNames;
    this.whenBranchSubjectTypes = whenBranchSubjectTypes;
    this.companionImplicitMembers = companionImplicitMembers;
    this.callCtorIndices = callCtorIndices;
    this.implicitMemberDepths = implicitMemberDepths;
    this.inheritedDefaults = inheritedDefaults;
    this.privateTargets = privateTargets;
    this.inheritedBridges = inheritedBridges;
    this.resolvedExtensions = resolvedExtensions;
    this.varargCalls = varargCalls;
    this.assignOpNodes = assignOpNodes;
    this.invokeCalls = invokeCalls;
    this.inlineLambdaArgs = inlineLambdaArgs;
    this.erasedCastTargets = erasedCastTargets;
    this.indexSetExtensions = indexSetExtensions;
    this.indexSetOverloads = indexSetOverloads;
    this.forIteratorOps = forIteratorOps;
    this.overloadKeys = overloadKeys;
    this.resolvedOverloads = resolvedOverloads;
    this.extImplicitMembers = extImplicitMembers;
  }
  private privDeclKey(node: Node, name: string): string {
    const decl = this.privateTargets.get(node);
    return decl ? `$priv_${decl.start}_${name}` : name;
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
      if (n.kind === 'function') {
        if (n.receiver) {
          const extId = this.fresh();
          this.extFnIds.set(n, extId);
          this.functions.set(extId, n);
        } else if (this.overloadKeys.has(n)) {
          this.functions.set(this.overloadKeys.get(n)!, n);
        } else {
          this.allocId(n.name, scope);
          this.functions.set(n.name, n);
        }
      }
      if (n.kind === 'class') {
        const js = this.allocId(n.name, scope);
        this.classes.set(n.name, n);
        if (!n.object) this.classJsNames.add(js);
      }
      if (hoistVars && n.kind === 'variable') {
        for (const name of n.names) {
          if (name !== '$_skip' && !scope.has(name)) this.hoistedGlobals.add(this.allocId(name, scope));
        }
      }
    }
    return scope;
  }
  private isPureLambda(node: Extract<Node, { kind: 'lambda' }>, outer: Context): boolean {
    if (outer.dispatchHost) return false;
    const paramNames = (p: Parameter) => p.destructured?.length ? p.destructured.map(d => d.name) : [p.name];
    const locals = new Set<string>(node.params.length ? node.params.flatMap(paramNames) : ['it']);
    const walk = (n: Node, bound: Set<string>): boolean => {
      const ext = this.resolvedExtensions.get(n);
      if (ext && (ext.isMemberExt || ext.implicitRecvDepth !== undefined)) return false;
      switch (n.kind) {
        case 'identifier': {
          if (n.name === 'this' || n.name === 'super' || this.implicitMembers.has(n) || this.companionImplicitMembers.has(n)) return false;
          if (bound.has(n.name)) return true;
          if (outer.fields?.has(n.name) || outer.methods?.has(n.name) || outer.outerFieldDepths?.has(n.name) || outer.outerMethodDepths?.has(n.name)) return false;
          for (let i = this.scopes.length - 1; i >= 1; i--) if (this.scopes[i].has(n.name)) return false;
          if (this.scopes[0]?.has(n.name) && !this.functions.has(n.name) && !this.topObjectGetters.has(this.scopes[0].get(n.name)!)) return false;
          return true;
        }
        case 'return': return false;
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
          for (const nm of n.params.length ? n.params.flatMap(paramNames) : ['it']) inner.add(nm);
          return walk(n.body, inner);
        }
        case 'for': {
          if (this.forIteratorOps.has(n) || !walk(n.iterable, bound)) return false;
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
        case 'class': case 'function': case 'objectExpr': return false;
        case 'member': return walk(n.object, bound);
        case 'call': return walk(n.callee, bound) && n.args.every(a => walk(a.value, bound));
        case 'index': return !this.indexSetExtensions.has(n) && walk(n.object, bound) && walk(n.index, bound) && (!n.extraIndices || n.extraIndices.every(e => walk(e, bound)));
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
          for (const m of n.members) {
            if (m.kind === 'variable' && m.isConst && m.init?.kind === 'literal') {
              this.constObjectValues.set(`${n.name}.${m.names[0]}`, m.init);
            }
          }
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
      for (const s of cls.bases) {
        const baseExpr = s.node.kind === 'call' ? s.node.callee : s.node;
        const baseName = baseExpr.kind === 'identifier' ? baseExpr.name : '';
        const baseCls = baseName ? topClasses.get(baseName) : undefined;
        if (baseCls && baseCls.enumEntries.length === 0) emitClassWithBases(baseCls, out);
      }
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
  private hasLoopJumpExpr(node: Node, inExpr = false, inLambda = false): boolean {
    switch (node.kind) {
      case 'function': case 'class': case 'lambda': return false;
      case 'while': return !node.doWhile && this.hasLoopJumpExpr(node.condition, true, inLambda);
      case 'for': return this.hasLoopJumpExpr(node.iterable, true, inLambda);
      case 'break': case 'continue': return inExpr || inLambda;
      case 'call': {
        const calleeName = node.callee.kind === 'identifier' || node.callee.kind === 'member' ? node.callee.name : '';
        if (this.hasLoopJumpExpr(node.callee, true, inLambda)) return true;
        return node.args.some(a => a.value.kind === 'lambda'
          ? ((inlineLambdaCalls.has(calleeName) || this.inlineLambdaArgs.has(a.value)) && !asyncCallBoundary(calleeName) ? this.hasLoopJumpExpr(a.value.body, false, true) : false)
          : this.hasLoopJumpExpr(a.value, true, inLambda));
      }
      case 'return': case 'throw': return !!('value' in node && node.value && this.hasLoopJumpExpr(node.value, true, inLambda));
      case 'variable': return !!node.init && this.hasLoopJumpExpr(node.init, true, inLambda);
      case 'block': return node.statements.some(s => this.hasLoopJumpExpr(s, inExpr, inLambda));
      case 'if': return this.hasLoopJumpExpr(node.condition, true, inLambda) || this.hasLoopJumpExpr(node.then, inExpr, inLambda) || (!!node.otherwise && this.hasLoopJumpExpr(node.otherwise, inExpr, inLambda));
      case 'when': return (!!node.subject && this.hasLoopJumpExpr(node.subject, true, inLambda)) || node.branches.some(b => b.conditions.some(c => this.hasLoopJumpExpr(c, true, inLambda)) || this.hasLoopJumpExpr(b.body, inExpr, inLambda));
      case 'try': return this.hasLoopJumpExpr(node.body, inExpr, inLambda) || node.catches.some(c => this.hasLoopJumpExpr(c.body, inExpr, inLambda)) || (!!node.finallyBody && this.hasLoopJumpExpr(node.finallyBody, inExpr, inLambda));
      case 'member': return this.hasLoopJumpExpr(node.object, true, inLambda);
      case 'index': return this.hasLoopJumpExpr(node.object, true, inLambda) || this.hasLoopJumpExpr(node.index, true, inLambda) || !!node.extraIndices?.some(e => this.hasLoopJumpExpr(e, true, inLambda));
      case 'binary': return this.hasLoopJumpExpr(node.left, true, inLambda) || this.hasLoopJumpExpr(node.right, true, inLambda);
      case 'unary': return this.hasLoopJumpExpr(node.operand, true, inLambda);
      case 'template': return node.parts.some(p => typeof p !== 'string' && this.hasLoopJumpExpr(p, true, inLambda));
      default: return false;
    }
  }
  private hasTargetReturnExpr(node: Node, targetLabel: string | undefined, inExpr = false, inLambda = false): boolean {
    switch (node.kind) {
      case 'function': case 'class': case 'lambda': return false;
      case 'return':
        if (node.label === targetLabel && (inExpr || inLambda)) return true;
        return !!node.value && this.hasTargetReturnExpr(node.value, targetLabel, true, inLambda);
      case 'call': {
        const calleeName = node.callee.kind === 'identifier' || node.callee.kind === 'member' ? node.callee.name : '';
        if (this.hasTargetReturnExpr(node.callee, targetLabel, true, inLambda)) return true;
        return node.args.some(a => a.value.kind === 'lambda'
          ? ((inlineLambdaCalls.has(calleeName) || this.inlineLambdaArgs.has(a.value)) && !asyncCallBoundary(calleeName) ? this.hasTargetReturnExpr(a.value.body, targetLabel, false, true) : false)
          : this.hasTargetReturnExpr(a.value, targetLabel, true, inLambda));
      }
      case 'throw': return this.hasTargetReturnExpr(node.value, targetLabel, true, inLambda);
      case 'variable': return !!node.init && this.hasTargetReturnExpr(node.init, targetLabel, true, inLambda);
      case 'block': return node.statements.some(s => this.hasTargetReturnExpr(s, targetLabel, inExpr, inLambda));
      case 'if': return this.hasTargetReturnExpr(node.condition, targetLabel, true, inLambda) || this.hasTargetReturnExpr(node.then, targetLabel, inExpr, inLambda) || (!!node.otherwise && this.hasTargetReturnExpr(node.otherwise, targetLabel, inExpr, inLambda));
      case 'when': return (!!node.subject && this.hasTargetReturnExpr(node.subject, targetLabel, true, inLambda)) || node.branches.some(b => b.conditions.some(c => this.hasTargetReturnExpr(c, targetLabel, true, inLambda)) || this.hasTargetReturnExpr(b.body, targetLabel, inExpr, inLambda));
      case 'while': return this.hasTargetReturnExpr(node.condition, targetLabel, true, inLambda) || this.hasTargetReturnExpr(node.body, targetLabel, false, inLambda);
      case 'for': return this.hasTargetReturnExpr(node.iterable, targetLabel, true, inLambda) || this.hasTargetReturnExpr(node.body, targetLabel, false, inLambda);
      case 'try': return this.hasTargetReturnExpr(node.body, targetLabel, inExpr, inLambda) || node.catches.some(c => this.hasTargetReturnExpr(c.body, targetLabel, inExpr, inLambda)) || (!!node.finallyBody && this.hasTargetReturnExpr(node.finallyBody, targetLabel, inExpr, inLambda));
      case 'member': return this.hasTargetReturnExpr(node.object, targetLabel, true, inLambda);
      case 'index': return this.hasTargetReturnExpr(node.object, targetLabel, true, inLambda) || this.hasTargetReturnExpr(node.index, targetLabel, true, inLambda) || !!node.extraIndices?.some(e => this.hasTargetReturnExpr(e, targetLabel, true, inLambda));
      case 'binary': return this.hasTargetReturnExpr(node.left, targetLabel, true, inLambda) || this.hasTargetReturnExpr(node.right, targetLabel, true, inLambda);
      case 'unary': return this.hasTargetReturnExpr(node.operand, targetLabel, true, inLambda);
      case 'template': return node.parts.some(p => typeof p !== 'string' && this.hasTargetReturnExpr(p, targetLabel, true, inLambda));
      default: return false;
    }
  }
  private collectTailCalls(body: Node, fnName: string, isResult: boolean, shadowed: Set<string>, out = new Set<Node>()): Set<Node> {
    const isSelfCall = (expr: Node) =>
      expr.kind === 'call' && !shadowed.has(fnName) && (
        (expr.callee.kind === 'identifier' && expr.callee.name === fnName) ||
        (expr.callee.kind === 'member' && !expr.callee.safe && expr.callee.object.kind === 'identifier' && expr.callee.object.name === 'this' && expr.callee.name === fnName)
      );
    const scanExprResult = (expr: Node) => {
      if (isSelfCall(expr)) { out.add(expr); return; }
      if (expr.kind === 'if') { scanExprResult(expr.then); if (expr.otherwise) scanExprResult(expr.otherwise); }
      else if (expr.kind === 'when') { expr.branches.forEach(b => scanExprResult(b.body)); }
      else if (expr.kind === 'block') { this.collectTailCalls(expr, fnName, true, new Set(shadowed), out); }
    };
    const scanStmt = (stmt: Node, tail: boolean) => {
      switch (stmt.kind) {
        case 'block': {
          const inner = new Set(shadowed);
          stmt.statements.forEach((s, i) => {
            if (s.kind === 'function' || s.kind === 'class') inner.add(s.name);
            else if (s.kind === 'variable') s.names.forEach(n => inner.add(n));
            else this.collectTailCalls(s, fnName, tail && i === stmt.statements.length - 1, inner, out);
          });
          break;
        }
        case 'return': if (!stmt.label && stmt.value) scanExprResult(stmt.value); break;
        case 'if': scanStmt(stmt.then, tail); if (stmt.otherwise) scanStmt(stmt.otherwise, tail); break;
        case 'when': stmt.branches.forEach(b => scanStmt(b.body, tail)); break;
        case 'while': scanStmt(stmt.body, false); break;
        case 'for': { const inner = new Set(shadowed); stmt.names.forEach(n => inner.add(n)); this.collectTailCalls(stmt.body, fnName, false, inner, out); break; }
        default: if (tail) scanExprResult(stmt);
      }
    };
    if (isResult && !['block', 'return', 'if', 'when', 'while', 'for'].includes(body.kind)) scanExprResult(body);
    else scanStmt(body, isResult);
    return out;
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
            if (name === '$_skip') return '';
            const { jsName, assignOnly } = bindVar(name);
            const val = `$R.method(${temp},${quote(`component${i + 1}`)},[])`;
            return assignOnly ? `${jsName}=${val};` : `${node.mutable ? 'let' : 'const'} ${jsName}=${val};`;
          }).join('');
        }
        return result ? `${stmt}return $R.unit;` : stmt;
      }
      case 'return': {
        const targetTok = node.label ? context.lambdaTokens?.get(node.label) : context.fnRetToken;
        const unitDefault = node.label || context.unitReturn ? '$R.unit' : 'undefined';
        if (!context.inIife && !node.label && node.value && ['if', 'when', 'block'].includes(node.value.kind)) {
          return this.block(node.value, context, true);
        }
        if (!context.inIife && !node.label && node.value?.kind === 'call' && context.tailRec?.tailCalls.has(node.value)) {
          return this.emitTailContinue(node.value, context);
        }
        const val = node.value ? this.expression(node.value, context) : unitDefault;
        if (targetTok && (context.inIife || (!node.label && context.lambdaLabel !== undefined) || (!!node.label && context.lambdaLabel !== node.label))) {
          return `throw {$epikRet:${targetTok},value:${val}};`;
        }
        return `return ${val};`;
      }
      case 'throw': return `throw ${this.expression(node.value, context)};`;
      case 'break': case 'continue':
        if ((context.inIife || context.lambdaLabel !== undefined) && context.loopJumpToken) {
          return `throw {$epikJump:${context.loopJumpToken},kind:${quote(node.kind)}};`;
        }
        return `${node.kind};`;
      case 'if': return `if(${this.expression(node.condition, context)}){${this.block(node.then, context, result)}}${node.otherwise ? `else{${this.block(node.otherwise, context, result)}}` : result ? 'else{return $R.unit;}' : ''}`;
      case 'when': return this.when(node, context, result);
      case 'while': {
        const condNeedsJump = node.doWhile && this.hasLoopJumpExpr(node.condition, true);
        const needsJump = this.hasLoopJumpExpr(node.body) || condNeedsJump;
        const lpTok = needsJump ? this.fresh() : undefined;
        const innerCtx = lpTok ? { ...context, unitReturn: false, inIife: false, loopJumpToken: lpTok } : { ...context, unitReturn: false, inIife: false };
        const rawBody = `$tick();${this.block(node.body, innerCtx)}`;
        const wrappedBody = lpTok ? `try{${rawBody}}catch($je){if($je&&$je.$epikJump===${lpTok}){if($je.kind==='break')break;continue;}throw $je;}` : rawBody;
        let condExpr = this.expression(node.condition, node.doWhile ? innerCtx : context);
        if (condNeedsJump && lpTok) {
          const condAsync = context.async && this.hasAwait(node.condition);
          condExpr = `(${condAsync ? 'await ' : ''}(${condAsync ? 'async ' : ''}()=>{try{return Boolean(${condExpr});}catch($je){if($je&&$je.$epikJump===${lpTok}){return $je.kind!=='break';}throw $je;}})())`;
        }
        const loop = `${lpTok ? `const ${lpTok}={};` : ''}${node.doWhile ? `do{${wrappedBody}}while(${condExpr});` : `while(${condExpr}){${wrappedBody}}`}`;
        return result ? `${loop}return $R.unit;` : loop;
      }
      case 'for': {
        const needsJump = this.hasLoopJumpExpr(node.body);
        const lpTok = needsJump ? this.fresh() : undefined;
        const fOps = this.forIteratorOps.get(node);
        const rawIterExpr = this.expression(node.iterable, context);
        let iterable: string;
        if (fOps) {
          const itVar = this.fresh();
          const makeIt = fOps.iterator ? this.emitExtCall(fOps.iterator, [], context, rawIterExpr) : `$R.method(${rawIterExpr},"iterator",[])`;
          const callHasNext = fOps.hasNext ? this.emitExtCall(fOps.hasNext, [], context, itVar) : `$R.method(${itVar},"hasNext",[])`;
          const callNext = fOps.next ? this.emitExtCall(fOps.next, [], context, itVar) : `$R.method(${itVar},"next",[])`;
          iterable = `{iterator(){const ${itVar}=${makeIt};return{hasNext(){return ${callHasNext};},next(){return ${callNext};}};}}`;
        } else {
          iterable = rawIterExpr;
        }
        const loopScope = new Map<string, string>();
        const isDestr = !!node.destructured || node.names.length > 1;
        const item = isDestr ? this.fresh() : this.allocId(node.names[0], loopScope);
        const destructure = isDestr ? node.names.map((name, i) => {
          if (name === '$_skip') return '';
          const jsName = this.allocId(name, loopScope);
          return `const ${jsName}=$R.method(${item},${quote(`component${i + 1}`)},[]);`;
        }).join('') : '';
        this.scopes.push(loopScope);
        const innerCtx = lpTok ? { ...context, unitReturn: false, inIife: false, loopJumpToken: lpTok } : { ...context, unitReturn: false, inIife: false };
        const rawBody = this.block(node.body, innerCtx);
        this.scopes.pop();
        const wrappedBody = lpTok ? `try{${destructure}${rawBody}}catch($je){if($je&&$je.$epikJump===${lpTok}){if($je.kind==='break')break;continue;}throw $je;}` : `${destructure}${rawBody}`;
        const loop = `${lpTok ? `const ${lpTok}={};` : ''}for(const ${item} of $R.iterate(${iterable})){$tick();${wrappedBody}}`;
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
        return `try{${this.block(node.body, context, result)}}${catches ? `catch(${caught}){if(${caught}&&(${caught}.$epikRet||${caught}.$epikJump))throw ${caught};${catches}else{throw ${caught};}}` : ''}${node.finallyBody ? `finally{${this.block(node.finallyBody, { ...context, unitReturn: false })}}` : ''}`;
      }
      default: {
        if (result && context.tailRec?.tailCalls.has(node) && node.kind === 'call') {
          return this.emitTailContinue(node, context);
        }
        return `${result ? 'return ' : ''}${this.expression(node, context)};`;
      }
    }
  }
  private emitTailContinue(callNode: Extract<Node, { kind: 'call' }>, context: Context): string {
    const tr = context.tailRec!;
    const paramNames = tr.fn.params.map(p => p.name);
    const evalTemps: (string | undefined)[] = paramNames.map(() => undefined);
    const stmts: string[] = [];
    callNode.args.forEach((arg, idx) => {
      const target = arg.name ? paramNames.indexOf(arg.name) : idx;
      if (target >= 0 && target < paramNames.length) {
        const t = this.fresh();
        evalTemps[target] = t;
        stmts.push(`const ${t}=${this.expression(arg.value, context)};`);
      }
    });
    const nextVars: string[] = [];
    const defaultScope = new Map<string, string>();
    this.scopes.push(defaultScope);
    for (let i = 0; i < tr.fn.params.length; i++) {
      const nv = this.fresh();
      nextVars.push(nv);
      if (evalTemps[i] !== undefined) stmts.push(`const ${nv}=${evalTemps[i]};`);
      else if (tr.fn.params[i].defaultValue) stmts.push(`const ${nv}=${this.expression(tr.fn.params[i].defaultValue!, context)};`);
      else stmts.push(`const ${nv}=undefined;`);
      defaultScope.set(tr.fn.params[i].name, nv);
    }
    this.scopes.pop();
    tr.slots.forEach((slot, i) => { stmts.push(`${slot}=${nextVars[i]};`); });
    stmts.push(`continue ${tr.label};`);
    return `{${stmts.join('')}}`;
  }
  private varargArrayName(elemType: string): string {
    const cleanType = elemType.replace(/\s+/g, '').replace(/\b(?:kotlin\.collections\.|kotlin\.)/g, '');
    const map: Record<string, string> = {
      Int: 'IntArray', Long: 'LongArray', Double: 'DoubleArray', Float: 'FloatArray',
      Char: 'CharArray', Boolean: 'BooleanArray', Byte: 'ByteArray', Short: 'ShortArray',
    };
    return map[cleanType] ?? 'Array';
  }
  private memberExtKey(fn: Extract<Node, { kind: 'function' }>): string {
    return fn.isPrivate
      ? `$ext_${fn.start}_${fn.name}`
      : `$ext_${fn.name}_${(fn.receiver ?? '').replace(/\s+/g, '').replace(/<.*>/g, '')}`;
  }
  private emitExtCall(extInfo: ResolvedExtensionCall, argsList: string[], context: Context, recvExpr?: string): string {
    const fn = extInfo.fn;
    let callee: string;
    if (!extInfo.isMemberExt) {
      callee = this.extFnIds.get(fn)!;
    } else {
      const mKey = this.memberExtKey(fn);
      const d = extInfo.implicitRecvDepth ?? 0;
      const baseHost = context.dispatchHost ?? context.self ?? 'this';
      const hostRef = d > 0 ? `${baseHost}${'.$outer'.repeat(d)}` : baseHost;
      callee = `${hostRef}[${quote(mKey)}]`;
    }
    const callArgs = [
      ...(fn.suspend ? ['$R'] : []),
      ...(recvExpr !== undefined ? [recvExpr] : []),
      ...argsList,
    ].join(',');
    const raw = `${callee}(${callArgs})`;
    const isAsync = context.async && (fn.suspend || this.hasAwait(fn.body));
    return isAsync ? `(await ${raw})` : raw;
  }
  private functionDeclaration(node: Extract<Node, { kind: 'function' }>, outer: Context, method = false, jsMethodName?: string): string {
    const async = node.suspend || this.hasAwait(node.body);
    const returnsUnit = !node.expressionBody && (!node.returnType || node.returnType === 'Unit');
    const isExt = !!node.receiver;
    const isMemberExt = isExt && method;
    const methodSelf = isExt ? this.fresh() : method ? this.fresh() : outer.self;
    const dispatchSelf = isMemberExt ? this.fresh() : undefined;
    let pushedDispatch = false;
    if (isMemberExt && dispatchSelf) {
      const dispatchScope = new Map<string, string>();
      for (const f of outer.inheritedHostFields ?? []) dispatchScope.set(f, `$R.get(${dispatchSelf},${quote(f)})`);
      for (const m of outer.inheritedHostMethods ?? []) dispatchScope.set(m, `${dispatchSelf}[${quote(m)}].bind(${dispatchSelf})`);
      for (const f of outer.fields ?? []) dispatchScope.set(f, `${dispatchSelf}[${quote(outer.privateMap?.get(f) ?? f)}]`);
      for (const m of outer.methods ?? []) {
        const mk = outer.privateMap?.get(m) ?? m;
        dispatchScope.set(m, `${dispatchSelf}[${quote(mk)}].bind(${dispatchSelf})`);
      }
      for (const [f, d] of outer.outerFieldDepths ?? []) dispatchScope.set(f, `$R.get(${dispatchSelf}${'.$outer'.repeat(d)},${quote(outer.privateMap?.get(f) ?? f)})`);
      for (const [m, d] of outer.outerMethodDepths ?? []) {
        const mk = outer.privateMap?.get(m) ?? m;
        dispatchScope.set(m, `${dispatchSelf}${'.$outer'.repeat(d)}[${quote(mk)}].bind(${dispatchSelf}${'.$outer'.repeat(d)})`);
      }
      this.scopes.push(dispatchScope);
      pushedDispatch = true;
    }
    const fnScope = new Map<string, string>();
    const retTok = this.hasTargetReturnExpr(node.body, undefined) || this.hasTargetReturnExpr(node.body, node.name) ? this.fresh() : undefined;
    const nextLambdaTokens = new Map(outer.lambdaTokens);
    if (retTok) nextLambdaTokens.set(node.name, retTok);
    const context: Context = {
      ...outer,
      ...(isMemberExt ? { fields: undefined, methods: undefined, outerFieldDepths: undefined, outerMethodDepths: undefined, outerRefOverride: undefined, dispatchHost: dispatchSelf } : {}),
      self: methodSelf,
      async,
      generator: false,
      unitReturn: returnsUnit,
      inIife: false,
      fnRetToken: retTok,
      lambdaLabel: undefined,
      loopJumpToken: undefined,
      lambdaTokens: nextLambdaTokens,
    };
    this.scopes.push(fnScope);
    const outerParamJs = node.params.map(p => this.allocId(p.name, fnScope));
    const paramParts: string[] = [];
    if (node.suspend) paramParts.push('$R');
    if (isExt) paramParts.push(methodSelf!);
    paramParts.push(...outerParamJs);
    const params = paramParts.join(',');
    const inheritedDefs = this.inheritedDefaults.get(node);
    const defInits = node.params.map((p, i) => {
      if (p.vararg) {
        return `if(${outerParamJs[i]}===undefined)${outerParamJs[i]}=$R.varargPack(${quote(this.varargArrayName(p.type))},[]);`;
      }
      const def = p.defaultValue ?? inheritedDefs?.[i];
      if (!def) return '';
      return `if(${outerParamJs[i]}===undefined)${outerParamJs[i]}=${this.expression(def, context)};`;
    }).join('');
    const tailCalls = node.tailrec ? this.collectTailCalls(node.body, node.name, node.expressionBody || returnsUnit, new Set()) : new Set<Node>();
    let rawCode: string;
    if (tailCalls.size > 0) {
      const tailLabel = this.fresh();
      const slots = node.params.map(() => this.fresh());
      const slotDecls = slots.map((s, i) => `let ${s}=${outerParamJs[i]};`).join('');
      const iterScope = new Map<string, string>();
      const iterBindings = node.params.map((p, i) => {
        const localJs = this.allocId(p.name, iterScope);
        return `const ${localJs}=${slots[i]};`;
      }).join('');
      this.scopes.push(iterScope);
      const tailCtx: Context = { ...context, tailRec: { fn: node, label: tailLabel, slots, tailCalls } };
      const inner = node.expressionBody
        ? this.block(node.body, tailCtx, true)
        : `${this.block(node.body, tailCtx)}${returnsUnit ? ';return $R.unit;' : ''}`;
      this.scopes.pop();
      rawCode = `${slotDecls}${tailLabel}:while(true){$tick();{${iterBindings}${inner}}}`;
    } else {
      rawCode = node.expressionBody
        ? this.block(node.body, context, true)
        : `${this.block(node.body, context)}${returnsUnit ? ';return $R.unit;' : ''}`;
    }
    this.scopes.pop();
    if (pushedDispatch) this.scopes.pop();
    const wrapped = retTok ? `const ${retTok}={};try{${rawCode}}catch($re){if($re&&$re.$epikRet===${retTok})return $re.value;throw $re;}` : rawCode;
    const ovDeclKey = this.overloadKeys.get(node);
    const header = isMemberExt
      ? `[${quote(this.memberExtKey(node))}]`
      : isExt
        ? `function ${this.extFnIds.get(node) ?? this.allocId(node.name)}`
        : ovDeclKey
          ? (method ? `[${quote(ovDeclKey)}]` : `function ${ovDeclKey}`)
          : method
            ? `[${quote(jsMethodName ?? node.name)}]`
            : `function ${this.resolveId(node.name) ?? rawIdentifier(node.name)}`;
    const selfDecl = isMemberExt ? `const ${dispatchSelf}=this;` : method ? `const ${methodSelf}=this;` : '';
    return `${async ? 'async ' : ''}${header}(${params}){$tick();${selfDecl}${defInits}${wrapped}}`;
  }
  private parameters(params: Parameter[], context: Context, targetScope?: Map<string, string>): string {
    return params.map(p => {
      const def = p.defaultValue ? '=' + this.expression(p.defaultValue, context) : '';
      const jsName = this.allocId(p.name, targetScope);
      return jsName + def;
    }).join(',');
  }
  private splitBases(bases: SuperType[], ownerQual?: string) {
    let classBase: SuperType | undefined;
    const ifaces: SuperType[] = [];
    for (const s of bases) {
      const plain = s.type.replace(/\?$/, '').replace(/<.*>$/, '');
      const simple = plain.split('.').pop()!;
      let decl = this.classes.get(plain);
      if (!decl && ownerQual) {
        const parts = ownerQual.split('.');
        for (let i = parts.length; i >= 1 && !decl; i--) {
          decl = this.classes.get([...parts.slice(0, i), plain].join('.'));
        }
      }
      if (!decl) decl = this.classes.get(simple);
      if (!classBase && (s.hasArgs || (decl && !decl.isInterface))) classBase = s;
      else if (!['Comparable', 'Comparator', 'Iterable', 'MutableIterable', 'Iterator', 'MutableIterator'].includes(simple)) ifaces.push(s);
    }
    return { classBase, ifaces, superNames: bases.map(b => b.type.replace(/\?$/, '').replace(/<.*>$/, '')) };
  }
  private emitAccessors(varMembers: Extract<Node, { kind: 'variable' }>[], context: Context, keyFn: (m: Extract<Node, { kind: 'variable' }>, n: string) => string = (_, n) => n): string {
    return varMembers.flatMap(m => {
      if (m.isAbstract) return [];
      const name = m.names[0];
      const storeKey = keyFn(m, name);
      if (!m.getter && !m.setter) {
        if ((!m.isOverride && !m.isOpen) || !m.init || m.isPrivate) return [];
        const ovKey = `$slot_${m.start}_${name}`;
        return `get [${quote(storeKey)}](){return this[${quote(ovKey)}];}` +
          (m.mutable ? `set [${quote(storeKey)}]($v){this[${quote(ovKey)}]=$v;}` : '');
      }
      const out: string[] = [];
      if (m.getter) {
        const gSelf = this.fresh();
        const gScope = new Map<string, string>([['field', `${gSelf}[${quote('$backing_' + storeKey)}]`]]);
        this.scopes.push(gScope);
        const body = this.block(m.getter.body, { ...context, self: gSelf, async: false, unitReturn: false }, m.getter.expressionBody || true);
        this.scopes.pop();
        out.push(`get [${quote(storeKey)}](){const ${gSelf}=this;${body}}`);
      }
      if (m.setter) {
        const sSelf = this.fresh();
        const pName = m.setter.param ?? 'value';
        const sScope = new Map<string, string>([['field', `${sSelf}[${quote('$backing_' + storeKey)}]`]]);
        const pJs = this.allocId(pName, sScope);
        this.scopes.push(sScope);
        const body = this.block(m.setter.body, { ...context, self: sSelf, async: false, unitReturn: true });
        this.scopes.pop();
        out.push(`set [${quote(storeKey)}](${pJs}){const ${sSelf}=this;${body}}`);
      }
      return out;
    }).join('');
  }
  private emitInitStatements(members: Node[], context: Context, keyFn: (m: Extract<Node, { kind: 'variable' }>, n: string) => string = (_, n) => n): string {
    const ordered = [
      ...members.filter(m => m.kind === 'variable' && m.isConst),
      ...members.filter(m => !(m.kind === 'variable' && m.isConst)),
    ];
    return ordered.map(m => {
      if (m.kind === 'init') return `{${this.block(m.body, context)}}`;
      if (m.kind === 'variable' && !m.isAbstract) {
        return m.names.map(name => {
          const storeKey = keyFn(m, name);
          if (m.getter || m.setter) {
            return m.init ? `this[${quote('$backing_' + storeKey)}]=${this.expression(m.init, context)};` : '';
          }
          if ((m.isOverride || m.isOpen) && m.init && !m.isPrivate) {
            return `this[${quote('$slot_' + m.start + '_' + name)}]=${this.expression(m.init, context)};`;
          }
          return `this[${quote(storeKey)}]=${m.init ? this.expression(m.init, context) : 'undefined'};`;
        }).join('');
      }
      return '';
    }).join('');
  }
  private isSubclassName(subQual: string, target: string): boolean {
    const queue = [subQual];
    const seen = new Set<string>();
    while (queue.length) {
      const cur = queue.shift()!;
      if (seen.has(cur)) continue;
      seen.add(cur);
      const cls = this.classes.get(cur) ?? this.classes.get(cur.split('.').pop()!);
      if (!cls) continue;
      if (cls.name === target || cur === target) return true;
      for (const b of cls.bases) {
        const plain = b.type.replace(/\?$/, '').replace(/<.*>$/, '');
        queue.push(plain);
      }
    }
    return false;
  }
  private resolveInnerBase(baseExpr: Node, context: Context, ownerQual?: string): { ctorExpr: string; outerArg?: string } | undefined {
    if (baseExpr.kind === 'identifier' && context.innerClasses?.has(baseExpr.name)) {
      const ctorExpr = context.innerClasses.get(baseExpr.name)!;
      return { ctorExpr, outerArg: context.outerRefOverride ?? context.self };
    }
    if (baseExpr.kind === 'member') {
      const obj = baseExpr.object;
      const objName = obj.kind === 'identifier' ? obj.name : '';
      const cls = objName ? this.classes.get(objName) : undefined;
      const isInnerTarget = cls?.members.some(m => m.kind === 'class' && m.isInner && m.name === baseExpr.name);
      if (isInnerTarget) {
        const objExpr = this.expression(obj, context);
        const isClassTarget = cls !== undefined && !context.fields?.has(objName) && this.classJsNames.has(this.resolveId(objName) ?? '');
        let outerArg = objExpr;
        if (context.outerRefOverride && isClassTarget) {
          const parts = (ownerQual ?? '').split('.').filter(Boolean);
          let hops = 0;
          for (let idx = parts.length; idx >= 1; idx--) {
            const q = parts.slice(0, idx).join('.');
            const qCls = this.classes.get(q);
            if (qCls && (qCls.name === objName || this.isSubclassName(q, objName))) break;
            if (qCls?.isInner) hops++;
          }
          outerArg = hops > 0 ? `${context.outerRefOverride}${'.$outer'.repeat(hops)}` : context.outerRefOverride;
        } else if (context.self && isClassTarget) {
          outerArg = context.self;
        }
        return { ctorExpr: `${objExpr}[${quote('$inner_' + baseExpr.name)}]`, outerArg };
      }
    }
    return undefined;
  }
  private classDeclaration(
    node: Extract<Node, { kind: 'class' }>,
    outer: Context,
    ownerQual?: string,
    lazyGetterId?: string,
    parentContainerExpr?: string,
    outerCapturedSelf?: string,
  ): string {
    const qualName = ownerQual ? `${ownerQual}.${node.name}` : node.name;
    this.classes.set(qualName, node);
    const astKey = `${node.start}:${node.end}`;
    const companion = node.members.find((m): m is Extract<Node, { kind: 'class' }> => m.kind === 'class' && !!m.isCompanion);
    const nonCompMembers = node.members.filter(m => m !== companion);
    const varMembers = nonCompMembers.filter((m): m is Extract<Node, { kind: 'variable' }> => m.kind === 'variable');
    const allFnMembers = nonCompMembers.filter((m): m is Extract<Node, { kind: 'function' }> => m.kind === 'function');
    const methodMembers = allFnMembers.filter(m => !m.isAbstract);
    const nestedMembers = nonCompMembers.filter((m): m is Extract<Node, { kind: 'class' }> => m.kind === 'class');
    const secondaryCtors = nonCompMembers.filter((m): m is Extract<Node, { kind: 'constructor' }> => m.kind === 'constructor');
    const localPrivMap = new Map<string, string>();
    for (const v of varMembers) if (v.isPrivate) for (const vn of v.names) localPrivMap.set(vn, `$priv_${v.start}_${vn}`);
    for (const f of allFnMembers) if (f.isPrivate) localPrivMap.set(f.name, `$priv_${f.start}_${f.name}`);
    const privVarKey = (m: Extract<Node, { kind: 'variable' }>, name: string) => m.isPrivate ? `$priv_${m.start}_${name}` : name;
    const privFnKey = (m: Extract<Node, { kind: 'function' }>) => this.overloadKeys.get(m) ?? (m.isPrivate ? `$priv_${m.start}_${m.name}` : m.name);
    const mergedPrivMap = new Map<string, string>([...(outer.privateMap ?? []), ...localPrivMap]);
    const storedFields = new Set([
      ...node.params.map(p => p.name),
      ...varMembers.filter(m => !m.isAbstract && !m.getter && !m.setter).flatMap(m => m.names.map(vn =>
        (m.isOverride || m.isOpen) && m.init && !m.isPrivate ? `$slot_${m.start}_${vn}` : privVarKey(m, vn),
      )),
    ]);
    const fields = new Set([
      ...node.params.map(p => p.name),
      ...varMembers.flatMap(m => m.names),
    ]);
    const methods = new Set([
      ...allFnMembers.filter(m => !m.receiver).map(m => m.name),
      ...nestedMembers.filter(n => !!n.isInner).map(n => n.name),
    ]);
    const clsSelf = this.fresh();
    const outerCaptureScope = new Map<string, string>();
    const nextOuterFieldDepths = new Map<string, number>();
    const nextOuterMethodDepths = new Map<string, number>();
    if (outerCapturedSelf) {
      for (const [f, d] of outer.outerFieldDepths ?? []) if (!fields.has(f) && !methods.has(f)) nextOuterFieldDepths.set(f, d + 1);
      for (const [m, d] of outer.outerMethodDepths ?? []) if (!fields.has(m) && !methods.has(m)) nextOuterMethodDepths.set(m, d + 1);
      for (const f of outer.fields ?? []) if (!fields.has(f) && !methods.has(f)) nextOuterFieldDepths.set(f, 1);
      for (const m of outer.methods ?? []) if (!fields.has(m) && !methods.has(m)) nextOuterMethodDepths.set(m, 1);
    } else if (outer.self) {
      for (const f of outer.fields ?? []) if (!fields.has(f) && !methods.has(f)) outerCaptureScope.set(f, `${outer.self}[${quote(outer.privateMap?.get(f) ?? f)}]`);
      for (const m of outer.methods ?? []) if (!fields.has(m) && !methods.has(m)) {
        const mk = outer.privateMap?.get(m) ?? m;
        outerCaptureScope.set(m, `${outer.self}[${quote(mk)}].bind(${outer.self})`);
      }
    }
    this.scopes.push(outerCaptureScope);
    const clsName = parentContainerExpr ? this.fresh() : (this.resolveId(node.name) ?? rawIdentifier(node.name));
    const ctorId = node.object ? this.fresh() : clsName;
    const instId = lazyGetterId ? this.fresh() : clsName;
    const containerRef = node.object ? instId : ctorId;
    const enumTarget = parentContainerExpr ?? clsName;
    const compGetFn = companion ? this.fresh() : undefined;
    const memberScope = new Map<string, string>();
    if (companion && compGetFn) memberScope.set(companion.name, `${compGetFn}()`);
    if (node.enumEntries.length) {
      for (const entry of node.enumEntries) memberScope.set(entry.name, `${enumTarget}[${quote(entry.name)}]`);
    }
    const innerCtorVars = new Map<Node, string>();
    const innerClassesMap = new Map<string, string>(outer.innerClasses ?? []);
    const preInnerDecls: string[] = [];
    const nestedClassDecls: string[] = [];
    const nestedObjectDecls: string[] = [];
    const nestedAttach: string[] = [];
    const nestedHelpers = new Map<string, string>();
    for (const nested of nestedMembers) {
      if (nested.isInner) {
        const iVar = this.fresh();
        innerCtorVars.set(nested, iVar);
        innerClassesMap.set(nested.name, iVar);
        preInnerDecls.push(`let ${iVar};`);
      } else if (nested.object) {
        const nGetFn = this.fresh();
        nestedHelpers.set(nested.name, nGetFn);
        memberScope.set(nested.name, `${nGetFn}()`);
      } else {
        const nHelper = this.fresh();
        nestedHelpers.set(nested.name, nHelper);
        memberScope.set(nested.name, nHelper);
      }
    }
    this.scopes.push(memberScope);
    const { classBase, ifaces, superNames } = this.splitBases(node.bases, ownerQual);
    const inheritedHostFields = new Set<string>();
    const inheritedHostMethods = new Set<string>();
    const ancSeen = new Set<string>([qualName]);
    const ancQueue = [...superNames];
    while (ancQueue.length) {
      const aName = ancQueue.shift()!;
      if (ancSeen.has(aName)) continue;
      ancSeen.add(aName);
      const ancCls = this.classes.get(aName) ?? this.classes.get(aName.split('.').pop()!);
      if (!ancCls) continue;
      for (const p of ancCls.params) if (p.property) inheritedHostFields.add(p.name);
      for (const m of ancCls.members) {
        if (m.kind === 'variable' && !m.isPrivate) for (const vn of m.names) inheritedHostFields.add(vn);
        if (m.kind === 'function' && !m.isPrivate && !m.receiver) inheritedHostMethods.add(m.name);
      }
      for (const b of ancCls.bases) ancQueue.push(b.type.replace(/\?$/, '').replace(/<.*>$/, ''));
    }
    const ifaceArrayExpr = `[${ifaces.map(s => this.expression(s.node.kind === 'call' ? s.node.callee : s.node, outer)).join(',')}]`;
    const context: Context = {
      ...outer,
      fields,
      methods,
      inheritedHostFields,
      inheritedHostMethods,
      self: clsSelf,
      ...(outerCapturedSelf ? { outerFieldDepths: nextOuterFieldDepths, outerMethodDepths: nextOuterMethodDepths } : {}),
      privateMap: mergedPrivMap,
      innerClasses: innerClassesMap,
      ownerQual: qualName,
      companionSelf: compGetFn ? `${compGetFn}()` : outer.companionSelf,
      superNames,
      async: false,
      unitReturn: false,
    };
    const tagVars = secondaryCtors.map(() => this.fresh());
    const tagDecls = tagVars.map(t => `const ${t}=Symbol();`).join('');
    const outerParam = node.isInner ? this.fresh() : undefined;
    const preSuperCtx: Context = outerParam
      ? { ...context, outerRefOverride: outerParam }
      : (outerCapturedSelf && outer.self ? { ...context, outerRefOverride: outer.self } : context);
    const emitCtorBody = () => {
      const baseExpr = classBase ? (classBase.node.kind === 'call' ? classBase.node.callee : classBase.node) : undefined;
      const innerBaseInfo = baseExpr ? this.resolveInnerBase(baseExpr, outerParam ? { ...outer, innerClasses: innerClassesMap, outerRefOverride: outerParam } : { ...outer, innerClasses: innerClassesMap }, ownerQual) : undefined;
      const compTouch = compGetFn ? `${compGetFn}();` : '';
      const emitSuperArgs = (callNode: Node | undefined, delegateArgs: Argument[], ctorCtx: Context) => {
        if (!baseExpr) return '';
        const supCtorIdx = callNode ? this.callCtorIndices.get(callNode) : undefined;
        const supArgs = delegateArgs.length
          ? this.arguments(delegateArgs, classBase!.node.kind === 'call' ? classBase!.node.callee : baseExpr, ctorCtx, callNode)
          : '';
        const supTarget = innerBaseInfo ? innerBaseInfo.ctorExpr : this.expression(baseExpr, ctorCtx);
        const parts: string[] = [];
        if (innerBaseInfo?.outerArg) parts.push(innerBaseInfo.outerArg);
        if (supCtorIdx !== undefined) parts.push(`${supTarget}.$tag${supCtorIdx}`);
        if (supArgs) parts.push(supArgs);
        return `super(${parts.join(',')});`;
      };
      if (secondaryCtors.length === 0) {
        const ctorScope = new Map<string, string>();
        this.scopes.push(ctorScope);
        const rawParams = this.parameters(node.params, { ...preSuperCtx, self: undefined }, ctorScope);
        const params = outerParam ? (rawParams ? `${outerParam},${rawParams}` : outerParam) : rawParams;
        const superCall = classBase
          ? emitSuperArgs(classBase.node.kind === 'call' ? classBase.node : undefined, classBase.node.kind === 'call' ? classBase.node.args : [], preSuperCtx)
          : '';
        const outerAssign = outerParam ? `this.$outer=${outerParam};` : '';
        const varargInits = node.params.map(p => {
          if (!p.vararg) return '';
          const pJs = ctorScope.get(p.name) ?? rawIdentifier(p.name);
          return `if(${pJs}===undefined)${pJs}=$R.varargPack(${quote(this.varargArrayName(p.type))},[]);`;
        }).join('');
        const assignments = node.params.map(p => `this[${quote(p.name)}]=${ctorScope.get(p.name) ?? rawIdentifier(p.name)};`).join('');
        const initializers = this.emitInitStatements(nonCompMembers, context, privVarKey);
        this.scopes.pop();
        return `constructor(${params}){${superCall}const ${clsSelf}=this;${outerAssign}${compTouch}${varargInits}${assignments}${initializers}}`;
      }
      const argsVar = this.fresh();
      const offset = outerParam ? 1 : 0;
      const emitPrimaryBranch = (
        argExprs: string[] | undefined,
        callerCtx: Context,
        postBodies: { body?: Node; scope: Map<string, string> }[],
      ) => {
        const pScope = new Map<string, string>();
        const argInit: string[] = [];
        node.params.forEach((p, pi) => {
          const pJs = this.allocId(p.name, pScope);
          const rawExpr = argExprs ? (argExprs[pi] ?? 'undefined') : `${argsVar}[${pi + offset}]`;
          this.scopes.push(pScope);
          const defExpr = p.defaultValue ? this.expression(p.defaultValue, callerCtx) : 'undefined';
          this.scopes.pop();
          argInit.push(`let ${pJs}=${rawExpr};${p.defaultValue ? `if(${pJs}===undefined)${pJs}=${defExpr};` : ''}`);
        });
        this.scopes.push(pScope);
        const supCall = classBase
          ? emitSuperArgs(classBase.node.kind === 'call' ? classBase.node : undefined, classBase.node.kind === 'call' ? classBase.node.args : [], preSuperCtx)
          : '';
        const outerAssign = outerParam ? `const ${clsSelf}=this;this.$outer=${outerParam};` : `const ${clsSelf}=this;`;
        const assigns = node.params.map(p => `this[${quote(p.name)}]=${pScope.get(p.name) ?? rawIdentifier(p.name)};`).join('');
        const inits = this.emitInitStatements(nonCompMembers, context, privVarKey);
        this.scopes.pop();
        const bodies = postBodies.map(pb => {
          if (!pb.body) return '';
          this.scopes.push(pb.scope);
          const code = `{${this.block(pb.body, context)}}`;
          this.scopes.pop();
          return code;
        }).join('');
        return `{${argInit.join('')}${supCall}${outerAssign}${compTouch}${assigns}${inits}${bodies}}`;
      };
      const emitSecondaryChain = (
        ctorIdx: number,
        argExprs: string[] | undefined,
        postBodies: { body?: Node; scope: Map<string, string> }[],
        depth = 0,
      ): string => {
        if (depth > secondaryCtors.length) throw new Error('Cyclic constructor delegation');
        const c = secondaryCtors[ctorIdx];
        const cScope = new Map<string, string>();
        const cInits: string[] = [];
        c.params.forEach((p, pi) => {
          const pJs = this.allocId(p.name, cScope);
          const rawExpr = argExprs ? (argExprs[pi] ?? 'undefined') : `${argsVar}[${pi + offset + 1}]`;
          this.scopes.push(cScope);
          const defExpr = p.defaultValue ? this.expression(p.defaultValue, { ...preSuperCtx, self: undefined }) : 'undefined';
          this.scopes.pop();
          const varargFallback = p.vararg ? `if(${pJs}===undefined)${pJs}=$R.varargPack(${quote(this.varargArrayName(p.type))},[]);` : '';
          cInits.push(`let ${pJs}=${rawExpr};${varargFallback}${p.defaultValue ? `if(${pJs}===undefined)${pJs}=${defExpr};` : ''}`);
        });
        this.scopes.push(cScope);
        const delArgExprs = c.delegateArgs.map(a => this.expression(a.value, { ...preSuperCtx, self: undefined }));
        const nextPost = [{ body: c.body, scope: cScope }, ...postBodies];
        if (c.delegateKind === 'this') {
          const targetIdx = this.callCtorIndices.get(c);
          const delegated = targetIdx !== undefined
            ? `{${cInits.join('')}${emitSecondaryChain(targetIdx, delArgExprs, nextPost, depth + 1)}}`
            : `{${cInits.join('')}${emitPrimaryBranch(delArgExprs, preSuperCtx, nextPost)}}`;
          this.scopes.pop();
          return delegated;
        }
        const supCall = classBase
          ? emitSuperArgs(c.delegateKind === 'super' ? c : (classBase.node.kind === 'call' ? classBase.node : undefined), c.delegateKind === 'super' ? c.delegateArgs : (classBase.node.kind === 'call' ? classBase.node.args : []), { ...preSuperCtx, self: undefined })
          : '';
        const outerAssign = outerParam ? `const ${clsSelf}=this;this.$outer=${outerParam};` : `const ${clsSelf}=this;`;
        const inits = this.emitInitStatements(nonCompMembers, context, privVarKey);
        this.scopes.pop();
        const bodies = nextPost.map(pb => {
          if (!pb.body) return '';
          this.scopes.push(pb.scope);
          const code = `{${this.block(pb.body, context)}}`;
          this.scopes.pop();
          return code;
        }).join('');
        return `{${cInits.join('')}${supCall}${outerAssign}${compTouch}${inits}${bodies}}`;
      };
      const tagCheckExpr = outerParam ? `${argsVar}[1]` : `${argsVar}[0]`;
      const branches = secondaryCtors.map((_, i) => `if(${tagCheckExpr}===${tagVars[i]})${emitSecondaryChain(i, undefined, [])}`).join('else ');
      const elseBranch = node.params.length > 0 || !secondaryCtors.length
        ? `else ${emitPrimaryBranch(undefined, preSuperCtx, [])}`
        : `else ${emitSecondaryChain(0, [], [])}`;
      const outerHead = outerParam ? `const ${outerParam}=${argsVar}[0];` : '';
      return `constructor(...${argsVar}){${outerHead}${branches}${elseBranch}}`;
    };
    const ctorCode = node.isInterface ? '' : emitCtorBody();
    const innerProtoMethods = nestedMembers.filter(n => n.isInner).map(nested => {
      const iVar = innerCtorVars.get(nested)!;
      const nSecCtors = nested.members.filter(m => m.kind === 'constructor');
      return `[${quote(nested.name)}](...$a){return new ${iVar}(this,...$a);}` +
        nSecCtors.map((_, si) => `[${quote(`${nested.name}$ctor${si}`)}](...$a){return new ${iVar}(this,${iVar}.$tag${si},...$a);}`).join('');
    }).join('');
    const staticCtorMethods = secondaryCtors.map((_, idx) =>
      `static $ctor${idx}(...$a){return new ${ctorId}(${tagVars[idx]},...$a);}`
    ).join('');
    const accessors = this.emitAccessors(varMembers, context, privVarKey);
    const bridgeMethods = (this.inheritedBridges.get(node) ?? []).map(b => {
      const bScope = new Map<string, string>();
      this.scopes.push(bScope);
      const pJs = b.params.map(p => this.allocId(p, bScope));
      const defCtx: Context = { ...context, fields: undefined, methods: undefined, self: undefined };
      const defInits = b.params.map((_, i) => {
        const def = b.defaults[i];
        return def ? `if(${pJs[i]}===undefined)${pJs[i]}=${this.expression(def, defCtx)};` : '';
      }).join('');
      this.scopes.pop();
      return `[${quote(b.name)}](${pJs.join(',')}){$tick();${defInits}return $R.superMethod(this,[${quote(b.owner)}],${quote(b.name)},[${pJs.join(',')}]);}`;
    }).join('');
    const declarations = methodMembers.map(m => this.functionDeclaration(m, context, true, privFnKey(m))).join('\n') + bridgeMethods + accessors + innerProtoMethods + staticCtorMethods;
    const dataFields = node.params.filter(p => p.property).map(p => p.name);
    let dataMethods = '';
    if (node.data) {
      if (!methods.has('equals')) {
        dataMethods += node.object
          ? `equals($other){return this===$other;}`
          : `equals($other){return $other instanceof ${ctorId}&&${dataFields.map(field => `$R.equals(this[${quote(field)}],$other[${quote(field)}])`).join('&&') || 'true'};}`;
      }
      if (!methods.has('hashCode')) {
        dataMethods += node.object
          ? `hashCode(){return $R.hashCode(${quote(node.name)});}`
          : `hashCode(){let $h=0;${dataFields.map(field => `$h=(Math.imul($h,31)+$R.hashCode(this[${quote(field)}]))|0;`).join('')}return $h;}`;
      }
      if (!methods.has('toString')) {
        dataMethods += node.object
          ? `toString(){return ${quote(node.name)};}`
          : `toString(){return ${quote(node.name + '(')}+${dataFields.map((field, i) => `${quote((i ? ', ' : '') + field + '=')}+$R.dataStr(this[${quote(field)}])`).join('+') || '""'}+")";}`;
      }
      if (!node.object && !methods.has('copy')) {
        const copyParams = dataFields.map((f, i) => `$cp${i}=this[${quote(f)}]`).join(',');
        const copyArgs = dataFields.map((_, i) => `$cp${i}`).join(',');
        dataMethods += `copy(${copyParams}){return new ${ctorId}(${copyArgs});}`;
      }
      if (!node.object) {
        dataFields.forEach((field, i) => {
          const comp = `component${i + 1}`;
          if (!methods.has(comp)) dataMethods += `${comp}(){return this[${quote(field)}];}`;
        });
      }
    }
    const baseExpr = classBase?.node.kind === 'call' ? classBase.node.callee : classBase?.node;
    const baseInner = baseExpr ? this.resolveInnerBase(baseExpr, outerParam ? { ...outer, innerClasses: innerClassesMap } : context, ownerQual) : undefined;
    const base = baseExpr ? ' extends ' + (baseInner ? baseInner.ctorExpr : this.expression(baseExpr, outer)) : '';
    const enumCode = node.enumEntries.length ? (() => {
      const dummyCallee: Node = { kind: 'identifier', name: node.name, start: node.start, end: node.end };
      const enumDone = this.fresh();
      const enumSlots = this.fresh();
      const enumInitFn = this.fresh();
      const entryInits = node.enumEntries.map((entry, i) => {
        const entryNode = entry as unknown as Node;
        const entryCtorIdx = this.callCtorIndices.get(entryNode);
        const rawArgs = entry.args.length ? this.arguments(entry.args, dummyCallee, outer, entryNode) : '';
        const argCode = entryCtorIdx !== undefined ? `${tagVars[entryCtorIdx]}${rawArgs ? ',' + rawArgs : ''}` : rawArgs;
        return `${enumSlots}[${i}]=Object.assign(new ${ctorId}(${argCode}),{name:${quote(entry.name)},ordinal:${i},toString(){return this.name;}});`;
      }).join('');
      const entryProps = node.enumEntries.map((entry, i) =>
        `Object.defineProperty(${enumTarget},${quote(entry.name)},{get(){${enumInitFn}();return ${enumSlots}[${i}];},enumerable:true,configurable:true});`,
      ).join('');
      return `let ${enumDone}=false;const ${enumSlots}=[];function ${enumInitFn}(){if(${enumDone})return;${enumDone}=true;${entryInits}}${entryProps}`;
    })() : '';
    const nestedOuter: Context = node.object ? { ...outer, fields, methods, self: instId, privateMap: mergedPrivMap, companionSelf: compGetFn ? `${compGetFn}()` : outer.companionSelf } : { ...outer, privateMap: mergedPrivMap };
    const innerOuter: Context = {
      ...outer,
      fields,
      methods,
      self: clsSelf,
      ...(outerCapturedSelf ? { outerFieldDepths: nextOuterFieldDepths, outerMethodDepths: nextOuterMethodDepths } : {}),
      privateMap: mergedPrivMap,
      innerClasses: innerClassesMap,
      ownerQual: qualName,
      companionSelf: compGetFn ? `${compGetFn}()` : outer.companionSelf,
    };
    const innerClassInits: string[] = [];
    for (const nested of nestedMembers) {
      if (nested.isInner) {
        const iVar = innerCtorVars.get(nested)!;
        const innerCtorHelper = this.fresh();
        const nestedCode = this.classDeclaration(nested, innerOuter, qualName, undefined, innerCtorHelper, 'inner');
        const exposeTargets = parentContainerExpr ? [containerRef, parentContainerExpr] : [containerRef];
        const exposeInner = exposeTargets.map(t => `${t}[${quote('$inner_' + nested.name)}]=${iVar};`).join('');
        innerClassInits.push(`(() => {${nestedCode} ${iVar}=${innerCtorHelper}.$ctor ?? ${innerCtorHelper};})();${exposeInner}`);
      } else if (nested.object) {
        const nGetFn = nestedHelpers.get(nested.name)!;
        const nestedCode = this.classDeclaration(nested, nestedOuter, qualName, nGetFn);
        nestedObjectDecls.push(nestedCode);
        const targets = parentContainerExpr ? [containerRef, parentContainerExpr] : [containerRef];
        for (const t of targets) {
          nestedAttach.push(`Object.defineProperty(${t},${quote(nested.name)},{get(){return ${nGetFn}();},configurable:true});`);
        }
      } else {
        const nHelper = nestedHelpers.get(nested.name)!;
        const nestedCode = this.classDeclaration(nested, nestedOuter, qualName, undefined, nHelper);
        nestedClassDecls.push(nestedCode);
        nestedAttach.push(`${containerRef}[${quote(nested.name)}]=${nHelper};`);
        if (parentContainerExpr) nestedAttach.push(`${parentContainerExpr}[${quote(nested.name)}]=${nHelper};`);
      }
    }
    let compCode = '';
    if (companion && compGetFn) {
      const compRaw = this.classDeclaration(companion, { ...outer, fields: undefined, methods: undefined, privateMap: mergedPrivMap }, qualName, compGetFn);
      const compVars = companion.members.filter((m): m is Extract<Node, { kind: 'variable' }> => m.kind === 'variable' && !m.isAbstract);
      const compFns = companion.members.filter((m): m is Extract<Node, { kind: 'function' }> => m.kind === 'function' && !m.isAbstract);
      const targets = parentContainerExpr ? [containerRef, parentContainerExpr] : [containerRef];
      const attachComp = targets.flatMap(t => [
        `Object.defineProperty(${t},${quote(companion.name)},{get(){return ${compGetFn}();},configurable:true});`,
        ...compVars.flatMap(v => v.names.flatMap(vn => {
          const pKey = v.isPrivate ? `$priv_${v.start}_${vn}` : vn;
          const keys = pKey === vn ? [vn] : [vn, pKey];
          return keys.map(k =>
            v.getter || v.setter
              ? `Object.defineProperty(${t},${quote(k)},{get(){return $R.get(${compGetFn}(),${quote(pKey)});},set($v){$R.set(${compGetFn}(),${quote(pKey)},$v);},configurable:true});`
              : `Object.defineProperty(${t},${quote(k)},{get(){return ${compGetFn}()[${quote(pKey)}];},set($v){${compGetFn}()[${quote(pKey)}]=$v;},configurable:true});`,
          );
        })),
        ...compFns.flatMap(f => {
          const pKey = f.isPrivate ? `$priv_${f.start}_${f.name}` : f.name;
          const keys = pKey === f.name ? [f.name] : [f.name, pKey];
          return keys.map(k => `${t}[${quote(k)}]=(...$a)=>${compGetFn}()[${quote(pKey)}](...$a);`);
        }),
      ]).join('');
      compCode = `${compRaw}${attachComp}`;
    }
    const allNestedDecls = [...nestedClassDecls, ...nestedObjectDecls].join('');
    this.scopes.pop();
    this.scopes.pop();
    const tagAttach = tagVars.map((t, idx) => `${containerRef}.$tag${idx}=${t};`).join('');
    if (node.object) {
      if (lazyGetterId) {
        const guardId = this.fresh();
        const objCtorCode = ctorCode.replaceAll(`const ${clsSelf}=this;`, `const ${clsSelf}=this;${instId}=this;`);
        return `${preInnerDecls.join('')}${tagDecls}const ${ctorId}=class${base}{${objCtorCode}${declarations}${dataMethods}};let ${instId};let ${guardId}=false;$R.registerClass(${quote(qualName)},${ctorId},${quote([...storedFields])},${node.data},${quote(astKey)},${quote(superNames)},${ifaceArrayExpr});${tagAttach}${compCode}${nestedClassDecls.join('')}${nestedObjectDecls.join('')}${innerClassInits.join('')}function ${lazyGetterId}(){if(!${instId}&&!${guardId}){${guardId}=true;${instId}=new ${ctorId}();${nestedAttach.join('')}}return ${instId};}`;
      }
      const prefix = `let ${instId};`;
      const attachHelper = parentContainerExpr ? `const ${parentContainerExpr}=${instId};` : '';
      return `${preInnerDecls.join('')}${tagDecls}${prefix}const ${ctorId}=class${base}{${ctorCode.replace(`const ${clsSelf}=this;`, `const ${clsSelf}=this;${instId}=this;`)} ${declarations}${dataMethods}};$R.registerClass(${quote(qualName)},${ctorId},${quote([...storedFields])},${node.data},${quote(astKey)},${quote(superNames)},${ifaceArrayExpr});${tagAttach}${instId}=new ${ctorId}();${compCode}${attachHelper}${allNestedDecls}${nestedAttach.join('')}${innerClassInits.join('')}`;
    }
    if (parentContainerExpr) {
      const nSecWrap = secondaryCtors.map((_, idx) => `${parentContainerExpr}[${quote(`$ctor${idx}`)}]=(...$a)=>new ${ctorId}(${tagVars[idx]},...$a);`).join('');
      return `${preInnerDecls.join('')}${tagDecls}const ${ctorId}=class${base}{${ctorCode}${declarations}${dataMethods}};$R.registerClass(${quote(qualName)},${ctorId},${quote([...storedFields])},${node.data},${quote(astKey)},${quote(superNames)},${ifaceArrayExpr});${tagAttach}const ${parentContainerExpr}=Object.assign(function(...$a){return new ${ctorId}(...$a);},{$ctor:${ctorId},${tagVars.map((t, i) => `$tag${i}:${t}`).join(',')}});${nSecWrap}${compCode}${enumCode}${allNestedDecls}${nestedAttach.join('')}${innerClassInits.join('')}`;
    }
    return `${preInnerDecls.join('')}${tagDecls}class ${clsName}${base}{${ctorCode}${declarations}${dataMethods}}$R.registerClass(${quote(qualName)},${clsName},${quote([...storedFields])},${node.data},${quote(astKey)},${quote(superNames)},${ifaceArrayExpr});${tagAttach}${compCode}${enumCode}${allNestedDecls}${nestedAttach.join('')}${innerClassInits.join('')}`;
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
        if (c.kind === 'unary' && ['in', '!in'].includes(c.op)) {
          const inExt = this.resolvedExtensions.get(c);
          const operandExpr = this.expression(c.operand, context);
          const hit = inExt ? this.emitExtCall(inExt, [temp], context, operandExpr) : `$R.method(${operandExpr},"contains",[${temp}])`;
          return c.op === '!in' ? `(!${hit})` : hit;
        }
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
    const varargInfo = callNode ? this.varargCalls.get(callNode) : undefined;
    const vName = varargInfo && names ? names[varargInfo.paramIndex] : undefined;
    const hasNamedDirectVararg = !!(varargInfo && vName && args.some(a => a.name === vName && !a.spread));
    const useCoroutine = this.isBuiltinCoroutine(callee, context, coroutineBuilders);
    const useReceiver = !useCoroutine && receiverBuilders.has(name) && !(callee.kind === 'identifier' && (name === 'run' || this.bound(name) || context.methods?.has(name)));
    const rawItems: { target: number; expr: string; spread?: boolean }[] = [];
    let maxTarget = -1;
    let reordered = false;
    args.forEach((a, index) => {
      let target: number;
      if (a.name && names) {
        target = names.indexOf(a.name);
      } else if (a.value.kind === 'lambda' && index === args.length - 1 && names && names.length > args.length) {
        target = names.length - 1;
      } else if (varargInfo && !hasNamedDirectVararg) {
        target = index >= varargInfo.paramIndex ? varargInfo.paramIndex : index;
      } else {
        target = index;
      }
      if (target < 0) throw new Error(`Unknown argument '${a.name}' for ${name}`);
      if (target < maxTarget) reordered = true;
      maxTarget = Math.max(maxTarget, target);
      const flowValue = (name === 'collect' || (['map', 'filter'].includes(name) && callee.kind === 'member' && this.isFlow(callee.object)));
      const mode = flowValue ? 'flowValue' : useCoroutine ? 'coroutine' : name === 'sequence' && !this.bound('sequence') ? 'sequence' : useReceiver ? 'receiver' : undefined;
      rawItems.push({ target, expr: this.expression(a.value, context, mode, name), spread: a.spread });
    });
    if (varargInfo && !hasNamedDirectVararg) {
      const vIdx = varargInfo.paramIndex;
      const limit = Math.max(maxTarget, vIdx);
      if (!reordered) {
        const vParts: string[] = [];
        const emitted: string[] = [];
        for (const item of rawItems) {
          if (item.target === vIdx) vParts.push(item.spread ? `...$R.iterate(${item.expr})` : item.expr);
          else emitted[item.target] = item.spread ? `...$R.iterate(${item.expr})` : item.expr;
        }
        emitted[vIdx] = `$R.varargPack(${quote(varargInfo.arrayType)},[${vParts.join(',')}])`;
        return Array.from({ length: limit + 1 }, (_, i) => emitted[i] ?? 'undefined').join(',');
      }
      const temps = rawItems.map(() => this.fresh());
      const vTemps: string[] = [];
      const slots = Array.from({ length: limit + 1 }, () => 'undefined');
      rawItems.forEach((item, i) => {
        if (item.target === vIdx) vTemps.push(item.spread ? `...$R.iterate(${temps[i]})` : temps[i]);
        else slots[item.target] = temps[i];
      });
      slots[vIdx] = `$R.varargPack(${quote(varargInfo.arrayType)},[${vTemps.join(',')}])`;
      return `...((${temps.join(',')})=>[${slots.join(',')}])(${rawItems.map(item => item.expr).join(',')})`;
    }
    if (!reordered) {
      const emitted: string[] = [];
      for (const item of rawItems) emitted[item.target] = item.spread ? `...$R.iterate(${item.expr})` : item.expr;
      return Array.from({ length: emitted.length }, (_, i) => emitted[i] ?? 'undefined').join(',');
    }
    const temps = rawItems.map(() => this.fresh());
    const slots = Array.from({ length: maxTarget + 1 }, () => 'undefined');
    rawItems.forEach((item, i) => { slots[item.target] = temps[i]; });
    return `...((${temps.join(',')})=>[${slots.join(',')}])(${rawItems.map(item => item.expr).join(',')})`;
  }
  private isFlow(node: Node): boolean {
    return this.type(node).startsWith('Flow') || (node.kind === 'call' && (node.callee.kind === 'identifier' && ['flow', 'flowOf'].includes(node.callee.name) || node.callee.kind === 'member' && this.isFlow(node.callee.object)));
  }
  private expression(node: Node, context: Context, lambdaMode?: 'coroutine' | 'sequence' | 'flowValue' | 'receiver', lambdaLabelName?: string): string {
    switch (node.kind) {
      case 'identifier': {
        if (node.name === 'this') return context.self ?? 'undefined';
        if (this.extImplicitMembers.has(node) && context.self) {
          return `$R.get(${context.self},${quote(this.privDeclKey(node, node.name))})`;
        }
        if (this.companionImplicitMembers.has(node) && context.companionSelf) {
          return `${context.companionSelf}[${quote(this.privDeclKey(node, node.name))}]`;
        }
        const resolved = this.resolveId(node.name);
        if (resolved !== undefined) return this.topObjectGetters.get(resolved) ?? resolved;
        if (context.fields?.has(node.name)) {
          const baseRef = context.outerRefOverride ?? context.self;
          const fKey = this.privateTargets.has(node) ? this.privDeclKey(node, node.name) : (context.privateMap?.get(node.name) ?? node.name);
          if (baseRef) return `${baseRef}[${quote(fKey)}]`;
        }
        if (context.methods?.has(node.name)) {
          const baseRef = context.outerRefOverride ?? context.self;
          const mKey = this.privateTargets.has(node) ? this.privDeclKey(node, node.name) : (context.privateMap?.get(node.name) ?? node.name);
          if (baseRef) return `${baseRef}[${quote(mKey)}].bind(${baseRef})`;
        }
        if (this.implicitMembers.has(node) && (context.self || context.outerRefOverride)) {
          const d = this.implicitMemberDepths.get(node) ?? 0;
          const recv = context.outerRefOverride
            ? (d <= 1 ? context.outerRefOverride : `${context.outerRefOverride}${'.$outer'.repeat(d - 1)}`)
            : context.self ? `${context.self}${'.$outer'.repeat(d)}` : '';
          if (recv) return `$R.get(${recv},${quote(this.privDeclKey(node, node.name))})`;
        }
        if (context.outerFieldDepths?.has(node.name)) {
          const d = context.outerFieldDepths.get(node.name)!;
          const recv = context.outerRefOverride
            ? (d <= 1 ? context.outerRefOverride : `${context.outerRefOverride}${'.$outer'.repeat(d - 1)}`)
            : context.self ? `${context.self}${'.$outer'.repeat(d)}` : '';
          if (recv) return `$R.get(${recv},${quote(this.privDeclKey(node, node.name))})`;
        }
        if (context.outerMethodDepths?.has(node.name)) {
          const d = context.outerMethodDepths.get(node.name)!;
          const recv = context.outerRefOverride
            ? (d <= 1 ? context.outerRefOverride : `${context.outerRefOverride}${'.$outer'.repeat(d - 1)}`)
            : context.self ? `${context.self}${'.$outer'.repeat(d)}` : '';
          if (recv) {
            const mk = this.privDeclKey(node, node.name);
            return `${recv}[${quote(mk)}].bind(${recv})`;
          }
        }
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
            'Double.MAX_VALUE': 'Number.MAX_VALUE', 'Double.MIN_VALUE': 'Number.MIN_VALUE', 'Double.POSITIVE_INFINITY': 'Infinity', 'Double.NEGATIVE_INFINITY': '-Infinity', 'Double.NaN': 'NaN',
            'Float.MAX_VALUE': '3.4028235e38', 'Float.MIN_VALUE': '1.4e-45', 'Float.POSITIVE_INFINITY': 'Infinity', 'Float.NEGATIVE_INFINITY': '-Infinity', 'Float.NaN': 'NaN',
            'Math.PI': 'Math.PI', 'Math.E': 'Math.E',
          };
          const constant = constants[node.object.name + '.' + node.name]; if (constant) return constant;
        }
        if (node.object.kind === 'identifier' && this.topObjectGetters.has(this.resolveId(node.object.name) ?? '')) {
          const constNode = this.constObjectValues.get(`${node.object.name}.${node.name}`);
          if (constNode) return this.expression(constNode, context);
        }
        const object = this.expression(node.object, context);
        if (node.object.kind === 'identifier' && node.object.name === 'super') {
          return `$R.superGet(${context.self},${node.superTarget ? quote([node.superTarget]) : quote(context.superNames ?? [])},${quote(node.name)})`;
        }
        const memberName = this.privateTargets.has(node)
          ? this.privDeclKey(node, node.name)
          : (node.object.kind === 'identifier' && node.object.name === 'this' ? (context.privateMap?.get(node.name) ?? node.name) : node.name);
        const propHint = node.name === 'absoluteValue' ? `,${quote(this.type(node.object))}` : '';
        return node.safe ? `((${this.safeParameter})=>${this.safeParameter}==null?null:$R.get(${this.safeParameter},${quote(memberName)}${propHint}))(${object})` : `$R.get(${object},${quote(memberName)}${propHint})`;
      }
      case 'index': {
        const obj = this.expression(node.object, context);
        const idxExprs = [node.index, ...(node.extraIndices ?? [])].map(ix => this.expression(ix, context));
        const idxExt = this.resolvedExtensions.get(node);
        if (idxExt) return this.emitExtCall(idxExt, idxExprs, context, obj);
        const ovGet = this.resolvedOverloads.get(node);
        if (ovGet) return `$R.method(${obj},${quote(ovGet)},[${idxExprs.join(',')}])`;
        if (idxExprs.length > 1) return `$R.method(${obj},"get",[${idxExprs.join(',')}])`;
        return `$R.index(${obj},${idxExprs[0]})`;
      }
      case 'call': {
        const name = node.callee.kind === 'identifier' || node.callee.kind === 'member' ? node.callee.name : '';
        const args = this.arguments(node.args, node.callee, context, node);
        const argsArr = args ? [args] : [];
        const extCall = this.resolvedExtensions.get(node);
        if (extCall) {
          if (extCall.isInvoke) {
            const calleeExpr = this.expression(node.callee, context);
            return this.emitExtCall(extCall, argsArr, context, calleeExpr);
          }
          if (node.callee.kind === 'member') {
            const member = node.callee;
            const recv = this.expression(member.object, context);
            return member.safe
              ? `((${this.safeParameter})=>${this.safeParameter}==null?null:${this.emitExtCall(extCall, argsArr, context, this.safeParameter)})(${recv})`
              : this.emitExtCall(extCall, argsArr, context, recv);
          }
          const d = extCall.implicitRecvDepth ?? 0;
          const recv = context.outerRefOverride
            ? (d <= 1 ? context.outerRefOverride : `${context.outerRefOverride}${'.$outer'.repeat(d - 1)}`)
            : context.self ? `${context.self}${'.$outer'.repeat(d)}` : 'undefined';
          return this.emitExtCall(extCall, argsArr, context, recv);
        }
        if (this.invokeCalls.has(node)) {
          const calleeExpr = this.expression(node.callee, context);
          return `$R.method(${calleeExpr},"invoke",[${args}])`;
        }
        if (name === 'yield' && context.generator) return `(yield ${args})`;
        if (name === 'yieldAll' && context.generator) return `(yield* $R.iterate(${args}))`;
        if (name === 'sequence' && !this.bound('sequence')) return `$R.sequence(${args})`;
        const ctorIdx = this.callCtorIndices.get(node);
        let code: string;
        if (node.callee.kind === 'member' && node.callee.object.kind === 'identifier' && node.callee.object.name === 'super') {
          const targetSupers = node.callee.superTarget ? [node.callee.superTarget] : (context.superNames ?? []);
          code = `$R.superMethod(${context.self},${quote(targetSupers)},${quote(name)},[${args}])`;
        } else if (node.callee.kind === 'member') {
          const member = node.callee;
          const staticMath = member.object.kind === 'identifier' && member.object.name === 'Math' && !this.bound('Math');
          if (staticMath && ['abs', 'floor', 'ceil', 'round', 'sqrt', 'pow', 'min', 'max', 'log', 'exp', 'sin', 'cos', 'tan', 'asin', 'acos', 'atan', 'atan2', 'hypot', 'log10'].includes(name)) {
            const argTypes = node.args.map(a => quote(this.type(a.value))).join(',');
            code = `$R.call(${quote('Math.' + name)},[${args}],[],[${argTypes}])`;
          } else {
            const recv = this.expression(member.object, context);
            const recvType = this.type(member.object);
            const ovMember = this.resolvedOverloads.get(node);
            const resolvedMember = ovMember ?? this.privDeclKey(member, name);
            const callMethodName = ctorIdx !== undefined ? `${resolvedMember}$ctor${ctorIdx}` : resolvedMember;
            const hint = name === 'sumOf'
              ? this.type(node)
              : ((name === 'inc' || name === 'dec' || name === 'toString') && node.args.length === 0 && /^(Float|Double)\??$/.test(recvType)) || ((name === 'inc' || name === 'dec') && node.args.length === 0 && /^(Byte|Short)\??$/.test(recvType)) || name === 'mod' || name === 'rem' || name === 'roundToInt' || name === 'roundToLong' || name === 'orEmpty'
                ? recvType
                : '';
            const passType = hint ? `,${quote(hint)}` : '';
            code = member.safe ? `((${this.safeParameter})=>${this.safeParameter}==null?null:$R.method(${this.safeParameter},${quote(callMethodName)},[${args}]${passType}))(${recv})` : `$R.method(${recv},${quote(callMethodName)},[${args}]${passType})`;
          }
        } else if (node.callee.kind === 'identifier' && this.extImplicitMembers.has(node.callee) && context.self) {
          const baseCallName = this.resolvedOverloads.get(node) ?? this.privDeclKey(node.callee, name);
          const callName = ctorIdx !== undefined ? `${baseCallName}$ctor${ctorIdx}` : baseCallName;
          code = `$R.method(${context.self},${quote(callName)},[${args}])`;
        } else if (node.callee.kind === 'identifier' && this.companionImplicitMembers.has(node.callee) && context.companionSelf) {
          const callName = this.privDeclKey(node.callee, name);
          code = `$R.method(${context.companionSelf},${quote(callName)},[${args}])`;
        } else if (node.callee.kind === 'identifier' && this.implicitMembers.has(node.callee) && (context.self || context.outerRefOverride)) {
          const d = this.implicitMemberDepths.get(node.callee) ?? 0;
          const recv = context.outerRefOverride
            ? (d <= 1 ? context.outerRefOverride : `${context.outerRefOverride}${'.$outer'.repeat(d - 1)}`)
            : context.self ? `${context.self}${'.$outer'.repeat(d)}` : '';
          const baseCallName = this.resolvedOverloads.get(node) ?? this.privDeclKey(node.callee, name);
          const callName = ctorIdx !== undefined ? `${baseCallName}$ctor${ctorIdx}` : baseCallName;
          code = `$R.method(${recv},${quote(callName)},[${args}])`;
        } else if (node.callee.kind === 'identifier' && (this.bound(name) || context.fields?.has(name) || context.methods?.has(name) || context.outerFieldDepths?.has(name) || context.outerMethodDepths?.has(name))) {
          if (context.outerMethodDepths?.has(name) && !this.bound(name)) {
            const d = context.outerMethodDepths.get(name)!;
            const recv = context.outerRefOverride
              ? (d <= 1 ? context.outerRefOverride : `${context.outerRefOverride}${'.$outer'.repeat(d - 1)}`)
              : context.self ? `${context.self}${'.$outer'.repeat(d)}` : '';
            const callName = this.resolvedOverloads.get(node) ?? context.privateMap?.get(name) ?? name;
            code = `$R.method(${recv},${quote(ctorIdx !== undefined ? `${callName}$ctor${ctorIdx}` : callName)},[${args}])`;
          } else if (context.methods?.has(name) && !this.bound(name) && !context.fields?.has(name) && (context.outerRefOverride ?? context.self)) {
            const recv = (context.outerRefOverride ?? context.self)!;
            const callName = this.resolvedOverloads.get(node) ?? (this.privateTargets.has(node.callee) ? this.privDeclKey(node.callee, name) : (context.privateMap?.get(name) ?? name));
            code = `$R.method(${recv},${quote(ctorIdx !== undefined ? `${callName}$ctor${ctorIdx}` : callName)},[${args}])`;
          } else {
            const hidden = this.functions.get(name)?.suspend ? '$R' + (args ? ',' : '') : '';
            const ovFn = this.resolvedOverloads.get(node);
            const calleeExpr = ovFn ?? this.expression(node.callee, context);
            if (ctorIdx !== undefined) {
              code = `${calleeExpr}.$ctor${ctorIdx}(${args})`;
            } else {
              const resolvedCls = this.classJsNames.has(calleeExpr) ? 'new ' : '';
              code = `${resolvedCls}${calleeExpr}(${hidden}${args})`;
            }
          }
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
        let destructurePrefix = '';
        let nextSelf = context.self;
        if (isReceiverLambda) {
          nextSelf = this.fresh();
          paramCode = nextSelf;
        } else {
          const rawParams = node.params.length ? node.params : [{ name: 'it', type: 'Unknown', start: node.start, end: node.start + 1 } as Parameter];
          paramCode = rawParams.map(p => {
            const jsName = this.allocId(p.name, lambdaScope);
            if (p.destructured?.length) {
              destructurePrefix += p.destructured.map((part, i) => {
                if (part.name === '_' || part.name === '$_skip') return '';
                const pJs = this.allocId(part.name, lambdaScope);
                return `const ${pJs}=$R.method(${jsName},${quote(`component${i + 1}`)},[]);`;
              }).join('');
            }
            return jsName;
          }).join(',');
        }
        const labelTok = lambdaLabelName && this.hasTargetReturnExpr(node.body, lambdaLabelName) ? this.fresh() : undefined;
        const nextLambdaTokens = new Map(context.lambdaTokens);
        if (lambdaLabelName && labelTok) nextLambdaTokens.set(lambdaLabelName, labelTok);
        this.scopes.push(lambdaScope);
        const rawBody = destructurePrefix + this.block(node.body, {
          ...context,
          self: nextSelf,
          async,
          generator,
          unitReturn: false,
          inIife: false,
          lambdaLabel: lambdaLabelName,
          lambdaTokens: nextLambdaTokens,
          tailRec: undefined,
        }, !generator);
        this.scopes.pop();
        const body = labelTok ? `const ${labelTok}={};try{${rawBody}}catch($le){if($le&&$le.$epikRet===${labelTok})return $le.value;throw $le;}` : rawBody;
        if (coroutine) {
          const parameters = lambdaMode === 'flowValue' ? paramCode + ',$scope' : '$scope';
          return `(($parent)=>async(${parameters})=>{const $R=$parent.withScope($scope);${body}})($R)`;
        }
        const fnExpr = `${generator ? 'function*' : async ? 'async ' : ''}(${paramCode})${generator ? '' : '=>'}{${body}}`;
        if (!generator && !async && !isReceiverLambda && !labelTok && !this.hasLoopJumpExpr(node.body) && this.isPureLambda(node, context)) {
          const fnId = this.fresh();
          this.hoistedClosures.push(`const ${fnId}=${fnExpr};`);
          return fnId;
        }
        return fnExpr;
      }
      case 'binary': {
        if (['=', '+=', '-=', '*=', '/=', '%='].includes(node.op)) return this.assign(node.left, node.right, node.op, context, undefined, node);
        const binExt = this.resolvedExtensions.get(node);
        if (node.op === 'in' || node.op === '!in') {
          const right = this.expression(node.right, context);
          const left = this.expression(node.left, context);
          const hit = binExt ? this.emitExtCall(binExt, [left], context, right) : `$R.method(${right},"contains",[${left}])`;
          return node.op === '!in' ? `(!${hit})` : hit;
        }
        const left = this.expression(node.left, context);
        if (node.op === 'is' || node.op === '!is') return `${node.op === '!is' ? '!' : ''}$R.is(${left},${quote(node.right.kind === 'identifier' ? node.right.name : '')})`;
        if (node.op === 'as') {
          const castTarget = this.erasedCastTargets.get(node) ?? (node.right.kind === 'identifier' ? node.right.name : 'Any');
          return `$R.cast(${left},${quote(castTarget)})`;
        }
        const right = this.expression(node.right, context);
        if (binExt) {
          const callCode = this.emitExtCall(binExt, [right], context, left);
          return ['<', '<=', '>', '>='].includes(node.op) ? `(${callCode}${node.op}0)` : callCode;
        }
        if (['&&', '||', '===', '!=='].includes(node.op)) return `(${left}${node.op}${right})`;
        if (node.op === '?:') return `(${left}??${right})`;
        return `$R.binary(${quote(node.op)},${left},${right},${quote(this.type(node.left))},${quote(this.type(node.right))})`;
      }
      case 'unary': {
        if (node.op === '++' || node.op === '--') {
          return this.assign(node.operand, node, node.op, context, node.postfix ? 'postfix' : 'prefix', node);
        }
        if (node.op === '!!') return `$R.nonNull(${this.expression(node.operand, context)})`;
        if (node.op === '*') return `...$R.iterate(${this.expression(node.operand, context)})`;
        const uExt = this.resolvedExtensions.get(node);
        if (uExt) return this.emitExtCall(uExt, [], context, this.expression(node.operand, context));
        return `$R.unary(${quote(node.op)},${this.expression(node.operand, context)},${quote(this.type(node.operand))})`;
      }
      case 'throw': {
        const async = context.async && this.hasAwait(node.value);
        return `(${async ? 'await ' : ''}(${async ? 'async ' : ''}()=>{throw ${this.expression(node.value, context)};})())`;
      }
      case 'return': {
        const targetTok = node.label ? context.lambdaTokens?.get(node.label) : context.fnRetToken;
        const unitDefault = node.label || context.unitReturn ? '$R.unit' : 'undefined';
        const async = context.async && !!node.value && this.hasAwait(node.value);
        const val = node.value ? this.expression(node.value, { ...context, inIife: true }) : unitDefault;
        if (targetTok) return `(${async ? 'await ' : ''}(${async ? 'async ' : ''}()=>{throw {$epikRet:${targetTok},value:${val}};})())`;
        return `(${async ? 'await ' : ''}(${async ? 'async ' : ''}()=>{return ${val};})())`;
      }
      case 'break': case 'continue':
        return `(()=>{throw {$epikJump:${context.loopJumpToken},kind:${quote(node.kind)}};})()`;
      case 'objectExpr': {
        const clsName = `$Anon_${node.start}`;
        const astKey = `${node.start}:${node.end}`;
        const varMembers = node.members.filter((m): m is Extract<Node, { kind: 'variable' }> => m.kind === 'variable');
        const allFnMembers = node.members.filter((m): m is Extract<Node, { kind: 'function' }> => m.kind === 'function');
        const methodMembers = allFnMembers.filter(m => !m.isAbstract);
        const storedFields = new Set(varMembers.filter(m => !m.isAbstract && !m.getter && !m.setter).flatMap(m => m.names));
        const fields = new Set(varMembers.flatMap(m => m.names));
        const methods = new Set(allFnMembers.map(m => m.name));
        const objSelf = this.fresh();
        const ctorId = this.fresh();
        const outerCaptureScope = new Map<string, string>();
        const objOuterFieldDepths = new Map<string, number>();
        const objOuterMethodDepths = new Map<string, number>();
        const nextOuterRef = context.outerRefOverride;
        if (nextOuterRef) {
          for (const [f, d] of context.outerFieldDepths ?? []) if (!fields.has(f) && !methods.has(f)) objOuterFieldDepths.set(f, d);
          for (const [m, d] of context.outerMethodDepths ?? []) if (!fields.has(m) && !methods.has(m)) objOuterMethodDepths.set(m, d);
        } else {
          for (const [f, d] of context.outerFieldDepths ?? []) {
            if (!fields.has(f) && !methods.has(f) && context.self) outerCaptureScope.set(f, `${context.self}${'.$outer'.repeat(d)}[${quote(context.privateMap?.get(f) ?? f)}]`);
          }
          for (const [m, d] of context.outerMethodDepths ?? []) {
            if (!fields.has(m) && !methods.has(m) && context.self) {
              const mk = context.privateMap?.get(m) ?? m;
              outerCaptureScope.set(m, `${context.self}${'.$outer'.repeat(d)}[${quote(mk)}].bind(${context.self}${'.$outer'.repeat(d)})`);
            }
          }
        }
        if (context.self && !nextOuterRef) {
          for (const f of context.fields ?? []) if (!fields.has(f) && !methods.has(f)) outerCaptureScope.set(f, `${context.self}[${quote(context.privateMap?.get(f) ?? f)}]`);
          for (const m of context.methods ?? []) if (!fields.has(m) && !methods.has(m)) {
            const mk = context.privateMap?.get(m) ?? m;
            outerCaptureScope.set(m, `${context.self}[${quote(mk)}].bind(${context.self})`);
          }
        }
        this.scopes.push(outerCaptureScope);
        const { classBase, ifaces, superNames } = this.splitBases(node.bases, context.ownerQual);
        const ifaceArrayExpr = `[${ifaces.map(s => this.expression(s.node.kind === 'call' ? s.node.callee : s.node, context)).join(',')}]`;
        const baseExpr = classBase ? (classBase.node.kind === 'call' ? classBase.node.callee : classBase.node) : undefined;
        const baseInner = baseExpr ? this.resolveInnerBase(baseExpr, context, context.ownerQual) : undefined;
        const baseClause = baseExpr ? ' extends ' + (baseInner ? baseInner.ctorExpr : this.expression(baseExpr, context)) : '';
        const superArgsParts: string[] = [];
        if (baseInner?.outerArg) superArgsParts.push(baseInner.outerArg);
        if (classBase?.node.kind === 'call') {
          const supCtorIdx = this.callCtorIndices.get(classBase.node);
          const rawArgs = this.arguments(classBase.node.args, classBase.node.callee, context, classBase.node);
          const supTarget = baseInner ? baseInner.ctorExpr : this.expression(baseExpr!, context);
          if (supCtorIdx !== undefined) superArgsParts.push(`${supTarget}.$tag${supCtorIdx}`);
          if (rawArgs) superArgsParts.push(rawArgs);
        }
        const superArgsExpr = superArgsParts.join(',');
        const asyncNew = context.async && !!classBase?.hasArgs && this.hasAwait(classBase.node);
        const objCtx: Context = {
          ...context,
          fields,
          methods,
          self: objSelf,
          ...(nextOuterRef ? { outerRefOverride: nextOuterRef, outerFieldDepths: objOuterFieldDepths, outerMethodDepths: objOuterMethodDepths } : { outerFieldDepths: undefined, outerMethodDepths: undefined, outerRefOverride: undefined }),
          superNames,
          async: false,
          unitReturn: false,
        };
        const initializers = this.emitInitStatements(node.members, objCtx, (m, n) => m.isPrivate ? `$priv_${m.start}_${n}` : n);
        const declarations = methodMembers.map(m => this.functionDeclaration(m, objCtx, true, m.isPrivate ? `$priv_${m.start}_${m.name}` : m.name)).join('\n') + this.emitAccessors(varMembers, objCtx, (m, n) => m.isPrivate ? `$priv_${m.start}_${n}` : n);
        this.scopes.pop();
        const ctorParam = classBase ? '...$sa' : '';
        const superStmt = classBase ? 'super(...$sa);' : '';
        return `(${asyncNew ? 'await ' : ''}(${asyncNew ? 'async ' : ''}()=>{const ${ctorId}=class${baseClause}{constructor(${ctorParam}){${superStmt}const ${objSelf}=this;${initializers}}${declarations}};$R.registerClass(${quote(clsName)},${ctorId},${quote([...storedFields])},false,${quote(astKey)},${quote(superNames)},${ifaceArrayExpr});return new ${ctorId}(${superArgsExpr});})())`;
      }
      case 'if': case 'when': case 'block': case 'try': {
        const async = context.async && this.hasAwait(node);
        return `(${async ? 'await ' : ''}(${async ? 'async ' : ''}()=>{${this.block(node, { ...context, inIife: true }, true)}})())`;
      }
      default: throw new Error(`Cannot use ${node.kind} as an expression`);
    }
  }
  private safeParameter = '$safe';
  private assign(target: Node, value: Node, op: string, context: Context, incDec?: 'prefix' | 'postfix', fullNode?: Node): string {
    const old = this.fresh(); const next = this.fresh(); let setup = ''; let safeGuard = ''; let read: string; let write: (v: string) => string;
    const extOnFull = fullNode ? this.resolvedExtensions.get(fullNode) : undefined;
    const assignOpName = fullNode ? this.assignOpNodes.get(fullNode) : undefined;
    const async = context.async && (this.hasAwait(target) || (!incDec && this.hasAwait(value)));
    const aw = async ? 'await ' : '';
    const bodyCtx = { ...context, inIife: true };
    if (assignOpName || (extOnFull && op !== '=' && !incDec && extOnFull.fn.name.endsWith('Assign'))) {
      let targetExpr: string;
      if (target.kind === 'index') {
        const object = this.fresh();
        const idxNodes = [target.index, ...(target.extraIndices ?? [])];
        const idxVars = idxNodes.map(() => this.fresh());
        setup = `const ${object}=${this.expression(target.object, context)},${idxVars.map((iv, i) => `${iv}=${this.expression(idxNodes[i], context)}`).join(',')};`;
        const idxExt = this.resolvedExtensions.get(target);
        const ovGet = this.resolvedOverloads.get(target);
        targetExpr = idxExt ? this.emitExtCall(idxExt, idxVars, context, object) : ovGet ? `$R.method(${object},${quote(ovGet)},[${idxVars.join(',')}])` : idxVars.length > 1 ? `$R.method(${object},"get",[${idxVars.join(',')}])` : `$R.index(${object},${idxVars[0]})`;
      } else {
        targetExpr = this.expression(target, context);
      }
      const invokeStmt = assignOpName
        ? `$R.method(${targetExpr},${quote(assignOpName)},[${this.expression(value, bodyCtx)}]);return $R.unit;`
        : `${this.emitExtCall(extOnFull!, [this.expression(value, bodyCtx)], bodyCtx, targetExpr)};return $R.unit;`;
      return `${aw}(${async ? 'async ' : ''}()=>{${setup}${invokeStmt}})()`;
    }
    if (target.kind === 'identifier') {
      if (this.companionImplicitMembers.has(target) && context.companionSelf) {
        const key = this.privDeclKey(target, target.name);
        read = `${context.companionSelf}[${quote(key)}]`; write = v => `${read}=${v}`;
      } else if (this.implicitMembers.has(target) && context.self) {
        const recv = `${context.self}${'.$outer'.repeat(this.implicitMemberDepths.get(target) ?? 0)}`;
        const key = this.privDeclKey(target, target.name);
        read = `$R.get(${recv},${quote(key)})`; write = v => `$R.set(${recv},${quote(key)},${v})`;
      } else if (context.outerFieldDepths?.has(target.name) && context.self) {
        const recv = `${context.self}${'.$outer'.repeat(context.outerFieldDepths.get(target.name)!)}`;
        const key = this.privDeclKey(target, target.name);
        read = `$R.get(${recv},${quote(key)})`; write = v => `$R.set(${recv},${quote(key)},${v})`;
      } else {
        read = this.expression(target, context); write = v => `${read}=${v}`;
      }
    } else if (target.kind === 'index') {
      const object = this.fresh();
      const idxNodes = [target.index, ...(target.extraIndices ?? [])];
      const idxVars = idxNodes.map(() => this.fresh());
      setup = `const ${object}=${this.expression(target.object, context)},${idxVars.map((iv, i) => `${iv}=${this.expression(idxNodes[i], context)}`).join(',')};`;
      const idxExt = this.resolvedExtensions.get(target);
      const ovGet = this.resolvedOverloads.get(target);
      read = idxExt ? this.emitExtCall(idxExt, idxVars, context, object) : ovGet ? `$R.method(${object},${quote(ovGet)},[${idxVars.join(',')}])` : idxVars.length > 1 ? `$R.method(${object},"get",[${idxVars.join(',')}])` : `$R.index(${object},${idxVars[0]})`;
      const setExt = this.indexSetExtensions.get(target) ?? (extOnFull && op === '=' ? extOnFull : undefined);
      const ovSet = this.indexSetOverloads.get(target);
      write = setExt
        ? v => this.emitExtCall(setExt, [...idxVars, v], bodyCtx, object)
        : ovSet
          ? v => `$R.method(${object},${quote(ovSet)},[${idxVars.join(',')},${v}])`
          : v => idxVars.length > 1 ? `$R.method(${object},"set",[${idxVars.join(',')},${v}])` : `$R.setIndex(${object},${idxVars[0]},${v})`;
    } else if (target.kind === 'member') {
      if (target.object.kind === 'identifier' && target.object.name === 'super') {
        const supList = target.superTarget ? [target.superTarget] : (context.superNames ?? []);
        read = `$R.superGet(${context.self},${quote(supList)},${quote(target.name)})`;
        write = v => `$R.superSet(${context.self},${quote(supList)},${quote(target.name)},${v})`;
      } else {
        const object = this.fresh(); setup = `const ${object}=${this.expression(target.object, context)};`;
        if (target.safe) safeGuard = `if(${object}==null)return ${incDec ? 'null' : '$R.unit'};`;
        const mKey = this.privateTargets.has(target)
          ? this.privDeclKey(target, target.name)
          : (target.object.kind === 'identifier' && target.object.name === 'this' ? (context.privateMap?.get(target.name) ?? target.name) : target.name);
        read = `$R.get(${object},${quote(mKey)})`; write = v => `$R.set(${object},${quote(mKey)},${v})`;
      }
    } else throw new Error('Invalid assignment target');
    const wrap = (body: string) => `(${async ? 'async ' : ''}()=>{${setup}${safeGuard}${body}})()`;
    if (op === '=') return `${aw}${wrap(`const ${next}=${this.expression(value, bodyCtx)};${write(next)};return $R.unit;`)}`;
    if (incDec) {
      const incExpr = extOnFull ? this.emitExtCall(extOnFull, [], bodyCtx, old) : `$R.unary(${quote(op)},${old},${quote(this.type(target))})`;
      return `${aw}${wrap(`const ${old}=${read};const ${next}=${incExpr};${write(next)};return ${incDec === 'postfix' ? old : next};`)}`;
    }
    const binExpr = extOnFull ? this.emitExtCall(extOnFull, [this.expression(value, bodyCtx)], bodyCtx, old) : `$R.binary(${quote(op[0])},${old},${this.expression(value, bodyCtx)},${quote(this.type(target))},${quote(this.type(value))})`;
    return `${aw}${wrap(`const ${old}=${read};const ${next}=${binExpr};${write(next)};return $R.unit;`)}`;
  }
}
