// The house rules for the rebuild's code that no ready-made lint rule covers (docs/new-code.md). Oxlint loads this
// file (.oxlintrc.json). Each message says how to fix the mistake. tests/new-code-rules.test.js plants one of each.
import path from 'node:path';

const ROOT = path.resolve(import.meta.dirname, '../..');
const slashes = p => p.split(path.sep).join('/');

/** Where a file sits, as [folder, feature, part]: features/gradebook/web/Grid.tsx is ['features', 'gradebook', 'web']. */
function placeOf(file, root) {
  const [top, feature, part] = slashes(path.relative(root, file)).split('/');
  return { top, feature, part };
}

/** Which folders each folder may import from, besides itself. */
const MAY_IMPORT = {
  'data-api': ['shared'],
  ui: [],
  features: ['data-api', 'ui'],
  app: ['data-api', 'ui', 'features'],
};

function layerProblem(from, to) {
  if (from.top === 'features' && to.top === 'features') {
    if (from.feature !== to.feature)
      return 'A feature never imports another feature. Move what both need to ui/ or data-api/.';
    if (from.part === 'model' && to.part !== 'model')
      return 'A model/ holds page rules only. It may not import a screen.';
    return null;
  }
  if (from.top === 'features' && from.part === 'model' && to.top === 'ui')
    return 'A model/ holds page rules only. It may not import a screen.';
  if (from.top === to.top || (MAY_IMPORT[from.top] || []).includes(to.top)) return null;
  if (to.top === 'shared') return 'Only data-api/ may import shared/. Read and save through data-api/.';
  return `${from.top}/ may not import ${to.top}/ (docs/new-code.md, "Where Code Goes").`;
}

/* The lint root is the folder that holds the new code: the repo, or a test's copy of its shape. */
const rootOf = context => context.cwd || ROOT;

const layers = {
  create(context) {
    const file = context.filename;
    const root = rootOf(context);
    const check = (node, source) => {
      if (!source || typeof source.value !== 'string') return;
      const spec = source.value;
      if (/^(react-dom|react)(\/|$)/.test(spec) && placeOf(file, root).part === 'model')
        return context.report({ node, message: 'A model/ holds page rules only. It may not import React.' });
      if (!spec.startsWith('.')) return;
      const message = layerProblem(placeOf(file, root), placeOf(path.resolve(path.dirname(file), spec), root));
      if (message) context.report({ node, message });
    };
    return {
      ImportDeclaration: n => check(n, n.source),
      ExportNamedDeclaration: n => check(n, n.source),
      ExportAllDeclaration: n => check(n, n.source),
      ImportExpression: n => check(n, n.source),
      TSImportType: n => check(n, n.source || (n.argument && n.argument.literal) || n.argument),
    };
  },
};

const isShared = spec => /^\.\.\/shared\//.test(spec);
const starts = spec => spec === './layer.ts';
/** `import type`, and `import { type A }` with nothing else in it, load nothing. */
const isTypes = n =>
  n.importKind === 'type' ||
  n.exportKind === 'type' ||
  (n.specifiers?.length > 0 && n.specifiers.every(s => (s.importKind ?? s.exportKind) === 'type'));

/** shared/'s files need an order, which only data-api/layer.ts knows: one loaded ahead of it can start with half of what
    it uses missing. */
const startLayer = {
  create(context) {
    const { top } = placeOf(context.filename, rootOf(context));
    if (top !== 'data-api' || /(^|[\\/])layer\.ts$/.test(context.filename)) return {};
    return {
      Program({ body }) {
        const loads = body.filter(n => n.source && !isTypes(n));
        const first = loads.findIndex(n => isShared(n.source.value));
        const layer = loads.findIndex(n => starts(n.source.value));
        if (first >= 0 && (layer < 0 || layer > first))
          context.report({
            node: loads[first],
            message: "Put import './layer.ts'; above this: it starts shared/ in the order its files need.",
          });
      },
    };
  },
};

const GLOBAL_NAMES = new Set(['window', 'globalThis', 'self']);
const isGlobal = n => n && n.type === 'Identifier' && GLOBAL_NAMES.has(n.name);
/** The bare object at the start of window.a.b, through casts: (window as X).a is still window. */
function unwrap(n) {
  while (n && /^(TSAsExpression|TSNonNullExpression|TSSatisfiesExpression|ParenthesizedExpression)$/.test(n.type))
    n = n.expression;
  return n;
}
const NO_GLOBAL = 'Nothing new goes on window. Export it, and import it where it is used.';

const noGlobal = {
  create(context) {
    const target = n => {
      const t = unwrap(n);
      if (t && t.type === 'MemberExpression' && isGlobal(unwrap(t.object)))
        context.report({ node: n, message: NO_GLOBAL });
    };
    return {
      AssignmentExpression: n => target(n.left),
      CallExpression(n) {
        const c = n.callee;
        if (c.type !== 'MemberExpression' || c.object.name !== 'Object') return;
        if (/^(assign|defineProperty|defineProperties)$/.test(c.property.name) && isGlobal(unwrap(n.arguments[0])))
          context.report({ node: n, message: NO_GLOBAL });
      },
      TSModuleDeclaration(n) {
        if (n.kind === 'global' || n.global || (n.id && n.id.name === 'global'))
          context.report({ node: n, message: NO_GLOBAL });
      },
      TSGlobalDeclaration: n => context.report({ node: n, message: NO_GLOBAL }),
    };
  },
};

const RAW_HTML = 'No raw HTML. Draw it with React, which escapes text. The one reviewed place is ui/RawHtml.tsx.';
const RAW_FILE = 'ui/RawHtml.tsx';

const noRawHtml = {
  create(context) {
    if (slashes(path.relative(rootOf(context), context.filename)) === RAW_FILE) return {};
    return {
      AssignmentExpression(n) {
        const p = n.left.type === 'MemberExpression' && n.left.property;
        if (p && /^(innerHTML|outerHTML|srcdoc)$/.test(p.name || p.value))
          context.report({ node: n, message: RAW_HTML });
      },
      CallExpression(n) {
        const p = n.callee.type === 'MemberExpression' && n.callee.property;
        if (p && /^(insertAdjacentHTML|createContextualFragment|setHTMLUnsafe|parseFromString)$/.test(p.name))
          context.report({ node: n, message: RAW_HTML });
      },
      JSXAttribute(n) {
        if (n.name.name === 'srcDoc') context.report({ node: n, message: RAW_HTML });
      },
    };
  },
};

const COLOUR = /^(#([\da-f]{3,4}|[\da-f]{6}|[\da-f]{8})|(rgb|hsl|hwb|lab|lch|oklab|oklch|color)a?\(.*\))$/i;

const tokenColours = {
  create: context => ({
    Literal(n) {
      if (typeof n.value === 'string' && COLOUR.test(n.value.trim()))
        context.report({ node: n, message: `Use a colour token, var(--…) from shared/tokens.css, not ${n.value}.` });
    },
  }),
};

const sharedFormat = {
  create: context => ({
    MemberExpression(n) {
      if (n.property.name === 'toFixed' || n.property.value === 'toFixed')
        context.report({
          node: n,
          message: 'Show a grade only through the shared formatter, reached through data-api/.',
        });
    },
  }),
};

const FILE_READERS = /^(node:)?fs(\/promises)?$/;

const noSourceText = {
  create: context => ({
    ImportDeclaration(n) {
      if (FILE_READERS.test(n.source.value) || /\?raw$/.test(n.source.value))
        context.report({ node: n, message: 'A test runs the code. It never reads the source as text.' });
    },
  }),
};

export default {
  meta: { name: 'house' },
  rules: {
    layers,
    'start-layer': startLayer,
    'no-global': noGlobal,
    'no-raw-html': noRawHtml,
    'token-colours': tokenColours,
    'shared-format': sharedFormat,
    'no-source-text': noSourceText,
  },
};
