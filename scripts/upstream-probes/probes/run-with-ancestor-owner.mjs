export const claim =
  'In the dev build, `runWithOwner(ancestor, ...)` creating a computation on an owner that is an ancestor of the currently running code warns `[RUN_WITH_ANCESTOR_OWNER]` (the computation is not disposed with the running code and its place among the ancestor\'s children shifts hydration ids); creating the same work under a scope made up front (`createRoot(() => getOwner())`) warns nothing.';
export const packages = ['solid-js', '@solidjs/signals'];

export async function probe(h) {
  const ancestor = h.node(
    `import { createMemo, createRoot, flush, getOwner, runWithOwner } from "solid-js";
     createRoot(() => {
       const owner = getOwner();
       createMemo(() => { runWithOwner(owner, () => { createMemo(() => 1); }); return 1; });
     });
     flush();`,
    { conditions: ['browser', 'development'] },
  );
  const upfront = h.node(
    `import { createMemo, createRoot, flush, getOwner, runWithOwner } from "solid-js";
     const scope = createRoot(() => getOwner());
     createRoot(() => {
       createMemo(() => { runWithOwner(scope, () => { createMemo(() => 1); }); return 1; });
     });
     flush();`,
    { conditions: ['browser', 'development'] },
  );
  const warned = ancestor.stderr.includes('[RUN_WITH_ANCESTOR_OWNER]');
  const silent = !upfront.stderr.includes('[RUN_WITH_ANCESTOR_OWNER]');
  return {
    reproduces: warned && silent,
    observed: `ancestor owner warned: ${warned}; up-front scope warned: ${!silent}`,
  };
}
