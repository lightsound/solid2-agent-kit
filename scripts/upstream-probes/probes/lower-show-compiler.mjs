export const claim =
  'The JSX compiler lowers an eligible `<Show>` (only `when`/`fallback`, no `keyed`, no spread) to a conditional expression in production (`lowerShow` defaults to `!dev` in `@solidjs/compiler`\'s typed `TransformOptions`); a dev build keeps the `Show` component, and `lowerShow: true` / `lowerShow: false` override the default in either direction.';
export const packages = ['@solidjs/compiler'];

export async function probe(h) {
  const r = h.nodeJson(
    `const { transform } = await import("@solidjs/compiler");
     const source = "const view = <Show when={a()} fallback={<p>no</p>}><p>yes</p></Show>;";
     const shape = (options) => {
       const code = transform(source, { filename: "A.jsx", ...options }).code;
       return { component: code.includes("_$Show"), conditional: /\\? _tmpl/.test(code) };
     };
     console.log(JSON.stringify({
       dev: shape({ dev: true }),
       prod: shape({ dev: false }),
       devLowered: shape({ dev: true, lowerShow: true }),
       prodKept: shape({ dev: false, lowerShow: false }),
     }));`,
  );
  const typed = /lowerShow\?: boolean/.test(h.read('@solidjs/compiler', 'types.d.ts'));
  return {
    reproduces:
      typed &&
      r.dev.component && !r.dev.conditional &&
      !r.prod.component && r.prod.conditional &&
      !r.devLowered.component && r.devLowered.conditional &&
      r.prodKept.component && !r.prodKept.conditional,
    observed: `lowerShow typed: ${typed}; dev keeps Show component: ${r.dev.component}; prod lowers to conditional: ${r.prod.conditional}; lowerShow:true in dev lowers: ${r.devLowered.conditional}; lowerShow:false in prod keeps component: ${r.prodKept.component}`,
  };
}
