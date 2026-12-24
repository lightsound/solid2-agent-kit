export const claim =
  '`NoFn<T>` is exported as a type from `solid-js` (and `@solidjs/signals`): it is `T` for non-function `T` and `never` for a function type, which is how the store initial-value/seed parameters reject a bare function (a function argument is the derived form).';
export const packages = ['solid-js', '@solidjs/signals'];

export async function probe(h) {
  const ok = h.typecheck(
    'import type { NoFn } from "solid-js";\nconst value: NoFn<{ a: number }> = { a: 1 };\nexport { value };\n',
  );
  const fn = h.typecheck(
    'import type { NoFn } from "solid-js";\nconst value: NoFn<() => number> = () => 1;\nexport { value };\n',
  );
  const signalsTypes = h.read('@solidjs/signals', 'dist/types/store/types.d.ts');
  const defined = /export type NoFn<T> = T extends Function \? never : T;/.test(signalsTypes);
  return {
    reproduces: defined && ok.codes.length === 0 && fn.codes.length > 0,
    observed: `NoFn defined as T-extends-Function ? never : T: ${defined}; NoFn<{a:number}> type-checks: ${ok.codes.length === 0}; NoFn<() => number> diagnostics: [${fn.codes.join(', ')}]`,
  };
}
