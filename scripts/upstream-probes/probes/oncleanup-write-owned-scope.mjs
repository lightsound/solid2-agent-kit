export const claim =
  'In the dev build, writing a signal inside `onCleanup` throws `[REACTIVE_WRITE_IN_OWNED_SCOPE]` (the cleanup runs in the owned scope it was registered in); the same write is allowed from a cleanup returned by an effect `apply` or an `onSettled` callback, and from `onCleanup` when the signal was created with `{ ownedWrite: true }`.';
export const packages = ['solid-js', '@solidjs/signals'];

export async function probe(h) {
  const r = h.nodeJson(
    `import { createEffect, createMemo, createRoot, createSignal, flush, onCleanup, onSettled } from "solid-js";
     function trial(setup) {
       try {
         const dispose = createRoot((dispose) => {
           const [n, setN] = createSignal(0);
           const [m, setM] = createSignal(0, { ownedWrite: true });
           setup({ setN, setM });
           return dispose;
         });
         flush();
         dispose();
         flush();
         return "ok";
       } catch (e) {
         return String(e?.message ?? e).includes("[REACTIVE_WRITE_IN_OWNED_SCOPE]") ? "owned-scope-error" : String(e?.message ?? e);
       }
     }
     console.log(JSON.stringify({
       onCleanupInMemo: trial(({ setN }) => { createMemo(() => { onCleanup(() => setN(1)); return 1; }); }),
       onCleanupInEffectCompute: trial(({ setN }) => { createEffect(() => { onCleanup(() => setN(1)); return 1; }, () => {}); }),
       onCleanupOwnedWrite: trial(({ setM }) => { createMemo(() => { onCleanup(() => setM(1)); return 1; }); }),
       effectReturnedCleanup: trial(({ setN }) => { createEffect(() => 1, () => () => setN(1)); }),
       settledReturnedCleanup: trial(({ setN }) => { onSettled(() => () => setN(1)); }),
     }));`,
    { conditions: ['browser', 'development'] },
  );
  return {
    reproduces:
      r.onCleanupInMemo === 'owned-scope-error' &&
      r.onCleanupInEffectCompute === 'owned-scope-error' &&
      r.onCleanupOwnedWrite === 'ok' &&
      r.effectReturnedCleanup === 'ok' &&
      r.settledReturnedCleanup === 'ok',
    observed: `onCleanup write in a memo: ${r.onCleanupInMemo}; in an effect compute: ${r.onCleanupInEffectCompute}; with ownedWrite: ${r.onCleanupOwnedWrite}; effect apply returned cleanup: ${r.effectReturnedCleanup}; onSettled returned cleanup: ${r.settledReturnedCleanup}`,
  };
}
