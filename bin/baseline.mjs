// The Solid 2 releases the kit's guidance is verified against, shared by
// `solid2-kit doctor` (a project on an older release is flagged) and
// check:upstream (scripts/upstream-probes/registry.mjs: a newer release is
// flagged). `line` is the major the kit targets: check:upstream installs the
// newest dist-tagged version on it. `baseline` is the version every upstream
// probe was verified against — bump it (and fix any marked claim that changed)
// after re-verifying.
//
// npm dist-tags lag each other on parts of this line (@solidjs/vite-plugin's
// `next` is 3.0.0-next.35, behind its 3.0.1 `latest`;
// @solidjs/testing-library's `latest` is still the 0.8 line while
// 1.0.0-rc.2 sits on `next`; the core packages' `next` still points at
// 2.0.0-rc.23, behind their 2.0.6 `latest`; the compilers' `next` is also
// 2.0.0-rc.23, but their `latest` stops at 2.0.5;
// and @solidjs/router's `next` still points at 2.0.0-next.44, behind its
// 2.0.1 `latest`), so a bare install can resolve a release older than the
// baseline.
//
// The JSX compilers (@solidjs/compiler, native and the default;
// @solidjs/babel-plugin under `compiler: "babel"`) are listed because compiled
// output carries behavior the guidance states (lowercase `on*` is a plain
// attribute since rc.14; the removed 1.x attribute forms are compile errors
// since rc.17; eligible `<Show>` lowers to a conditional in production).
// Projects rarely declare them — @solidjs/vite-plugin
// pulls them in — so doctor also checks an undeclared install of any package
// here, which is where a lockfile holds an older compiler.
//
// eslint-plugin-solid is listed for the opposite reason from the old ban:
// 0.20.1 supports Solid 2.0 (the `v2` / `v2-strict` configs set
// `settings.solid.version: 2`), where the Solid 1.x-era releases the kit
// used to ban misread Solid 2 idioms. Listing it does not require adopting it —
// doctor only floors a project that declares (or has installed) it, so an
// old copy is flagged and a current one passes.
export const BASELINE = {
  'solid-js': { line: 2, baseline: '2.0.6' },
  '@solidjs/web': { line: 2, baseline: '2.0.6' },
  '@solidjs/signals': { line: 2, baseline: '2.0.6' },
  '@solidjs/diagnostics': { line: 2, baseline: '2.0.6' },
  '@solidjs/compiler': { line: 2, baseline: '2.0.5' },
  '@solidjs/babel-plugin': { line: 2, baseline: '2.0.5' },
  '@solidjs/router': { line: 2, baseline: '2.0.1' },
  '@solidjs/vite-plugin': { line: 3, baseline: '3.0.1' },
  '@solidjs/testing-library': { line: 1, baseline: '1.0.0-rc.2' },
  'eslint-plugin-solid': { line: 0, baseline: '0.20.1' },
};

export function parseVersion(version) {
  const [core, pre] = version.split('+')[0].split(/-(.*)/s);
  return { core: core.split('.').map(Number), pre: pre ? pre.split('.') : [] };
}

// Semver precedence, prerelease-aware (2.0.0-rc.10 > 2.0.0-rc.9 < 2.0.0).
export function compareVersions(a, b) {
  const x = parseVersion(a);
  const y = parseVersion(b);
  for (let i = 0; i < 3; i++) if (x.core[i] !== y.core[i]) return x.core[i] - y.core[i];
  if (!x.pre.length || !y.pre.length) return y.pre.length - x.pre.length;
  for (let i = 0; i < Math.max(x.pre.length, y.pre.length); i++) {
    const [p, q] = [x.pre[i], y.pre[i]];
    if (p === undefined || q === undefined) return p === undefined ? -1 : 1;
    const numeric = /^\d+$/.test(p) && /^\d+$/.test(q);
    if (p !== q) return numeric ? Number(p) - Number(q) : /^\d+$/.test(p) ? -1 : /^\d+$/.test(q) ? 1 : p < q ? -1 : 1;
  }
  return 0;
}
