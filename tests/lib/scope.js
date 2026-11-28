// Analiza un módulo JavaScript sin dependencias nuevas (usa el parser que ya trae Vite):
// qué nombres usa sin declararlos ni importarlos, y si reasigna algo importado.
import { parseAst } from 'rollup/parseAst';

const isNode = (v) => v && typeof v.type === 'string';
const children = (node) => Object.entries(node).flatMap(([k, v]) => (k === 'type' ? [] : Array.isArray(v) ? v.filter(isNode) : isNode(v) ? [v] : []));

/** Nombres que declara un patrón (a, {b}, [c], ...d). */
function names(pattern, out = []) {
  if (!pattern) return out;
  if (pattern.type === 'Identifier') out.push(pattern.name);
  else if (pattern.type === 'ObjectPattern') pattern.properties.forEach((p) => names(p.type === 'RestElement' ? p.argument : p.value, out));
  else if (pattern.type === 'ArrayPattern') pattern.elements.forEach((e) => names(e, out));
  else if (pattern.type === 'AssignmentPattern') names(pattern.left, out);
  else if (pattern.type === 'RestElement') names(pattern.argument, out);
  return out;
}

const isFunction = (n) => /Function(Declaration|Expression)$/.test(n.type) || n.type === 'ArrowFunctionExpression';

/** `var` sube hasta la función que lo contiene. */
function hoisted(node, out) {
  if (isFunction(node)) return;
  if (node.type === 'VariableDeclaration' && node.kind === 'var') node.declarations.forEach((d) => names(d.id, out));
  children(node).forEach((c) => hoisted(c, out));
}

/** Declaraciones propias de una lista de sentencias. */
function lexical(statements, out = []) {
  for (let s of statements) {
    if (s.type === 'ExportNamedDeclaration' || s.type === 'ExportDefaultDeclaration') s = s.declaration || s;
    if (s.type === 'VariableDeclaration') s.declarations.forEach((d) => names(d.id, out));
    else if ((s.type === 'FunctionDeclaration' || s.type === 'ClassDeclaration') && s.id) out.push(s.id.name);
    else if (s.type === 'ImportDeclaration') s.specifiers.forEach((sp) => out.push(sp.local.name));
  }
  return out;
}

export function analyze(code) {
  const ast = parseAst(code);
  const imported = new Set(ast.body.filter((s) => s.type === 'ImportDeclaration').flatMap((s) => s.specifiers.map((sp) => sp.local.name)));
  const top = new Set(lexical(ast.body));
  const refs = []; // { name, local, write }

  const walk = (node, scopes) => {
    if (!isNode(node)) return;
    const declared = (name) => scopes.some((s) => s.has(name));
    const ref = (id, write = false) => refs.push({ name: id.name, bound: declared(id.name), module: !scopes.slice(1).some((s) => s.has(id.name)), write });
    const pattern = (p, write) => { // valores por defecto y claves calculadas dentro de un patrón
      if (!p) return;
      if (p.type === 'Identifier') { if (write) ref(p, true); }
      else if (p.type === 'ObjectPattern') p.properties.forEach((q) => { if (q.type === 'RestElement') pattern(q.argument, write); else { if (q.computed) walk(q.key, scopes); pattern(q.value, write); } });
      else if (p.type === 'ArrayPattern') p.elements.forEach((e) => pattern(e, write));
      else if (p.type === 'AssignmentPattern') { walk(p.right, scopes); pattern(p.left, write); }
      else if (p.type === 'RestElement') pattern(p.argument, write);
      else walk(p, scopes);
    };

    switch (node.type) {
      case 'Identifier': ref(node); return;
      case 'ImportDeclaration': return;
      case 'ExportAllDeclaration': return;
      case 'ExportNamedDeclaration':
        if (node.declaration) walk(node.declaration, scopes);
        else if (!node.source) node.specifiers.forEach((s) => ref(s.local));
        return;
      case 'MemberExpression': walk(node.object, scopes); if (node.computed) walk(node.property, scopes); return;
      case 'Property': case 'MethodDefinition': case 'PropertyDefinition':
        if (node.computed) walk(node.key, scopes);
        walk(node.value, scopes); return;
      case 'LabeledStatement': walk(node.body, scopes); return;
      case 'BreakStatement': case 'ContinueStatement': case 'MetaProperty': return;
      case 'VariableDeclaration': node.declarations.forEach((d) => { pattern(d.id, false); walk(d.init, scopes); }); return;
      case 'AssignmentExpression':
        if (node.left.type === 'MemberExpression') walk(node.left, scopes); else pattern(node.left, true);
        walk(node.right, scopes); return;
      case 'UpdateExpression': if (node.argument.type === 'Identifier') ref(node.argument, true); else walk(node.argument, scopes); return;
      case 'BlockStatement': case 'StaticBlock': { const inner = [...scopes, new Set(lexical(node.body))]; node.body.forEach((s) => walk(s, inner)); return; }
      case 'SwitchStatement': { walk(node.discriminant, scopes); const inner = [...scopes, new Set(lexical(node.cases.flatMap((c) => c.consequent)))]; node.cases.forEach((c) => { walk(c.test, inner); c.consequent.forEach((s) => walk(s, inner)); }); return; }
      case 'CatchClause': { const inner = [...scopes, new Set(names(node.param))]; pattern(node.param, false); walk(node.body, inner); return; }
      case 'ForStatement': case 'ForInStatement': case 'ForOfStatement': {
        const head = node.init || node.left;
        const inner = head?.type === 'VariableDeclaration' ? [...scopes, new Set(head.declarations.flatMap((d) => names(d.id)))] : scopes;
        if (node.left && node.left.type !== 'VariableDeclaration') { if (node.left.type === 'MemberExpression') walk(node.left, inner); else pattern(node.left, true); } else walk(head, inner);
        [node.test, node.update, node.right, node.body].forEach((c) => walk(c, inner)); return;
      }
      case 'ClassDeclaration': case 'ClassExpression': { const inner = node.id ? [...scopes, new Set(node.type === 'ClassExpression' ? [node.id.name] : [])] : scopes; walk(node.superClass, inner); walk(node.body, inner); return; }
      default:
        if (isFunction(node)) {
          const own = new Set([...node.params.flatMap((p) => names(p)), 'arguments']);
          if (node.type === 'FunctionExpression' && node.id) own.add(node.id.name);
          const vars = []; children(node.body).forEach((c) => hoisted(c, vars)); vars.forEach((v) => own.add(v));
          const inner = [...scopes, own];
          node.params.forEach((p) => { const saved = scopes; scopes = inner; pattern(p, false); scopes = saved; });
          walk(node.body, inner); return;
        }
        children(node).forEach((c) => walk(c, scopes));
    }
  };

  const vars = []; hoisted(ast, vars);
  const root = new Set([...top, ...vars]);
  ast.body.forEach((s) => walk(s, [root]));
  return {
    ast,
    imported,
    top,
    undefinedNames: [...new Set(refs.filter((r) => !r.bound && !(r.name in globalThis) && !BROWSER.has(r.name)).map((r) => r.name))],
    importWrites: [...new Set(refs.filter((r) => r.write && r.module && imported.has(r.name)).map((r) => r.name))],
    refs,
  };
}

// Globales del navegador que no existen en Node.
const BROWSER = new Set(('window document location history localStorage sessionStorage navigator matchMedia requestAnimationFrame cancelAnimationFrame getComputedStyle innerWidth innerHeight scrollY scrollX devicePixelRatio ' +
  'addEventListener removeEventListener dispatchEvent scrollTo scrollBy alert confirm prompt open close self parent screen visualViewport indexedDB caches isSecureContext ' +
  'Node Element HTMLElement HTMLInputElement HTMLSelectElement HTMLTextAreaElement HTMLCanvasElement HTMLImageElement HTMLVideoElement SVGElement DOMParser MutationObserver ResizeObserver IntersectionObserver ' +
  'Image Audio FileReader CustomEvent KeyboardEvent PointerEvent MouseEvent TouchEvent AudioContext webkitAudioContext Notification CSS XMLSerializer Path2D OffscreenCanvas createImageBitmap ' +
  'WheelEvent DeviceOrientationEvent DataTransfer speechSynthesis SpeechSynthesisUtterance ClipboardItem ImageData DOMRect FontFace').split(' '));
