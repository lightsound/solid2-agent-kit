export const claim =
  'A store write is staged like a signal write: reading the store right after the setter returns the pre-write value, and the new value is visible only once the write commits at flush. Applying `reconcile(fresh, key)` to a draft returns `undefined` (it mutates the draft; there is no result to chain or read) — including the keyed slot form `reconcile(fresh, "id")(draft.slot)` inside a draft setter, which reconciles the slot by key and keeps surviving rows\' identity.';
export const packages = ['solid-js', '@solidjs/signals'];

export async function probe(h) {
  const r = h.nodeJson(
    `import { createRoot, createStore, flush, reconcile } from "solid-js";
     const handles = createRoot(() => {
       const [store, setStore] = createStore({ a: 1 });
       const [slotStore, setSlotStore] = createStore({ todos: [{ id: 1, title: "a" }, { id: 2, title: "b" }] });
       return { store, setStore, slotStore, setSlotStore };
     });
     handles.setStore((draft) => { draft.a = 2; });
     const preFlush = handles.store.a;
     flush();
     const postFlush = handles.store.a;
     let reconcileReturn = "unset";
     handles.setStore((draft) => { reconcileReturn = reconcile({ a: 3 }, null)(draft); });
     flush();
     const afterReconcile = handles.store.a;
     const survivingRow = handles.slotStore.todos[0];
     let slotReturn = "unset";
     handles.setSlotStore((draft) => {
       slotReturn = reconcile([{ id: 1, title: "a2" }, { id: 3, title: "c" }], "id")(draft.todos);
     });
     const slotPreFlush = handles.slotStore.todos.map((todo) => todo.title).join(",");
     flush();
     console.log(JSON.stringify({
       preFlush, postFlush, reconcileReturn: String(reconcileReturn), afterReconcile,
       slotReturn: String(slotReturn), slotPreFlush,
       slotPostFlush: handles.slotStore.todos.map((todo) => todo.id + ":" + todo.title).join(","),
       slotIdentityKept: handles.slotStore.todos[0] === survivingRow,
     }));`,
    { conditions: ['browser', 'development'] },
  );
  return {
    reproduces:
      r.preFlush === 1 &&
      r.postFlush === 2 &&
      r.reconcileReturn === 'undefined' &&
      r.afterReconcile === 3 &&
      r.slotReturn === 'undefined' &&
      r.slotPreFlush === 'a,b' &&
      r.slotPostFlush === '1:a2,3:c' &&
      r.slotIdentityKept,
    observed: `store read pre-flush: ${r.preFlush}, post-flush: ${r.postFlush}; reconcile applied to a draft returned ${r.reconcileReturn} and the store read ${r.afterReconcile} after flush; keyed slot reconcile returned ${r.slotReturn}, slot pre-flush [${r.slotPreFlush}], post-flush [${r.slotPostFlush}], surviving row identity kept: ${r.slotIdentityKept}`,
  };
}
