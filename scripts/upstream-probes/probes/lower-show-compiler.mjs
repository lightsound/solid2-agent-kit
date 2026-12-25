export const claim =
  'Both JSX compilers (the native `@solidjs/compiler` and `@solidjs/babel-plugin`) lower an eligible `<Show>` (only `when`/`fallback`, no `keyed`, no spread) to a conditional expression in production (`lowerShow` defaults to `!dev`; it is typed in `@solidjs/compiler`\'s `TransformOptions`); a dev build keeps the `Show` component, `lowerShow: true` / `lowerShow: false` override the default in either direction, and a `keyed` or spread `<Show>` is ineligible and stays a component even in production.';
export const packages = ['@solidjs/compiler', '@solidjs/babel-plugin'];

export async function probe(h) {
  const r = h.nodeJson(
    `const { transform } = await import("@solidjs/compiler");
     const { transformSync } = await import("@babel/core");
     const babelPlugin = (await import("@solidjs/babel-plugin")).default;
     const sources = {
       eligible: "const view = <Show when={a()} fallback={<p>no</p>}><p>yes</p></Show>;",
       keyed: "const view = <Show when={a()} keyed fallback={<p>no</p>}><p>yes</p></Show>;",
       spread: "const view = <Show {...props} when={a()} fallback={<p>no</p>}><p>yes</p></Show>;",
     };
     const shape = (code) => ({ component: code.includes("_$Show"), conditional: /\\? _tmpl/.test(code) });
     const native = (source, options) => shape(transform(source, { filename: "A.jsx", ...options }).code);
     const babel = (source, options) =>
       shape(transformSync(source, { filename: "A.jsx", configFile: false, babelrc: false, plugins: [[babelPlugin, options]] }).code);
     const cases = (compile) => ({
       dev: compile(sources.eligible, { dev: true }),
       prod: compile(sources.eligible, { dev: false }),
       devLowered: compile(sources.eligible, { dev: true, lowerShow: true }),
       prodKept: compile(sources.eligible, { dev: false, lowerShow: false }),
       prodKeyed: compile(sources.keyed, { dev: false }),
       prodSpread: compile(sources.spread, { dev: false }),
     });
     console.log(JSON.stringify({ native: cases(native), babel: cases(babel) }));`,
  );
  const typed = /lowerShow\?: boolean/.test(h.read('@solidjs/compiler', 'types.d.ts'));
  const lowers = (c) =>
    c.dev.component && !c.dev.conditional &&
    !c.prod.component && c.prod.conditional &&
    !c.devLowered.component && c.devLowered.conditional &&
    c.prodKept.component && !c.prodKept.conditional &&
    c.prodKeyed.component && !c.prodKeyed.conditional &&
    c.prodSpread.component && !c.prodSpread.conditional;
  const describe = (label, c) =>
    `${label}: dev keeps Show ${c.dev.component}, prod lowers ${c.prod.conditional}, lowerShow:true in dev lowers ${c.devLowered.conditional}, lowerShow:false in prod keeps ${c.prodKept.component}, prod keyed keeps ${c.prodKeyed.component}, prod spread keeps ${c.prodSpread.component}`;
  return {
    reproduces: typed && lowers(r.native) && lowers(r.babel),
    observed: `lowerShow typed: ${typed}; ${describe('native', r.native)}; ${describe('babel', r.babel)}`,
  };
}
