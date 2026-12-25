#!/usr/bin/env node
// Fixture tests for `solid2-kit check`. Exit 0 only when clean fixtures pass
// and every expected violation id is reported on the violations fixtures.
// Also covers the CLI's usage text and its exit codes.

import { spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { fileURLToPath } from 'node:url';
import { join } from 'node:path';
import { stripComments } from '../bin/check.mjs';

const root = fileURLToPath(new URL('..', import.meta.url));
const kit = join(root, 'bin/solid2-kit.mjs');

function runCheck(fixtureDir) {
  return spawnSync(process.execPath, [kit, 'check', '--target', fixtureDir, '--dir', '.'], {
    encoding: 'utf8',
  });
}

function fail(message, result) {
  console.error(message);
  if (result.stdout) console.error(result.stdout);
  if (result.stderr) console.error(result.stderr);
  process.exit(1);
}

const clean = runCheck(join(root, 'tests/fixtures/clean'));
if (clean.status !== 0) {
  fail('expected clean fixtures to pass `solid2-kit check`', clean);
}

const violations = runCheck(join(root, 'tests/fixtures/violations'));
if (violations.status === 0) {
  fail('expected violation fixtures to fail `solid2-kit check`', violations);
}

const output = `${violations.stdout}\n${violations.stderr}`;
const found = new Set([...output.matchAll(/\[([a-z0-9-]+)\]/g)].map((match) => match[1]));
const expected = [
  'react-import',
  'react-lazy',
  'react-jsx-prop',
  'solid1-api',
  'solid1-jsx-namespace',
  'solid1-router',
  'meta-provider',
  'vite-plugin-solid',
  'jsx-accessor-map',
  'for-each-map',
  'props-rest-copy',
  'lazy-then-wrapper',
  'dangerously-set-inner-html',
  'setter-as-handler',
  'react-hook',
  'solidstart-import',
  'solidstart-api',
  'use-client',
  'next-import',
  'render-jsx-element',
  'typeof-window',
  'next-nav',
  'react-dom-event',
  'solid1-lowercase-event',
  'preload-links-boolean',
  'history-nav',
  'pending-accessor-call',
  'loading-on-accessor',
  'dynamic-jsx',
  'jsx-namespace-import',
  'effect-sync-signal',
  'action-plain-async',
  'router-action-alias',
  'router-use-action',
  'store-setter-async',
  'solid1-effect-memo-signature',
  'projection-destructure',
];
const missing = expected.filter((id) => !found.has(id));
if (missing.length > 0) {
  fail(`violation fixtures did not report: ${missing.join(', ')}`, violations);
}

// .jsx sources are gated like .tsx ones.
if (!output.includes('legacy.jsx')) {
  fail('expected violations in the .jsx fixture to be reported', violations);
}

// Both sole-setter apply shapes (block body with if-guard, expression body).
const effectSyncHits = [...output.matchAll(/effect-sync\.tsx:\d+ \[effect-sync-signal\]/g)].length;
if (effectSyncHits !== 2) {
  fail(`expected 2 effect-sync-signal findings in effect-sync.tsx, saw ${effectSyncHits}`, violations);
}

// Both store families (createStore, createOptimisticStore); the clean fixture's
// async signal setter and external set*(async …) call must stay silent.
const storeAsyncHits = [...output.matchAll(/store-async\.tsx:\d+ \[store-setter-async\]/g)].length;
if (storeAsyncHits !== 2) {
  fail(`expected 2 store-setter-async findings in store-async.tsx, saw ${storeAsyncHits}`, violations);
}

// Lowercase handlers: click/mouseover plus focusout and paste (names outside
// the common mouse/keyboard set).
const lowercaseHits = [...output.matchAll(/bad\.tsx:\d+ \[solid1-lowercase-event\]/g)].length;
if (lowercaseHits !== 4) {
  fail(`expected 4 solid1-lowercase-event findings in bad.tsx, saw ${lowercaseHits}`, violations);
}

// TanStack Router imports exempt only the names they bind (the clean
// fixture's useRouter()/notFound()/<Navigate> pass); Router 1.x <Navigate>,
// an aliased-away useRouter(), and an unimported notFound() are still caught.
const routerScopeHits = [...output.matchAll(/router-scope\.tsx:\d+ \[(?:next-nav|solid1-router)\]/g)].length;
if (routerScopeHits !== 3) {
  fail(`expected 3 next-nav/solid1-router findings in router-scope.tsx, saw ${routerScopeHits}`, violations);
}

// A boolean preloadLinks is reported with a bare key and a quoted one.
for (const line of [7, 8]) {
  if (!new RegExp(`router-scope\\.tsx:${line} \\[preload-links-boolean\\]`).test(output)) {
    fail(`expected preload-links-boolean at router-scope.tsx:${line}`, violations);
  }
}

// Solid 1.x effect/memo signatures (one-arg effect, effect and memo initial
// values), a destructured createProjection, valueless `use:` directives (one
// before an `as` attribute), and `key` on a local component that only shares
// a Solid Meta tag's name. The clean fixtures' Solid 2 signatures, `prop:`,
// Solid Meta `key`s (named, aliased, and namespace imports), and names bound
// by another library or a local declaration pass.
const legacyHits = (id) =>
  [...output.matchAll(new RegExp(`legacy-signatures\\.tsx:\\d+ \\[${id}\\]`, 'g'))].length;
for (const [id, count] of [
  ['solid1-effect-memo-signature', 6],
  ['projection-destructure', 1],
  ['solid1-jsx-namespace', 2],
  ['react-key-prop', 1],
]) {
  if (legacyHits(id) !== count) {
    fail(`expected ${count} ${id} finding(s) in legacy-signatures.tsx, saw ${legacyHits(id)}`, violations);
  }
}

// Deprecated router names: the imported `action` and `Action`, and a re-export of
// `action` from the `/data` subpath, are flagged (not the local alias `action`);
// `useAction` twice, once from an `import{...}from` with no spaces.
const routerHits = (id) =>
  [...output.matchAll(new RegExp(`router-deprecated\\.tsx:\\d+ \\[${id}\\]`, 'g'))].length;
for (const [id, count] of [
  ['router-action-alias', 3],
  ['router-use-action', 2],
]) {
  if (routerHits(id) !== count) {
    fail(`expected ${count} ${id} finding(s) in router-deprecated.tsx, saw ${routerHits(id)}`, violations);
  }
}

// Explicit file mode: `check [paths...]` gates only the named sources.
const singleBad = spawnSync(
  process.execPath,
  [kit, 'check', join(root, 'tests/fixtures/violations/bad.tsx')],
  { encoding: 'utf8' },
);
if (singleBad.status !== 1 || !singleBad.stderr.includes('[react-import]')) {
  fail('expected file-mode check to fail on the violations fixture', singleBad);
}
const singleClean = spawnSync(
  process.execPath,
  [kit, 'check', join(root, 'tests/fixtures/clean/app.tsx')],
  { encoding: 'utf8' },
);
if (singleClean.status !== 0) {
  fail('expected file-mode check to pass on a clean fixture', singleClean);
}

// A directory passed positionally (`check src`) is walked, not filtered out.
const runPaths = (cwd, ...paths) =>
  spawnSync(process.execPath, [kit, 'check', ...paths], { cwd, encoding: 'utf8' });
const dirBad = runPaths(join(root, 'tests/fixtures'), 'violations');
if (dirBad.status !== 1 || !dirBad.stderr.includes('[react-import]')) {
  fail('expected `check violations` (directory argument) to fail with findings', dirBad);
}
const cleanCount = readdirSync(join(root, 'tests/fixtures/clean')).filter((name) =>
  /(?<!\.d)\.(?:tsx?|jsx)$/.test(name),
).length;
const dirClean = runPaths(join(root, 'tests/fixtures'), 'clean');
if (dirClean.status !== 0 || !dirClean.stdout.includes(`(${cleanCount} files scanned)`)) {
  fail(`expected \`check clean\` (directory argument) to pass with ${cleanCount} files scanned`, dirClean);
}

// A walk that finds no sources must not pass, and a missing path is an error.
// node_modules and dot-directories are never walked. Named files with no
// sources among them (a docs-only changed-file list) pass with nothing to check.
const scratch = mkdtempSync(join(tmpdir(), 'solid2-kit-check-'));
process.on('exit', () => rmSync(scratch, { recursive: true, force: true }));
mkdirSync(join(scratch, 'src/node_modules/react'), { recursive: true });
mkdirSync(join(scratch, 'src/.cache'), { recursive: true });
writeFileSync(join(scratch, 'src/node_modules/react/index.tsx'), "import React from 'react';\n");
writeFileSync(join(scratch, 'src/.cache/app.tsx'), "import React from 'react';\n");
writeFileSync(join(scratch, 'src/notes.md'), '# notes\n');
for (const [label, result] of [
  ['default --dir src with no sources', runPaths(scratch)],
  ['directory argument with no sources', runPaths(scratch, 'src')],
  ['directory argument with no sources next to a non-source file', runPaths(scratch, 'src', 'src/notes.md')],
]) {
  if (result.status !== 2 || !result.stderr.includes('nothing was checked')) {
    fail(`expected a 0-file walk (${label}) to exit 2 with "nothing was checked"`, result);
  }
}
const docsOnly = runPaths(scratch, 'src/notes.md');
if (docsOnly.status !== 0 || !docsOnly.stdout.includes('nothing to check')) {
  fail('expected named non-source files only to pass with "nothing to check"', docsOnly);
}

// A deleted file, a misspelled file, and a renamed directory are
// indistinguishable to check, so every missing path exits 2 and points at
// --diff-filter=d, even next to existing files.
writeFileSync(join(scratch, 'src/keep.tsx'), 'export const keep = () => <p>ok</p>;\n');
for (const [label, result] of [
  ['an extensionless path (typo\'d directory)', runPaths(scratch, 'does-not-exist')],
  ['a slash-terminated path', runPaths(scratch, 'lib.old/')],
  ['a dotted directory name', runPaths(scratch, 'src/routes.nwe')],
  ['a deleted or misspelled source file', runPaths(scratch, 'src/gone.tsx')],
  ['a deleted non-source file', runPaths(scratch, 'docs/removed.md')],
  ['a deleted dot-name', runPaths(scratch, '.eslintrc')],
  ['a deleted file next to an existing source', runPaths(scratch, 'src/keep.tsx', 'src/gone.tsx')],
]) {
  if (result.status !== 2 || !result.stderr.includes('path not found') || !result.stderr.includes('--diff-filter=d')) {
    fail(`expected ${label} that does not exist to exit 2 with "path not found" and the --diff-filter=d hint`, result);
  }
}

// The documented pipeline, `git diff --name-only -z --diff-filter=d main |
// xargs -0 -r solid2-kit check`: deleted files never reach check, surviving
// files are still gated, and a delete-only change leaves nothing to run.
const repo = mkdtempSync(join(tmpdir(), 'solid2-kit-check-git-'));
process.on('exit', () => rmSync(repo, { recursive: true, force: true }));
const git = (...gitArgs) => {
  const result = spawnSync('git', ['-c', 'user.name=t', '-c', 'user.email=t@t', ...gitArgs], { cwd: repo, encoding: 'utf8' });
  if (result.status !== 0) fail(`git ${gitArgs.join(' ')} failed`, result);
  return result.stdout;
};
const changed = () => git('diff', '--name-only', '-z', '--diff-filter=d', 'main').split('\0').filter(Boolean);
mkdirSync(join(repo, 'src'));
mkdirSync(join(repo, 'docs'));
writeFileSync(join(repo, 'src/keep.tsx'), 'export const keep = () => <p>ok</p>;\n');
writeFileSync(join(repo, 'src/gone.tsx'), 'export const gone = () => <p>gone</p>;\n');
writeFileSync(join(repo, 'docs/removed.md'), '# removed\n');
writeFileSync(join(repo, '.eslintrc'), '{}\n');
git('init', '-q', '-b', 'main');
git('add', '.');
git('commit', '-q', '-m', 'base');
git('rm', '-q', 'src/gone.tsx', 'docs/removed.md', '.eslintrc');
if (changed().length !== 0) fail('expected a delete-only change to leave --diff-filter=d with no paths', { stdout: changed().join('\n') });
writeFileSync(join(repo, 'src/keep.tsx'), 'export const keep = () => <p>still ok</p>;\n');
writeFileSync(join(repo, 'src/my page.tsx'), "import React from 'react';\n");
git('add', '.');
const pipeline = runPaths(repo, ...changed());
if (pipeline.status !== 1 || !pipeline.stderr.includes('[react-import]') || !pipeline.stderr.includes('my page.tsx')) {
  fail('expected the --diff-filter=d pipeline to gate the surviving files (including a path with a space)', pipeline);
}
const unfiltered = git('diff', '--name-only', '-z', 'main').split('\0').filter(Boolean);
const unfilteredRun = runPaths(repo, ...unfiltered);
if (unfilteredRun.status !== 2 || !unfilteredRun.stderr.includes('--diff-filter=d')) {
  fail('expected a changed-file list with deleted files to exit 2 and point at --diff-filter=d', unfilteredRun);
}

// stripComments blanks exactly the comments. In each case the text between «
// and » is a comment that must become spaces; everything else is unchanged.
for (const [label, marked] of [
  ['a regex with /* in a class', 'const re = /[/*]/; «// note»\nuseState();'],
  ['a regex with escaped slashes and quotes', "const re = /\\/\\/'\"`/g; «// note»"],
  ['a regex after return and an if condition', "return /'/; if (a) /\"/.test(b); «// note»"],
  ['a regex after a block', "function f() {}\n/'/.test(s); «// note»"],
  ['division', 'const x = a / 2 + (b) / c[0] / d! / e++ / f; «/* note */»'],
  ['division after an object literal', 'const x = { a: 1 } / 2; «// note»'],
  ['an apostrophe in JSX text', "const a = <p>Don't</p>; «// note»"],
  ['slashes and quotes in JSX text', 'const a = <p>// text /* " ` </p>; «// note»'],
  ['comments in JSX tags and containers', "const a = <><A b='//' «/* c */» d={1 «// e»\n}>{«/* f */»}</A></>;"],
  ['nested JSX in expressions', "const a = <ul>{x.map((y) => <li key={y}>it's {y}</li>)}</ul>; «// note»"],
  ['a template with a nested comment', "const t = `// ${a «/* ` */» + `'`} /*`; «// note»"],
  ['comparisons', 'if (a < b && c > d) e(); «// note»'],
  ['generic arrows and calls', "const id = <T,>(x: T) => x; useX<string>('//'); «// note»\nconst y = <p>a</p>;"],
  ['a type assertion', "const v = <string>w; const s = '//'; «// note»"],
  ['a regex ending in an escaped backslash', 'const re = /\\\\/; «// note»'],
  ['a > in JSX text', 'const a = <p>a > b</p>; «// note»'],
  ['a self-closing tag', 'const a = <img alt="don\'t" />; «// note»'],
  ['type arguments on a tag', 'const a = <Select<Option> x="//" />; «// note»\nconst b = <Foo<`a>b`> />; «// note»'],
  ['line numbers across a block comment', 'a; «/* one»\n«two */» b;'],
]) {
  const source = marked.replace(/[«»]/g, '');
  const wanted = marked.replace(/«([^»]*)»/g, (_, text) => ' '.repeat(text.length));
  const actual = stripComments(source);
  if (actual !== wanted) {
    fail(`stripComments mishandled ${label}`, { stdout: JSON.stringify(actual), stderr: JSON.stringify(wanted) });
  }
}

// The usage text: no command or --help prints it and exits 0; an unknown command
// prints the same text and exits 2. --version prints only the version, which
// comes from package.json, not the CLI.
const pkgVersion = JSON.parse(readFileSync(join(root, 'package.json'), 'utf8')).version;
const runKit = (...kitArgs) => spawnSync(process.execPath, [kit, ...kitArgs], { encoding: 'utf8' });
const usage = runKit();
if (usage.status !== 0 || !usage.stdout.startsWith(`solid2-agent-kit v${pkgVersion}\n`)) {
  fail(`expected \`solid2-kit\` with no command to exit 0 and print "solid2-agent-kit v${pkgVersion}" first`, usage);
}
const listed = [...usage.stdout.matchAll(/^\s*solid2-kit (\S+)/gm)].map((m) => m[1]);
for (const cmd of ['init', 'sync', 'check', 'doctor', 'hook']) {
  if (!listed.includes(cmd)) fail(`expected the usage text to list \`solid2-kit ${cmd}\``, usage);
}
const unknown = runKit('nope');
if (unknown.status !== 2 || unknown.stdout !== usage.stdout) {
  fail('expected an unknown command to exit 2 and print the same usage text', unknown);
}
const help = runKit('--help');
if (help.status !== 0 || help.stdout !== usage.stdout) {
  fail('expected `solid2-kit --help` to exit 0 and print the same usage text', help);
}
const version = runKit('--version');
if (version.status !== 0 || version.stdout !== `${pkgVersion}\n`) {
  fail(`expected \`solid2-kit --version\` to exit 0 and print only "${pkgVersion}"`, version);
}
for (const flag of ['--help', '--version']) {
  if (!listed.includes(flag)) fail(`expected the usage text to list \`solid2-kit ${flag}\``, usage);
}

console.log(
  `check fixtures — OK (clean passed; violations reported ${expected.join(', ')}; TanStack Router names exempt only when imported; Solid 1.x effect/memo signatures, projection destructuring, and valueless directives caught while Solid Meta key and prop: pass; file mode gated a single file; directory arguments walked; 0-file walks and every missing path fail; docs-only file lists pass; --diff-filter=d pipeline gates survivors; usage text exits 0 with no command or --help and 2 on an unknown one; --version prints the package version)`,
);
