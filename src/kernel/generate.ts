/**
 * Physics is written once, as plain TypeScript functions, and printed here as GLSL ES 3.0 for the
 * graphics card. In Node and in a worker the same file simply runs, in 64 bits. A third form,
 * JavaScript that rounds to 32 bits after every operation, predicts what the card will answer.
 *
 * The language: functions over number, boolean, Int, Vec2 to Vec4 and named tuples of these; const,
 * let, if, for, while, return, break, continue; arithmetic, comparisons, ?:, Math; calls of other
 * kernels, imported ones too; tables. A number is a float everywhere, only Int is an integer.
 * Whatever is not in the language is refused, with its place in the file.
 */
import { readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { parseSync } from 'rolldown/utils';

export type Target = 'glsl' | 'js32';
/** float, int, bool, vec2, vec3, vec4, or the name of a tuple type. */
type Kind = string;
/** A node of the syntax tree; its shape depends on `type`. */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Node = { type: string; start: number; end: number; [key: string]: any };
interface Typed {
  code: string;
  kind: Kind;
}
interface Module {
  file: string;
  source: string;
}
interface Symbol extends Module {
  type: 'function' | 'const' | 'table' | 'tuple';
  node: Node;
  exported: boolean;
}

/** Functions of floats that mean the same in both languages. */
const MATH = new Set(
  (
    'sin cos tan asin acos atan sinh cosh tanh asinh acosh atanh exp log log2 sqrt abs floor ceil ' +
    'trunc sign min max pow'
  ).split(' '),
);
/** Words that GLSL keeps for itself or predeclares, as far as somebody might want them. */
const RESERVED = new Set(
  (
    'active asm attribute buffer cast centroid class coherent common discard distance dot double enum equal ' +
    'extern external filter fixed flat fract fwidth goto greaterThan half highp hvec2 in inline ' +
    'inout input int interface invariant inverse layout length lessThan lowp main mat2 mat3 mat4 ' +
    'mediump mix mod namespace noinline normalize not out output packed partition patch precision ' +
    'public radians reflect refract resource round sample sampler2D short sizeof smooth smoothstep ' +
    'static step struct superp template texture transpose uint uniform union unsigned using uvec2 ' +
    'varying vec2 vec3 vec4 volatile cross clamp all any bool float'
  )
    .split(' ')
    .concat(...MATH),
);
const SIZE: Record<Kind, number> = { vec2: 2, vec3: 3, vec4: 4 };
/** A name or a component: cheap to repeat. */
const SIMPLE = /^[\w.]+$/;

/**
 * The exported kernels of `files` as text, with all that they use, from other files too. `wanted`
 * chooses among them by name.
 */
export function generate(
  files: string | string[],
  target: Target = 'glsl',
  wanted: (name: string) => boolean = () => true,
): { code: string; files: string[] } {
  const js = target === 'js32';
  const symbols = new Map<string, Symbol>();
  const seen: string[] = [];

  const fail = (at: Node, why: string, module: Module): never => {
    const line = module.source.slice(0, at.start).split('\n').length;
    const text = module.source.slice(at.start, at.start + 60).split('\n')[0];
    throw new Error(`${module.file}:${line}: ${why}: ${text}`);
  };

  const load = (file: string): void => {
    if (seen.includes(file)) return;
    seen.push(file);
    const module = { file, source: readFileSync(file, 'utf8') };
    const { program, errors } = parseSync(file, module.source, {
      lang: 'ts',
      sourceType: 'module',
    });
    if (errors.length) throw new Error(`${file}: ${errors[0].message}`);
    const add = (name: string, type: Symbol['type'], node: Node, exported: boolean) => {
      if (symbols.has(name)) fail(node, `${name} is already the name of another kernel`, module);
      if (RESERVED.has(name) || /^gl_|__/.test(name))
        fail(node, `GLSL keeps the name ${name}`, module);
      symbols.set(name, { ...module, type, node, exported });
    };
    for (const s of program.body as unknown as Node[]) {
      if (s.type === 'ImportDeclaration') {
        const types = s.importKind === 'type' || /(^|\/)types$/.test(s.source.value);
        if (!types) load(resolve(dirname(file), s.source.value + '.ts'));
        continue;
      }
      const exported = s.type === 'ExportNamedDeclaration';
      const d: Node | null = exported ? s.declaration : s;
      if (!d) continue;
      if (d.type === 'FunctionDeclaration') add(d.id.name, 'function', d, exported);
      else if (d.type === 'TSTypeAliasDeclaration') add(d.id.name, 'tuple', d, exported);
      else if (d.type === 'VariableDeclaration' && d.kind === 'const')
        for (const v of d.declarations as Node[])
          add(v.id.name, v.init.callee?.name === 'table' ? 'table' : 'const', v, exported);
      else fail(d, 'only functions, constants, tables and types may stand at the top', module);
    }
  };
  const entries = [files].flat().map((f) => resolve(f));
  entries.forEach(load);

  const round = (code: string) => (js ? `Math.fround(${code})` : code);
  const kindOf = (t: Node | null, at: Node, module: Module): Kind => {
    let a: Node | null = t?.type === 'TSTypeAnnotation' ? t.typeAnnotation : t;
    if (a?.type === 'TSTypeOperator' && a.operator === 'readonly') a = a.typeAnnotation;
    if (a?.type === 'TSNumberKeyword') return 'float';
    if (a?.type === 'TSBooleanKeyword') return 'bool';
    const name: string = a?.type === 'TSTypeReference' ? a.typeName.name : '';
    if (name === 'Int') return 'int';
    if (/^Vec[234]$/.test(name)) return name.toLowerCase();
    if (symbols.get(name)?.type !== 'tuple')
      return fail(at, 'a type is missing, or not one of the language', module);
    need(name);
    return name;
  };
  /** The kinds of the parts of a named tuple. */
  const parts = (kind: Kind): Kind[] => {
    const s = symbols.get(kind);
    if (s?.type !== 'tuple') return [];
    let t: Node = s.node.typeAnnotation;
    if (t.type === 'TSTypeOperator') t = t.typeAnnotation;
    if (t.type !== 'TSTupleType') return fail(s.node, 'a type of the language is a tuple', s);
    return t.elementTypes.map((e: Node) => kindOf(e, e, s));
  };
  const signature = (s: Symbol) => ({
    params: s.node.params.map((p: Node) => kindOf(p.typeAnnotation, p, s)) as Kind[],
    result: kindOf(s.node.returnType, s.node, s),
  });

  /** What has been printed, in an order in which nothing is used before it is there. */
  const printed = new Map<string, string>();
  const constants = new Map<string, Kind>();
  const path: string[] = [];
  const need = (name: string): void => {
    if (printed.has(name)) return;
    const s = symbols.get(name)!;
    if (path.includes(name)) fail(s.node, 'kernels cannot be recursive', s);
    path.push(name);
    const text = print(name, s);
    path.pop();
    printed.set(name, text);
  };

  const print = (name: string, s: Symbol): string => {
    if (s.type === 'tuple') {
      const members = parts(name).map((k, i) => `${k} m${i};`);
      return js ? '' : `struct ${name} { ${members.join(' ')} };`;
    }
    if (s.type === 'table') {
      const length = s.node.init.arguments[0].value;
      return js ? `const ${name} = [];` : `uniform vec4 ${name}[${length}];`;
    }
    const body = printer(s);
    if (s.type === 'const') {
      const type = s.node.id.typeAnnotation;
      const kind = type ? kindOf(type, s.node, s) : body.expr(s.node.init).kind;
      constants.set(name, kind);
      return `const ${js ? '' : `${kind} `}${name} = ${body.as(s.node.init, kind)};`;
    }
    const { params, result } = signature(s);
    const names: string[] = s.node.params.map((p: Node) => p.name);
    names.forEach((p, i) => body.declare(p, params[i], s.node.params[i], true));
    const list = names.map((p, i) => (js ? p : `${params[i]} ${p}`)).join(', ');
    const block = body.block(s.node.body, '', result);
    return js ? `function ${name}(${list}) ${block}` : `${result} ${name}(${list}) ${block}`;
  };

  /** Prints the inside of one function or constant. */
  const printer = (s: Symbol) => {
    const refuse = (at: Node, why: string): never => fail(at, why, s);
    /** Names in reach with their kinds; parameters are fixed. */
    const scopes: Map<string, { kind: Kind; fixed: boolean }>[] = [new Map()];
    let temporaries = 0;

    const declare = (name: string, kind: Kind, at: Node, fixed: boolean): void => {
      if (RESERVED.has(name) || /^gl_|__/.test(name)) refuse(at, `GLSL keeps the name ${name}`);
      scopes[scopes.length - 1].set(name, { kind, fixed });
    };
    const local = (name: string) => scopes.findLast((x) => x.has(name))?.get(name);

    const literal = (n: Node, value: number, kind: Kind): string => {
      if (kind === 'int') {
        if (!Number.isInteger(value)) refuse(n, 'an Int is a whole number');
        return String(value);
      }
      if (js) return `Math.fround(${value})`;
      const text = String(value);
      return /[.e]/.test(text) ? text.replace(/^(\d+)e/, '$1.0e') : `${text}.0`;
    };
    /** The value of a number written out, with its sign, or undefined. */
    const written = (n: Node): number | undefined => {
      if (n.type === 'Literal' && typeof n.value === 'number') return n.value;
      if (n.type === 'UnaryExpression' && n.operator === '-') {
        const v = written(n.argument);
        return v === undefined ? v : -v;
      }
      return undefined;
    };
    /** The expression as a value of this kind, or a refusal; `e` is what it prints as, if known. */
    const as = (n: Node, kind: Kind, e?: Typed): string => {
      const value = written(n);
      if (value !== undefined && (kind === 'int' || kind === 'float'))
        return literal(n, value, kind);
      const found = e ?? expr(n, kind);
      if (found.kind === kind) return found.code;
      if (found.kind === 'int' && kind === 'float') return js ? found.code : `float(${found.code})`;
      return refuse(n, `${found.kind} where ${kind} is needed`);
    };
    /**
     * Two values in the kind in which they meet: numbers are Int only if both can be, and `bare` if
     * both are written out. Each side is printed once, or long sums would take exponentially long.
     */
    const pair = (a: Node, b: Node, want?: Kind, bare = 'float'): [string, string, Kind] => {
      const x = written(a) === undefined ? expr(a, want) : undefined;
      const y = written(b) === undefined ? expr(b, want) : undefined;
      const fraction = (n: Node) => (Number.isInteger(written(n) ?? 0) ? undefined : 'float');
      const kinds = [x?.kind ?? fraction(a), y?.kind ?? fraction(b)];
      const other = kinds.find((k) => k && k !== 'int' && k !== 'float');
      const met = kinds.includes('float') ? 'float' : kinds.includes('int') ? 'int' : bare;
      const kind = want ?? other ?? met;
      return [as(a, kind, x), as(b, kind, y), kind];
    };

    const call = (n: Node): Typed => {
      const args: Node[] = n.arguments;
      if (n.callee.type === 'MemberExpression' && n.callee.object.name === 'Math') {
        const name: string = n.callee.property.name;
        const a = args.map((x) => as(x, 'float'));
        const known = MATH.has(name) || name === 'atan2' || name === 'hypot';
        if (!known) refuse(n, 'not a function that GLSL has too');
        if (js) return { code: round(`Math.${name}(${a.join(', ')})`), kind: 'float' };
        if (name === 'atan2') return { code: `atan(${a.join(', ')})`, kind: 'float' };
        if (name === 'hypot')
          return { code: `length(vec${a.length}(${a.join(', ')}))`, kind: 'float' };
        // min and max of more than two are nested.
        const nested = a.length > 2 ? a.reduce((x, y) => `${name}(${x}, ${y})`) : null;
        return { code: nested ?? `${name}(${a.join(', ')})`, kind: 'float' };
      }
      const f = symbols.get(n.callee.name);
      if (f?.type !== 'function') return refuse(n, 'not a kernel');
      need(n.callee.name);
      const { params, result } = signature(f);
      if (params.length !== args.length) refuse(n, 'wrong number of arguments');
      const list = args.map((x, i) => as(x, params[i])).join(', ');
      return { code: `${n.callee.name}(${list})`, kind: result };
    };

    const binary = (n: Node, want?: Kind): Typed => {
      const op: string = n.operator;
      if (op === '**') {
        const x = as(n.left, 'float');
        const p = n.right.value;
        // pow() is undefined for a negative base in GLSL: whole powers are products.
        if (!(p === 2 || p === 3 || p === 4))
          return refuse(n, 'only the powers 2, 3, 4; otherwise Math.pow with a positive base');
        const product = (y: string) =>
          Array<string>(p)
            .fill(y)
            .reduce((a, b) => round(`(${a} * ${b})`));
        if (SIMPLE.test(x)) return { code: product(x), kind: 'float' };
        const name = `pow${p}_`;
        const text = js
          ? `const ${name} = (x) => ${product('x')};`
          : `float ${name}(float x) { return ${product('x')}; }`;
        if (!printed.has(name)) printed.set(name, text);
        return { code: `${name}(${x})`, kind: 'float' };
      }
      const [a, b, kind] = pair(n.left, n.right, undefined, want === 'int' ? 'int' : 'float');
      if (['===', '!==', '<', '>', '<=', '>='].includes(op)) {
        if (kind !== 'float' && kind !== 'int' && kind !== 'bool')
          return refuse(n, 'numbers are compared');
        const sign = js ? op : op.replace(/^([=!])==$/, '$1=');
        return { code: `(${a} ${sign} ${b})`, kind: 'bool' };
      }
      if (kind !== 'float' && kind !== 'int') return refuse(n, 'arithmetic is done with numbers');
      if (kind === 'int' && op === '/') return refuse(n, 'a quotient of two Int differs in GLSL');
      if (!'+-*/'.includes(op) && !(op === '%' && kind === 'int'))
        return refuse(n, 'operator not in the language');
      return { code: kind === 'float' ? round(`(${a} ${op} ${b})`) : `(${a} ${op} ${b})`, kind };
    };

    const member = (n: Node): Typed => {
      if (n.object.name === 'Math') {
        const value = (Math as unknown as Record<string, unknown>)[n.property.name];
        if (typeof value !== 'number') return refuse(n, 'not a constant of Math');
        return { code: literal(n, value, 'float'), kind: 'float' };
      }
      const row = !local(n.object.name) && symbols.get(n.object.name)?.type === 'table';
      if (row) {
        need(n.object.name);
        return { code: `${n.object.name}[${as(n.property, 'int')}]`, kind: 'vec4' };
      }
      const o = expr(n.object);
      const k = n.computed && n.property.type === 'Literal' ? Number(n.property.value) : -1;
      const kinds = parts(o.kind);
      if (!(k >= 0 && k < (SIZE[o.kind] ?? kinds.length)))
        return refuse(n, 'only a tuple can be indexed, by a number written out');
      if (js) return { code: `${o.code}[${k}]`, kind: kinds[k] ?? 'float' };
      return kinds.length
        ? { code: `${o.code}.m${k}`, kind: kinds[k] }
        : { code: `${o.code}.${'xyzw'[k]}`, kind: 'float' };
    };

    const expr = (n: Node, want?: Kind): Typed => {
      switch (n.type) {
        case 'ParenthesizedExpression':
        case 'TSAsExpression':
          return expr(n.expression, want);
        case 'Literal':
          if (typeof n.value === 'boolean') return { code: String(n.value), kind: 'bool' };
          if (typeof n.value !== 'number') return refuse(n, 'not a number');
          return { code: literal(n, n.value, 'float'), kind: 'float' };
        case 'Identifier': {
          const found = local(n.name);
          if (found) return { code: n.name, kind: found.kind };
          if (symbols.get(n.name)?.type !== 'const') return refuse(n, 'unknown name');
          need(n.name);
          return { code: n.name, kind: constants.get(n.name)! };
        }
        case 'UnaryExpression': {
          const e = expr(n.argument, want);
          const fits =
            n.operator === '!' ? e.kind === 'bool' : e.kind === 'float' || e.kind === 'int';
          if (!'!-'.includes(n.operator) || !fits) return refuse(n, 'operator not in the language');
          return { code: `(${n.operator}${e.code})`, kind: e.kind };
        }
        case 'LogicalExpression':
          if (n.operator === '??') return refuse(n, 'operator not in the language');
          return {
            code: `(${as(n.left, 'bool')} ${n.operator} ${as(n.right, 'bool')})`,
            kind: 'bool',
          };
        case 'BinaryExpression':
          return binary(n, want);
        case 'ConditionalExpression': {
          const test = as(n.test, 'bool');
          const [a, b, kind] = pair(n.consequent, n.alternate, want);
          if (parts(kind).length) return refuse(n, 'WebGL chooses between tuples only with if');
          return { code: `(${test} ? ${a} : ${b})`, kind };
        }
        case 'ArrayExpression': {
          const kinds = want ? parts(want) : [];
          const kind = kinds.length ? want! : `vec${n.elements.length}`;
          if (kinds.length ? kinds.length !== n.elements.length : !SIZE[kind])
            return refuse(n, 'a tuple of another length');
          const list = n.elements
            .map((e: Node, i: number) => as(e, kinds[i] ?? 'float'))
            .join(', ');
          return { code: js ? `[${list}]` : `${kind}(${list})`, kind };
        }
        case 'MemberExpression':
          return member(n);
        case 'CallExpression':
          return call(n);
        default:
          return refuse(n, `${n.type} is not in the language`);
      }
    };

    const declaration = (n: Node, counter = false): string =>
      (n.declarations as Node[])
        .map((d) => {
          if (!d.init) return refuse(d, 'a variable needs a value');
          const word = (kind: Kind) => (js ? n.kind : kind);
          const fixed = n.kind === 'const';
          if (d.id.type === 'ArrayPattern') {
            const v = expr(d.init);
            const simple = SIMPLE.test(v.code);
            const t = simple ? v.code : `t${temporaries++}_`;
            const kinds = parts(v.kind);
            if (d.id.elements.length > (SIZE[v.kind] ?? kinds.length))
              return refuse(d, 'more names than parts');
            const each = (d.id.elements as (Node | null)[]).map((e, k) => {
              if (!e) return '';
              const kind = kinds[k] ?? 'float';
              declare(e.name, kind, e, fixed);
              const part = js ? `${t}[${k}]` : kinds.length ? `${t}.m${k}` : `${t}.${'xyzw'[k]}`;
              return `${word(kind)} ${e.name} = ${part};`;
            });
            if (!simple) each.unshift(`${js ? 'const' : v.kind} ${t} = ${v.code};`);
            return each.filter(Boolean).join(' ');
          }
          const type = d.id.typeAnnotation
            ? kindOf(d.id.typeAnnotation, d, s)
            : counter
              ? 'int'
              : null;
          const e = type || written(d.init) !== undefined ? undefined : expr(d.init);
          const kind = type ?? e?.kind ?? 'float';
          const code = as(d.init, kind, e);
          declare(d.id.name, kind, d, fixed);
          return `${word(kind)} ${d.id.name} = ${code};`;
        })
        .join(' ');

    const assignment = (n: Node): string => {
      const target: Node = n.type === 'UpdateExpression' ? n.argument : n.left;
      const found = target?.type === 'Identifier' ? local(target.name) : undefined;
      if (!found || found.fixed) return refuse(n, 'only a variable can be assigned to');
      if (n.type === 'UpdateExpression') return `${target.name}${n.operator}`;
      const right = as(n.right, found.kind);
      if (n.operator === '=') return `${target.name} = ${right}`;
      if (
        !['+=', '-=', '*=', '/='].includes(n.operator) ||
        (n.operator === '/=' && found.kind === 'int')
      )
        return refuse(n, 'operator not in the language');
      if (js && found.kind === 'float')
        return `${target.name} = ${round(`${target.name} ${n.operator[0]} ${right}`)}`;
      return `${target.name} ${n.operator} ${right}`;
    };

    const block = (n: Node, pad: string, result: Kind): string => {
      scopes.push(new Map());
      const lines = (n.type === 'BlockStatement' ? n.body : [n]).map(
        (x: Node) => `${pad}  ${statement(x, `${pad}  `, result)}`,
      );
      scopes.pop();
      return `{\n${lines.join('\n')}\n${pad}}`;
    };

    const statement = (n: Node, pad: string, result: Kind): string => {
      switch (n.type) {
        case 'VariableDeclaration':
          return declaration(n);
        case 'ReturnStatement':
          return `return ${as(n.argument, result)};`;
        case 'BreakStatement':
          return 'break;';
        case 'ContinueStatement':
          return 'continue;';
        case 'ExpressionStatement':
          return `${assignment(n.expression)};`;
        case 'IfStatement': {
          const then = `if (${as(n.test, 'bool')}) ${block(n.consequent, pad, result)}`;
          if (!n.alternate) return then;
          const chain = n.alternate.type === 'IfStatement' ? statement : block;
          return `${then} else ${chain(n.alternate, pad, result)}`;
        }
        case 'WhileStatement':
          return `while (${as(n.test, 'bool')}) ${block(n.body, pad, result)}`;
        case 'ForStatement': {
          if (n.init?.type !== 'VariableDeclaration')
            return refuse(n, 'a loop declares its counter');
          scopes.push(new Map());
          const head = `${declaration(n.init, true)} ${as(n.test, 'bool')}; ${assignment(n.update)}`;
          const text = `for (${head}) ${block(n.body, pad, result)}`;
          scopes.pop();
          return text;
        }
        case 'BlockStatement':
          return block(n, pad, result);
        default:
          return refuse(n, `${n.type} is not in the language`);
      }
    };
    return { expr, as, block, declare };
  };

  const names: string[] = [];
  for (const [name, s] of symbols)
    if (s.exported && /function|table/.test(s.type) && entries.includes(s.file) && wanted(name)) {
      need(name);
      names.push(name);
    }
  const code = [...printed.values()].filter(Boolean).join('\n');
  return { code: js ? `${code}\nreturn { ${names.join(', ')} };` : `${code}\n`, files: seen };
}
