export const claim =
  'A store write is staged like a signal write: reading the store right after the setter returns the pre-write value, and the new value is visible only once the write commits at flush. Applying `reconcile(fresh, key)` to a draft returns `undefined` (it mutates the draft; there is no result to chain or read).';
export const packages = ['solid-js', '@solidjs/signals'];

export async function probe(h) {
  const r = h.nodeJson(
    `import { createRoot, createStore, flush, reconcile } from "solid-js";
     const handles = createRoot(() => {
       const [store, setStore] = createStore({ a: 1 });
       return { store, setStore };
     });
     handles.setStore((draft) => { draft.a = 2; });
     const preFlush = handles.store.a;
     flush();
     const postFlush = handles.store.a;
     let reconcileReturn = "unset";
     handles.setStore((draft) => { reconcileReturn = reconcile({ a: 3 }, null)(draft); });
     flush();
     console.log(JSON.stringify({ preFlush, postFlush, reconcileReturn: String(reconcileReturn), afterReconcile: handles.store.a }));`,
    { conditions: ['browser', 'development'] },
  );
  return {
    reproduces: r.preFlush === 1 && r.postFlush === 2 && r.reconcileReturn === 'undefined' && r.afterReconcile === 3,
    observed: `store read pre-flush: ${r.preFlush}, post-flush: ${r.postFlush}; reconcile applied to a draft returned ${r.reconcileReturn} and the store read ${r.afterReconcile} after flush`,
  };
}
