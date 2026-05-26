/**
 * A deliberately tiny, safe expression evaluator for rule conditions.
 *
 * Supports ONLY: field references (dot paths), number/string/boolean/null
 * literals, the comparison operators == != > >= < <=, the boolean operators
 * && || !, and parentheses. There is no arithmetic, no function calls, no
 * member/index access, no `eval` and no `Function` — so even untrusted rule
 * text cannot execute code. Anything outside the grammar is a parse error.
 */

type Token =
  | { t: 'num'; v: number }
  | { t: 'str'; v: string }
  | { t: 'bool'; v: boolean }
  | { t: 'null' }
  | { t: 'ident'; v: string }
  | { t: 'op'; v: string }
  | { t: 'lparen' }
  | { t: 'rparen' };

const OPERATORS = ['&&', '||', '==', '!=', '>=', '<=', '>', '<', '!'];

export class ExpressionError extends Error {}

function tokenize(src: string): Token[] {
  const tokens: Token[] = [];
  let i = 0;
  while (i < src.length) {
    const c = src[i] as string;
    if (/\s/.test(c)) {
      i += 1;
      continue;
    }
    if (c === '(') {
      tokens.push({ t: 'lparen' });
      i += 1;
      continue;
    }
    if (c === ')') {
      tokens.push({ t: 'rparen' });
      i += 1;
      continue;
    }
    if (c === '"' || c === "'") {
      let j = i + 1;
      let str = '';
      while (j < src.length && src[j] !== c) {
        str += src[j];
        j += 1;
      }
      if (j >= src.length) throw new ExpressionError(`Unterminated string in: ${src}`);
      tokens.push({ t: 'str', v: str });
      i = j + 1;
      continue;
    }
    if (/[0-9]/.test(c)) {
      const m = /^[0-9]+(\.[0-9]+)?/.exec(src.slice(i));
      const lexeme = (m as RegExpExecArray)[0];
      tokens.push({ t: 'num', v: Number(lexeme) });
      i += lexeme.length;
      continue;
    }
    const op = OPERATORS.find((o) => src.startsWith(o, i));
    if (op) {
      tokens.push({ t: 'op', v: op });
      i += op.length;
      continue;
    }
    if (/[A-Za-z_]/.test(c)) {
      const m = /^[A-Za-z_][A-Za-z0-9_.]*/.exec(src.slice(i));
      const lexeme = (m as RegExpExecArray)[0];
      if (lexeme === 'true' || lexeme === 'false') tokens.push({ t: 'bool', v: lexeme === 'true' });
      else if (lexeme === 'null') tokens.push({ t: 'null' });
      else tokens.push({ t: 'ident', v: lexeme });
      i += lexeme.length;
      continue;
    }
    throw new ExpressionError(`Unexpected character '${c}' in: ${src}`);
  }
  return tokens;
}

type Node =
  | { type: 'lit'; value: unknown }
  | { type: 'ident'; path: string }
  | { type: 'cmp'; op: string; left: Node; right: Node }
  | { type: 'and'; left: Node; right: Node }
  | { type: 'or'; left: Node; right: Node }
  | { type: 'not'; expr: Node };

/** Recursive-descent parser with fixed precedence: || , && , comparison, ! , primary. */
class Parser {
  private pos = 0;
  constructor(private readonly tokens: Token[]) {}

  parse(): Node {
    const node = this.parseOr();
    if (this.pos < this.tokens.length) throw new ExpressionError('Unexpected trailing tokens');
    return node;
  }

  private peek(): Token | undefined {
    return this.tokens[this.pos];
  }

  private isOp(v: string): boolean {
    const tok = this.peek();
    return !!tok && tok.t === 'op' && tok.v === v;
  }

  private parseOr(): Node {
    let left = this.parseAnd();
    while (this.isOp('||')) {
      this.pos += 1;
      left = { type: 'or', left, right: this.parseAnd() };
    }
    return left;
  }

  private parseAnd(): Node {
    let left = this.parseNot();
    while (this.isOp('&&')) {
      this.pos += 1;
      left = { type: 'and', left, right: this.parseNot() };
    }
    return left;
  }

  private parseNot(): Node {
    if (this.isOp('!')) {
      this.pos += 1;
      return { type: 'not', expr: this.parseNot() };
    }
    return this.parseComparison();
  }

  private parseComparison(): Node {
    const left = this.parsePrimary();
    const tok = this.peek();
    if (tok && tok.t === 'op' && ['==', '!=', '>', '>=', '<', '<='].includes(tok.v)) {
      this.pos += 1;
      return { type: 'cmp', op: tok.v, left, right: this.parsePrimary() };
    }
    return left;
  }

  private parsePrimary(): Node {
    const tok = this.peek();
    if (!tok) throw new ExpressionError('Unexpected end of expression');
    if (tok.t === 'lparen') {
      this.pos += 1;
      const node = this.parseOr();
      const close = this.peek();
      if (!close || close.t !== 'rparen') throw new ExpressionError('Expected )');
      this.pos += 1;
      return node;
    }
    if (tok.t === 'num' || tok.t === 'str' || tok.t === 'bool') {
      this.pos += 1;
      return { type: 'lit', value: tok.v };
    }
    if (tok.t === 'null') {
      this.pos += 1;
      return { type: 'lit', value: null };
    }
    if (tok.t === 'ident') {
      this.pos += 1;
      return { type: 'ident', path: tok.v };
    }
    throw new ExpressionError(`Unexpected token: ${JSON.stringify(tok)}`);
  }
}

const cache = new Map<string, Node>();

/** Resolve a dot-path against the input. */
export function getField(input: unknown, path: string): unknown {
  let current: unknown = input;
  for (const key of path.split('.')) {
    if (current === null || typeof current !== 'object') return undefined;
    current = (current as Record<string, unknown>)[key];
  }
  return current;
}

function compare(op: string, l: unknown, r: unknown): boolean {
  switch (op) {
    case '==':
      return l === r;
    case '!=':
      return l !== r;
    default: {
      const ln = Number(l);
      const rn = Number(r);
      if (!Number.isFinite(ln) || !Number.isFinite(rn)) return false;
      if (op === '>') return ln > rn;
      if (op === '>=') return ln >= rn;
      if (op === '<') return ln < rn;
      if (op === '<=') return ln <= rn;
      return false;
    }
  }
}

function evalNode(node: Node, input: unknown): unknown {
  switch (node.type) {
    case 'lit':
      return node.value;
    case 'ident':
      return getField(input, node.path);
    case 'cmp':
      return compare(node.op, evalNode(node.left, input), evalNode(node.right, input));
    case 'and':
      return Boolean(evalNode(node.left, input)) && Boolean(evalNode(node.right, input));
    case 'or':
      return Boolean(evalNode(node.left, input)) || Boolean(evalNode(node.right, input));
    case 'not':
      return !evalNode(node.expr, input);
  }
}

/** Parse (and cache) an expression, throwing `ExpressionError` on bad syntax. */
export function parseExpression(src: string): Node {
  const cached = cache.get(src);
  if (cached) return cached;
  const node = new Parser(tokenize(src)).parse();
  cache.set(src, node);
  return node;
}

/** Evaluate an expression string against an input, returning a boolean. */
export function evaluateExpression(src: string, input: unknown): boolean {
  return Boolean(evalNode(parseExpression(src), input));
}
