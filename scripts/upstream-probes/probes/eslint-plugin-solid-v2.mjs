export const claim =
  'eslint-plugin-solid 0.20.1 supports Solid 2.0: its `v2` and `v2-strict` configs (also the `eslint-plugin-solid/configs/v2` subpath) set `settings.solid.version: 2` and enable the Solid 2 rules (`solid/removed-api`, `solid/no-single-arg-create-effect`, `solid/no-store-mutation-outside-setter`, `solid/no-write-in-pure-computation`, and all four server-function rules: `solid/valid-use-server`, `solid/require-async-server-function`, `solid/no-invalid-server-capture`, `solid/no-browser-globals-in-server-function`), with `solid/prefer-classlist`, `solid/no-react-deps`, `solid/prefer-show`, and `solid/no-proxy-apis` off and the still-valid 1.x intents (`no-destructure`, `reactivity`, `components-return-once`, `no-react-specific-props`, `prefer-for`, `no-innerhtml`, `style-prop`, `imports`, `event-handlers`, `jsx-no-undef`, `jsx-no-duplicate-props`, `no-unknown-namespaces`) enabled; `reactivity`, `imports`, `event-handlers`, and `no-unknown-namespaces` are version-aware (they read `settings.solid.version` and switch to Solid 2 semantics at 2); the `recommended` config carries no version setting, so it stays Solid 1.x semantics. ESLint is an optional peer, so the rules can also run under Oxlint as a JS plugin with individual rules plus the same setting.';
export const packages = ['eslint-plugin-solid'];

const SERVER_FUNCTION_RULES = [
  'solid/valid-use-server',
  'solid/require-async-server-function',
  'solid/no-invalid-server-capture',
  'solid/no-browser-globals-in-server-function',
];
// The guidance table labels these version-aware; each rule's shipped source
// must consult the version setting (isSolidV2) for that label to hold.
const VERSION_AWARE_RULES = ['reactivity', 'imports', 'event-handlers', 'no-unknown-namespaces'];

export async function probe(h) {
  const r = h.nodeJson(
    `const plugin = (await import("eslint-plugin-solid")).default;
     const v2Subpath = (await import("eslint-plugin-solid/configs/v2")).default;
     const shape = (config) => ({
       version: config?.settings?.solid?.version ?? null,
       rules: Object.fromEntries(
         ["solid/removed-api", "solid/no-single-arg-create-effect", "solid/no-store-mutation-outside-setter",
          "solid/no-write-in-pure-computation", "solid/valid-use-server", "solid/require-async-server-function",
          "solid/no-invalid-server-capture", "solid/no-browser-globals-in-server-function",
          "solid/prefer-classlist", "solid/no-destructure", "solid/reactivity", "solid/components-return-once",
          "solid/no-react-specific-props", "solid/no-react-deps", "solid/prefer-for", "solid/prefer-show",
          "solid/no-innerhtml", "solid/style-prop", "solid/imports", "solid/event-handlers",
          "solid/jsx-no-undef", "solid/jsx-no-duplicate-props", "solid/no-unknown-namespaces", "solid/no-proxy-apis"]
           .map((name) => [name, config?.rules?.[name] ?? null]),
       ),
     });
     console.log(JSON.stringify({
       v2: shape(plugin.configs.v2),
       v2Strict: shape(plugin.configs["v2-strict"]),
       v2Subpath: shape(v2Subpath),
       recommended: shape(plugin.configs.recommended),
     }));`,
  );
  const pkg = JSON.parse(h.read('eslint-plugin-solid', 'package.json'));
  const eslintOptional = pkg.peerDependenciesMeta?.eslint?.optional === true;
  const versionAware = VERSION_AWARE_RULES.map((name) => {
    try {
      return /isSolidV2\(context\)/.test(h.read('eslint-plugin-solid', `src/rules/${name}.ts`));
    } catch {
      return false;
    }
  });
  const solid2Shape = (s) =>
    s.version === 2 &&
    s.rules['solid/removed-api'] === 2 &&
    s.rules['solid/no-single-arg-create-effect'] === 2 &&
    s.rules['solid/no-store-mutation-outside-setter'] === 2 &&
    s.rules['solid/no-write-in-pure-computation'] === 2 &&
    SERVER_FUNCTION_RULES.every((name) => s.rules[name] === 2) &&
    s.rules['solid/jsx-no-duplicate-props'] === 2 &&
    s.rules['solid/prefer-classlist'] === 0 &&
    s.rules['solid/no-react-deps'] === 0 &&
    s.rules['solid/prefer-show'] === 0 &&
    s.rules['solid/no-proxy-apis'] === 0 &&
    ['solid/no-destructure', 'solid/reactivity', 'solid/components-return-once', 'solid/no-react-specific-props',
     'solid/prefer-for', 'solid/no-innerhtml', 'solid/style-prop', 'solid/imports', 'solid/event-handlers',
     'solid/jsx-no-undef', 'solid/no-unknown-namespaces'].every((name) => s.rules[name] > 0);
  return {
    reproduces:
      solid2Shape(r.v2) &&
      solid2Shape(r.v2Strict) &&
      solid2Shape(r.v2Subpath) &&
      versionAware.every(Boolean) &&
      r.recommended.version === null &&
      eslintOptional,
    observed: `v2/v2-strict/configs-v2 settings.solid.version: ${r.v2.version}/${r.v2Strict.version}/${r.v2Subpath.version}, removed-api ${r.v2.rules['solid/removed-api']}, server-function rules ${SERVER_FUNCTION_RULES.map((name) => r.v2.rules[name]).join('/')}, jsx-no-duplicate-props ${r.v2.rules['solid/jsx-no-duplicate-props']}, prefer-classlist ${r.v2.rules['solid/prefer-classlist']}; version-aware (${VERSION_AWARE_RULES.join(', ')}): ${versionAware.join('/')}; recommended version setting: ${r.recommended.version}; eslint peer optional: ${eslintOptional}`,
  };
}
