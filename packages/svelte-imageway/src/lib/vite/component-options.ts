import { ImagewayError, invariant } from '../core/errors.js';
import type { ImageConfig } from '../core/types.js';
export const qualityPrefix = 'virtual:imageway-quality:';
interface Node {
  type?: string;
  start?: number;
  end?: number;
  name?: string;
  [key: string]: unknown;
}
const node = (value: unknown): Node => (value && typeof value === 'object' ? (value as Node) : {});
const list = (value: unknown): Node[] => (Array.isArray(value) ? value.map(node) : []);
function walk(value: unknown, visit: (value: Node) => boolean | void) {
  if (!value || typeof value !== 'object') return;
  if (Array.isArray(value)) {
    for (const item of value) walk(item, visit);
    return;
  }
  const item = node(value);
  if (visit(item) === false) return;
  for (const [key, child] of Object.entries(item))
    if (!['loc', 'metadata', 'comments'].includes(key)) walk(child, visit);
}
function expression(attribute: Node) {
  const value = Array.isArray(attribute.value) ? node(attribute.value[0]) : node(attribute.value);
  let result = value.type === 'ExpressionTag' ? node(value.expression) : value;
  while (
    [
      'TSAsExpression',
      'TSNonNullExpression',
      'TSSatisfiesExpression',
      'ParenthesizedExpression',
    ].includes(String(result.type))
  )
    result = node(result.expression);
  return result;
}
function bindings(value: unknown, names: Set<string>) {
  const item = node(value);
  if (item.type === 'Identifier' && item.name) names.add(item.name);
  else if (item.type === 'ObjectPattern')
    for (const property of list(item.properties))
      bindings(property.type === 'RestElement' ? property.argument : property.value, names);
  else if (item.type === 'ArrayPattern')
    for (const element of list(item.elements)) bindings(element, names);
  else if (item.type === 'AssignmentPattern') bindings(item.left, names);
  else if (item.type === 'RestElement') bindings(item.argument, names);
}
function literal(attribute: Node): unknown {
  if (attribute.value === true) return true;
  const value = expression(attribute);
  return value.type === 'Literal' ? value.value : value.type === 'Text' ? value.data : undefined;
}
export interface QualityModule {
  file: string;
  query: string;
  qualities: number[];
  fallback: number;
  original?: boolean;
}
/** Only inspect components opting into these props; ordinary builds load no extra parser. */
export async function componentOptions(
  code: string,
  id: string,
  config: ImageConfig,
  resolve: (source: string) => Promise<string | undefined>,
) {
  const { parse } = await import('svelte/compiler');
  const ast = node(parse(code, { modern: true }));
  const components = new Set<string>();
  const images = new Map<string, { source: string; declaration: Node }>();
  for (const script of [node(ast.module), node(ast.instance)])
    for (const declaration of list(node(script.content).body)) {
      if (declaration.type !== 'ImportDeclaration') continue;
      const source = node(declaration.source).value;
      if (typeof source !== 'string') continue;
      for (const specifier of list(declaration.specifiers)) {
        const local = node(specifier.local).name;
        if (!local) continue;
        if (source === 'svelte-imageway') {
          if (specifier.type === 'ImportNamespaceSpecifier') {
            components.add(local + '.Image');
            components.add(local + '.Picture');
          } else if (['Image', 'Picture'].includes(String(node(specifier.imported).name)))
            components.add(local);
        } else if (
          specifier.type === 'ImportDefaultSpecifier' &&
          list(declaration.specifiers).length === 1 &&
          /\.(?:png|jpe?g|webp|avif|gif|tiff?)(?:\?.*)?$/i.test(source)
        )
          images.set(local, { source, declaration });
      }
    }
  if (!components.size || !images.size) return;
  const references = new Map<string, number>();
  walk(ast, (item) => {
    if (item.type === 'ImportDeclaration') return false;
    if (item.type === 'Identifier' && item.name && images.has(item.name))
      references.set(item.name, (references.get(item.name) ?? 0) + 1);
  });
  const edits: Array<{ start: number; end: number; text: string }> = [];
  const imports: string[] = [];
  const replaced = new Map<string, number>();
  const pending: Array<{ item: Node; source: Node; quality?: Node; unoptimized?: Node }> = [];
  // Avoid changing a shadowed template binding; its value is not the imported image.
  function scan(value: unknown, shadowed: Set<string>) {
    if (!value || typeof value !== 'object') return;
    if (Array.isArray(value)) {
      for (const child of value) scan(child, shadowed);
      return;
    }
    const item = node(value);
    const next = new Set(shadowed);
    for (const attr of list(item.attributes))
      if (attr.type === 'LetDirective')
        bindings(attr.expression ?? { type: 'Identifier', name: attr.name }, next);
    if (item.type === 'Fragment')
      for (const child of list(item.nodes))
        if (child.type === 'ConstTag')
          for (const declaration of list(node(child.declaration).declarations))
            bindings(declaration.id, next);
    if (item.type === 'EachBlock') {
      bindings(item.context, next);
      if (typeof item.index === 'string') next.add(item.index);
    }
    if (item.type === 'SnippetBlock')
      for (const parameter of list(item.parameters)) bindings(parameter, next);
    if (item.type === 'AwaitBlock') {
      bindings(item.value, next);
      bindings(item.error, next);
    }
    if (
      item.type === 'Component' &&
      components.has(String(item.name)) &&
      !shadowed.has(String(item.name).split('.')[0]!)
    ) {
      const attrs = list(item.attributes);
      const source = attrs.find((a) => a.type === 'Attribute' && a.name === 'src');
      const quality = attrs.find((a) => a.type === 'Attribute' && a.name === 'quality');
      const unoptimized = attrs.find((a) => a.type === 'Attribute' && a.name === 'unoptimized');
      const name = source && expression(source).name;
      if (source && name && images.has(name) && !shadowed.has(name) && (quality || unoptimized))
        pending.push({ item, source, quality, unoptimized });
    }
    for (const [key, child] of Object.entries(item))
      if (!['loc', 'metadata', 'comments'].includes(key)) scan(child, next);
  }
  scan(ast.fragment, new Set());
  for (const entry of pending) {
    const sourceExpression = expression(entry.source);
    const name = sourceExpression.name!;
    const image = images.get(name)!;
    const resolved = await resolve(image.source);
    if (!resolved) continue;
    const split = resolved.indexOf('?');
    const file = split < 0 ? resolved : resolved.slice(0, split);
    const query = split < 0 ? '' : resolved.slice(split + 1);
    if (new URLSearchParams(query).has('url')) continue;
    const attributes = list(entry.item.attributes);
    const overridden = (attribute: Node | undefined) =>
      attribute &&
      attributes.some((value) => value.type === 'SpreadAttribute' && value.start! > attribute.end!);
    const unoptimized =
      !overridden(entry.unoptimized) && entry.unoptimized && literal(entry.unoptimized);
    const quality = !overridden(entry.quality) && entry.quality && literal(entry.quality);
    const parameters = new URLSearchParams(query);
    const needsOriginal =
      !!entry.unoptimized &&
      (literal(entry.unoptimized) !== false || !!overridden(entry.unoptimized));
    if (parameters.has('qualities') && unoptimized !== true && !needsOriginal) continue;
    if (!entry.quality && unoptimized !== true && (!needsOriginal || !parameters.has('img')))
      continue;
    let index = imports.length;
    while (
      code.includes(`__imageway_prop_${index}`) ||
      imports.some((value) => value.startsWith(`import __imageway_prop_${index} `))
    )
      index++;
    const alias = `__imageway_prop_${index}`;
    let target: string;
    if (unoptimized === true) target = file + '?url';
    else {
      if (typeof quality === 'number')
        invariant(
          Number.isInteger(quality) && quality >= 1 && quality <= 100,
          'QUALITY',
          'quality must be an integer from 1 to 100.',
        );
      const declared = parameters.get('qualities');
      const fallback = Number(parameters.get('q') ?? config.quality);
      const qualities = declared
        ? declared.split(';').map(Number)
        : !entry.quality
          ? [fallback]
          : typeof quality === 'number'
            ? [quality]
            : [...config.qualities];
      parameters.delete('qualities');
      const descriptor: QualityModule = {
        file,
        query: parameters.toString(),
        original: needsOriginal,
        qualities: [...new Set(qualities)].sort((a, b) => a - b),
        fallback: declared ? fallback : typeof quality === 'number' ? quality : config.quality,
      };
      target = qualityPrefix + Buffer.from(JSON.stringify(descriptor)).toString('base64url');
    }
    imports.push(`import ${alias} from ${JSON.stringify(target)};`);
    if (code.slice(entry.source.start!, entry.source.end!).trimStart().startsWith('{'))
      edits.push({ start: entry.source.start!, end: entry.source.end!, text: `src={${alias}}` });
    else edits.push({ start: sourceExpression.start!, end: sourceExpression.end!, text: alias });
    replaced.set(name, (replaced.get(name) ?? 0) + 1);
  }
  if (!edits.length) return;
  for (const [name, count] of replaced)
    if (references.get(name) === count) {
      const declaration = images.get(name)!.declaration;
      edits.push({ start: declaration.start!, end: declaration.end!, text: '' });
    }
  const script = node(ast.instance);
  const insertion = node(script.content).start;
  if (typeof insertion === 'number')
    edits.push({ start: insertion, end: insertion, text: imports.join('\n') + '\n' });
  else edits.push({ start: 0, end: 0, text: '<script>\n' + imports.join('\n') + '\n</script>\n' });
  for (const edit of edits.sort((a, b) => b.start - a.start))
    code = code.slice(0, edit.start) + edit.text + code.slice(edit.end);
  return { code, map: { mappings: '' } };
}
export function decodeQualityModule(id: string): QualityModule {
  try {
    const value = JSON.parse(
      Buffer.from(id.slice(('\0' + qualityPrefix).length), 'base64url').toString(),
    );
    invariant(
      typeof value.file === 'string' &&
        typeof value.query === 'string' &&
        Array.isArray(value.qualities) &&
        value.qualities.length > 0 &&
        value.qualities.length <= 8 &&
        value.qualities.every(
          (q: unknown) => typeof q === 'number' && Number.isInteger(q) && q >= 1 && q <= 100,
        ),
      'QUALITY',
      'Invalid quality module.',
    );
    invariant(
      Number.isInteger(value.fallback) && value.fallback >= 1 && value.fallback <= 100,
      'QUALITY',
      'Invalid fallback quality.',
    );
    invariant(
      value.original === undefined || typeof value.original === 'boolean',
      'QUALITY',
      'Invalid original source option.',
    );
    return value;
  } catch {
    throw new ImagewayError('QUALITY', 'Invalid quality module.');
  }
}
