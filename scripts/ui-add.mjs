// `npm run ui:add -- <component...>`: adds a shadcn/ui component the standard way (`npx shadcn@latest add`, configured by components.json) and
// then makes the generated files fit this library:
//
//   1. `@/...` imports become relative imports. The published package must never contain an `@/` import: tsc emits declarations without rewriting
//      them, so a consumer's TypeScript could not resolve them. (tests/shadcnSetup.test.mjs fails the suite if one is left in src/.)
//   2. Stock shadcn colour names this app does not map (or maps to something else) are reported, because they would render wrongly - see the
//      comment above the shadcn block in src/styles/preset.css. They are warnings: the file is left for you to restyle with the app's semantic classes.
//   3. An existing component is never overwritten (`--overwrite` is refused): the committed ones are themed to the app, the generated ones are not.
//
// The helpers are exported for the test; the command runs only when this file is executed directly.
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const SRC = path.join(ROOT, 'src');

/** Rewrites every `@/x/y` module specifier in `source` (a file at `file`) to the relative specifier of `<srcDir>/x/y`. */
export function toRelativeImports(source, file, srcDir = SRC) {
  return source.replace(/(\bfrom\s+|\bimport\s*\(\s*|\bimport\s+)(['"])@\/([^'"]+)\2/g, (_match, lead, quote, spec) => {
    let rel = path.relative(path.dirname(file), path.join(srcDir, spec)).split(path.sep).join('/');
    if (!rel.startsWith('.')) rel = `./${rel}`;
    return `${lead}${quote}${rel}${quote}`;
  });
}

// shadcn colour names that cannot be used as they are, and what to do instead.
const STOCK_COLOURS = {
  primary: 'not mapped (the app has no shadcn primary): use the app\'s button classes or a semantic class',
  'primary-foreground': 'not mapped: use the app\'s button classes or a semantic class',
  secondary: 'not mapped, and `.text-secondary` is an app class: use a semantic class',
  'secondary-foreground': 'not mapped: use a semantic class',
  accent: '`accent` is the app\'s brand red here: shadcn\'s hover surface is `ui-accent`',
  'accent-foreground': 'use `ui-accent-foreground`',
  muted: '`muted` is the app\'s muted TEXT colour here: shadcn\'s muted surface is `ui-muted`',
  chart: 'not mapped',
  sidebar: 'not mapped',
};
const COLOUR_UTILITY = /(?<![\w-])((?:[a-z0-9-]+:)*)(?:bg|text|border|ring|ring-offset|fill|stroke|outline|from|via|to|divide|placeholder|caret|decoration|shadow)-(primary-foreground|primary|secondary-foreground|secondary|accent-foreground|accent|muted|chart-\d|sidebar(?:-[a-z-]+)?)(?:\/\d+)?(?![\w-])/g;

/** The stock shadcn colour utilities in `source` that this app does not map as shadcn means them: `[{ utility, advice }]`. */
export function unmappedStockColours(source) {
  const found = new Map();
  for (const m of source.matchAll(COLOUR_UTILITY)) {
    // `.text-secondary` is the app's own text class, not shadcn's colour.
    if (m[0].slice(m[1].length) === 'text-secondary') continue;
    const name = m[2].replace(/^(chart|sidebar).*/, '$1');
    found.set(m[0], STOCK_COLOURS[name]);
  }
  return [...found].map(([utility, advice]) => ({ utility, advice }));
}

/** Validates the arguments forwarded to `shadcn add`: at least one component, and never `--overwrite`. Returns an error message or undefined. */
export function addArgsError(args) {
  if (!args.length) return 'Name at least one component: npm run ui:add -- dialog';
  if (args.some((a) => a === '--overwrite' || a === '-o')) {
    return '--overwrite is refused: the committed components are themed to the app and a stock one would replace them. Generate into a scratch copy and port the change.';
  }
  return undefined;
}

function filesUnder(dir) {
  const out = new Map();
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, entry.name);
    if (entry.isDirectory()) for (const [f, t] of filesUnder(p)) out.set(f, t);
    else out.set(p, fs.statSync(p).mtimeMs);
  }
  return out;
}

function main() {
  const args = process.argv.slice(2);
  const error = addArgsError(args);
  if (error) {
    console.error(error);
    process.exit(1);
  }
  const before = filesUnder(SRC);
  const run = spawnSync('npx', ['--yes', 'shadcn@latest', 'add', ...args], { cwd: ROOT, stdio: 'inherit' });
  if (run.status !== 0) process.exit(run.status ?? 1);

  const touched = [...filesUnder(SRC)].filter(([f, t]) => /\.(tsx?|css)$/.test(f) && before.get(f) !== t).map(([f]) => f);
  for (const file of touched) {
    const source = fs.readFileSync(file, 'utf8');
    const fixed = toRelativeImports(source, file);
    if (fixed !== source) {
      fs.writeFileSync(file, fixed);
      console.log(`ui:add  relative imports: ${path.relative(ROOT, file)}`);
    }
    for (const { utility, advice } of unmappedStockColours(fixed)) console.warn(`ui:add  WARNING ${path.relative(ROOT, file)}: \`${utility}\` - ${advice}`);
  }
  console.log([
    '',
    'ui:add  Next (README, "Add a shadcn/ui component"):',
    '  1. Theme it with the app\'s semantic classes (src/styles/components.css) and fix the warnings above.',
    '  2. Export it from src/index.ts; add a story under stories/ and an entry in stories/foundations/primitivesMap.json.',
    '  3. Any package it imports must be in `dependencies` (shadcn adds it there); review the package.json and src/styles diff.',
    '  4. npm run typecheck && npm run lint && npm test && npm run build && npm run build-storybook',
  ].join('\n'));
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) main();
