/**
 * Import boundaries for Brewday (wave 0 brief section 2 rule 4, as changed by the
 * owner in docs/decisions.md):
 *
 *   app -> features -> (@brewday/ui, data, core) -> contracts
 *   core imports only contracts. data imports contracts and core.
 *   features never import each other. @brewday/ui imports nothing from the app,
 *   and only app and features import @brewday/ui.
 *
 * Run with `pnpm lint:deps` (part of `pnpm lint`).
 * @type {import('dependency-cruiser').IConfiguration}
 */
const WEB = '^apps/web/src/';
const UI = '^packages/ui/src/';

module.exports = {
  forbidden: [
    {
      name: 'core-is-pure',
      comment: 'core imports only contracts (and itself). No React, no Dexie, no packages.',
      severity: 'error',
      from: { path: `${WEB}core/`, pathNot: '\\.test\\.tsx?$' },
      to: { pathNot: [`${WEB}(core|contracts)/`] },
    },
    {
      name: 'contracts-import-nothing',
      comment: 'contracts are the bottom layer: they import only other contracts.',
      severity: 'error',
      from: { path: `${WEB}contracts/`, pathNot: '\\.test\\.tsx?$' },
      to: { pathNot: [`${WEB}contracts/`] },
    },
    {
      name: 'data-imports-down-only',
      comment: 'data imports contracts, core, and its storage and React-binding packages.',
      severity: 'error',
      from: { path: `${WEB}data/`, pathNot: '\\.test\\.tsx?$' },
      to: {
        pathNot: [
          `${WEB}(data|core|contracts)/`,
          'node_modules/(dexie|dexie-react-hooks|react|comlink)/',
        ],
      },
    },
    {
      name: 'only-data-touches-dexie',
      comment: 'IndexedDB is reached only through src/data.',
      severity: 'error',
      from: { pathNot: `${WEB}data/` },
      to: { path: 'node_modules/(dexie|dexie-react-hooks)/' },
    },
    {
      name: 'features-do-not-import-each-other',
      severity: 'error',
      from: { path: `${WEB}features/([^/]+)/` },
      to: { path: `${WEB}features/([^/]+)/`, pathNot: `${WEB}features/$1/` },
    },
    {
      name: 'nothing-imports-app',
      comment: 'app is the top layer. Only the entry point (main.tsx) imports it.',
      severity: 'error',
      from: { path: `${WEB}`, pathNot: [`${WEB}app/`, `${WEB}main\\.tsx$`] },
      to: { path: `${WEB}app/` },
    },
    {
      name: 'features-sit-under-app',
      comment: 'core, data, contracts and the worker never import features.',
      severity: 'error',
      from: { path: `${WEB}(core|data|contracts|worker|fixtures)/` },
      to: { path: `${WEB}features/` },
    },
    {
      name: 'ui-only-from-app-and-features',
      comment: '@brewday/ui is used only by the app shell and features (and the entry point).',
      severity: 'error',
      from: { path: `${WEB}`, pathNot: [`${WEB}(app|features)/`, `${WEB}main\\.tsx$`] },
      to: { path: UI },
    },
    {
      name: 'ui-imports-nothing-from-the-app',
      comment:
        '@brewday/ui stays app-agnostic: no app code, no Dexie, Zustand, Comlink or React Router.',
      severity: 'error',
      from: { path: UI },
      to: {
        path: ['^apps/', 'node_modules/(dexie|dexie-react-hooks|zustand|comlink|react-router)/'],
      },
    },
    {
      name: 'worker-imports-core-only',
      comment: 'The planner worker runs core.plan: it imports core, contracts and comlink only.',
      severity: 'error',
      from: { path: `${WEB}worker/` },
      to: {
        pathNot: [`${WEB}(worker|core|contracts)/`, 'node_modules/comlink/'],
      },
    },
    {
      name: 'no-circular',
      severity: 'error',
      from: {},
      to: { circular: true },
    },
    {
      name: 'not-to-unresolvable',
      comment: 'Every import must resolve, so a typo cannot hide a boundary break.',
      severity: 'error',
      from: {},
      to: { couldNotResolve: true },
    },
  ],
  options: {
    doNotFollow: { path: 'node_modules' },
    exclude: { path: '(^|/)(dist|dev-dist|coverage)/' },
    tsPreCompilationDeps: true,
    combinedDependencies: false,
    tsConfig: { fileName: 'apps/web/tsconfig.json' },
    enhancedResolveOptions: {
      exportsFields: ['exports'],
      conditionNames: ['import', 'require', 'node', 'default', 'types'],
      extensions: ['.ts', '.tsx', '.js', '.mjs', '.cjs', '.json', '.css'],
    },
    reporterOptions: { text: { highlightFocused: true } },
  },
};
