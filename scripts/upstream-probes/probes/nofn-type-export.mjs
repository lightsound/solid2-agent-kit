export const claim =
  '`NoFn<T>` is exported as a type from `solid-js` and from `@solidjs/signals`: it is `T` for non-function `T` and `never` for a function type. The store parameters carry it — `createStore`\'s initial value is `NoFn<T>` and the derivation seed of both `createStore(fn, seed)` and `createProjection(fn, seed)` is `NoFn<T> | Store<NoFn<T>>` — which is how they reject a bare function (a function argument is the derived form).';
export const packages = ['solid-js', '@solidjs/signals'];

export async function probe(h) {
  const ok = h.typecheck(
    'import { createProjection, createStore, type NoFn } from "solid-js";\n' +
      'import type { NoFn as SignalsNoFn } from "@solidjs/signals";\n' +
      'const value: NoFn<{ a: number }> = { a: 1 };\n' +
      'const signalsValue: SignalsNoFn<{ a: number }> = { a: 1 };\n' +
      'const store = createStore((draft: { a: number }) => { draft.a = 1; }, { a: 0 });\n' +
      'const projection = createProjection((draft: { a: number }) => { draft.a = 1; }, { a: 0 });\n' +
      'export { value, signalsValue, store, projection };\n',
  );
  const fn = h.typecheck(
    'import type { NoFn } from "solid-js";\n' +
      'import type { NoFn as SignalsNoFn } from "@solidjs/signals";\n' +
      'const value: NoFn<() => number> = () => 1;\n' +
      'const signalsValue: SignalsNoFn<() => number> = () => 1;\n' +
      'export { value, signalsValue };\n',
  );
  const signalsTypes = h.read('@solidjs/signals', 'dist/types/store/types.d.ts');
  const defined = /export type NoFn<T> = T extends Function \? never : T;/.test(signalsTypes);
  // A bare-function seed fails overload resolution with or without NoFn, so
  // the seed typing itself is pinned on the declared signatures.
  const storeTypes = h.read('@solidjs/signals', 'dist/types/store/index.d.ts');
  const initialValueNoFn = /createStore<T extends object = \{\}>\(initialValue: NoFn<T>[,)]/.test(storeTypes);
  const storeSeedNoFn =
    /createStore<T extends object = \{\}>\(fn: \(draft: T\)[^;]*seed: NoFn<T> \| Store<NoFn<T>>/.test(storeTypes);
  const projectionSeedNoFn =
    /createProjection<T extends object = \{\}>\(fn: \(draft: T\)[^;]*seed: NoFn<T> \| Store<NoFn<T>>/.test(storeTypes);
  return {
    reproduces:
      defined &&
      initialValueNoFn &&
      storeSeedNoFn &&
      projectionSeedNoFn &&
      ok.codes.length === 0 &&
      fn.codes.length > 0,
    observed: `NoFn defined as T-extends-Function ? never : T: ${defined}; createStore initialValue NoFn<T>: ${initialValueNoFn}; createStore seed NoFn<T> | Store<NoFn<T>>: ${storeSeedNoFn}; createProjection seed NoFn<T> | Store<NoFn<T>>: ${projectionSeedNoFn}; NoFn<{a:number}> from solid-js and @solidjs/signals plus object seeds type-check: ${ok.codes.length === 0}; NoFn<() => number> diagnostics: [${fn.codes.join(', ')}]`,
  };
}
