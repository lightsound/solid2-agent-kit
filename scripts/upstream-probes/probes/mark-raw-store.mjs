export const claim =
  'Since 2.0.3, `markRaw` from `solid-js` keeps a value out of store wrapping: a marked object is served by every store as-is (the identical reference, never a proxy), `markRaw(SomeClass)` keeps every instance of the class and its subclasses raw, and `markRaw` returns the value it was given. An unmarked plain object in the same store is proxied (a different reference).';
export const packages = ['solid-js', '@solidjs/signals'];

export async function probe(h) {
  const r = h.nodeJson(
    `import { createRoot, createStore, markRaw } from "solid-js";
     class Box { constructor() { this.n = 1; } }
     class SubBox extends Box {}
     const rawObj = markRaw({ a: 1 });
     markRaw(Box);
     const boxed = new Box();
     const subBoxed = new SubBox();
     const plain = { b: 2 };
     let out;
     createRoot(() => {
       const [store] = createStore({ raw: rawObj, boxed, subBoxed, plain });
       out = {
         sameRaw: store.raw === rawObj,
         sameBoxed: store.boxed === boxed,
         sameSubBoxed: store.subBoxed === subBoxed,
         plainProxied: store.plain !== plain,
         returned: markRaw(rawObj) === rawObj,
       };
     });
     console.log(JSON.stringify(out));`,
    { conditions: ['browser', 'development'] },
  );
  return {
    reproduces: r.sameRaw && r.sameBoxed && r.sameSubBoxed && r.plainProxied && r.returned,
    observed: `marked object served as-is: ${r.sameRaw}; class instance as-is: ${r.sameBoxed}; subclass instance as-is: ${r.sameSubBoxed}; unmarked object proxied: ${r.plainProxied}; markRaw returns its argument: ${r.returned}`,
  };
}
