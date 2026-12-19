export interface Span { start: number; end: number }
export interface Token extends Span { text: string; kind: 'id' | 'number' | 'string' | 'char' | 'symbol' | 'newline' | 'eof' }
export interface Parameter extends Span {
  name: string;
  type: string;
  property?: 'val' | 'var';
  defaultValue?: Node;
  vararg?: boolean;
  noinline?: boolean;
  crossinline?: boolean;
  destructured?: { name: string; type?: string }[];
}
export interface Argument { name?: string; value: Node; spread?: boolean }
export interface SuperType extends Span { type: string; node: Node; hasArgs: boolean }
export interface AccessorDecl { body: Node; expressionBody: boolean; param?: string }
export interface Branch { conditions: Node[]; body: Node }
export interface InheritedBridge {
  name: string;
  owner: string;
  params: string[];
  defaults: (Node | undefined)[];
}
export interface ResolvedExtensionCall {
  fn: Extract<Node, { kind: 'function' }>;
  isMemberExt?: boolean;
  implicitRecvDepth?: number;
  isInvoke?: boolean;
}
export interface ForIteratorOps {
  iterator?: ResolvedExtensionCall;
  hasNext?: ResolvedExtensionCall;
  next?: ResolvedExtensionCall;
}
export interface VarargCallInfo {
  paramIndex: number;
  arrayType: string;
  totalParams: number;
}
export type EnumEntry = { name: string; args: Argument[] };
export type Node = Span & (
  | { kind: 'block'; statements: Node[] }
  | { kind: 'function'; name: string; typeParams?: string[]; typeParamBounds?: Record<string, string>; params: Parameter[]; returnType?: string; body: Node; expressionBody: boolean; suspend: boolean; tailrec?: boolean; receiver?: string; isAbstract?: boolean; isOverride?: boolean; isOpen?: boolean; isPrivate?: boolean; isOperator?: boolean; isInline?: boolean }
  | { kind: 'variable'; names: string[]; destructured?: boolean; declaredType?: string; mutable: boolean; isConst?: boolean; isAbstract?: boolean; isOverride?: boolean; isOpen?: boolean; isPrivate?: boolean; getter?: AccessorDecl; setter?: AccessorDecl; init?: Node }
  | { kind: 'class'; name: string; params: Parameter[]; members: Node[]; data: boolean; sealed: boolean; enumEntries: EnumEntry[]; bases: SuperType[]; object: boolean; isInterface?: boolean; isInner?: boolean; isCompanion?: boolean; isOpen?: boolean; isAbstract?: boolean }
  | { kind: 'init'; body: Node }
  | { kind: 'constructor'; params: Parameter[]; delegateKind?: 'this' | 'super'; delegateArgs: Argument[]; body?: Node }
  | { kind: 'objectExpr'; bases: SuperType[]; members: Node[] }
  | { kind: 'identifier'; name: string }
  | { kind: 'literal'; value: string; literalType: string }
  | { kind: 'template'; parts: (string | Node)[] }
  | { kind: 'call'; callee: Node; args: Argument[]; typeArgs: string[] }
  | { kind: 'member'; object: Node; name: string; safe: boolean; superTarget?: string }
  | { kind: 'index'; object: Node; index: Node; extraIndices?: Node[] }
  | { kind: 'binary'; op: string; left: Node; right: Node }
  | { kind: 'unary'; op: string; operand: Node; postfix: boolean }
  | { kind: 'lambda'; params: Parameter[]; body: Node }
  | { kind: 'if'; condition: Node; then: Node; otherwise?: Node }
  | { kind: 'when'; subject?: Node; branches: Branch[] }
  | { kind: 'for'; names: string[]; destructured?: boolean; iterable: Node; body: Node }
  | { kind: 'while'; condition: Node; body: Node; doWhile: boolean }
  | { kind: 'return'; value?: Node; label?: string }
  | { kind: 'break' | 'continue' }
  | { kind: 'throw'; value: Node }
  | { kind: 'try'; body: Node; catches: { param: Parameter; body: Node }[]; finallyBody?: Node }
);
export type DiagnosticKind = 'syntax' | 'type' | 'unsupported' | 'runtime';
export interface CompilerDiagnostic {
  line: number;
  col: number;
  endLine: number;
  endCol: number;
  message: string;
  severity: 'error' | 'warning' | 'info';
  kind?: DiagnosticKind;
  feature?: string;
}
export interface Program { source: string; body: Node[]; diagnostics: CompilerDiagnostic[] }
export function diagnostic(
  source: string,
  span: Span,
  message: string,
  extras: { severity?: 'error' | 'warning' | 'info'; kind?: DiagnosticKind; feature?: string } = {},
): CompilerDiagnostic {
  const position = (offset: number) => {
    const before = source.slice(0, Math.max(0, offset));
    return { line: before.split('\n').length, col: offset - before.lastIndexOf('\n') };
  };
  const start = position(span.start);
  const end = position(Math.max(span.start + 1, span.end));
  return {
    ...start,
    endLine: end.line,
    endCol: end.col,
    message,
    severity: extras.severity ?? 'error',
    ...(extras.kind ? { kind: extras.kind } : {}),
    ...(extras.feature ? { feature: extras.feature } : {}),
  };
}
