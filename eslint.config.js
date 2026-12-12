// ESLint flat config for the whole workspace. Import boundaries are checked by
// dependency-cruiser (`pnpm lint:deps`, .dependency-cruiser.cjs), not here.
import jsxA11y from 'eslint-plugin-jsx-a11y';
import reactHooks from 'eslint-plugin-react-hooks';
import tseslint from 'typescript-eslint';

export default tseslint.config(
  {
    ignores: [
      '**/node_modules/**',
      '**/dist/**',
      '**/dev-dist/**',
      '**/coverage/**',
      '**/playwright-report/**',
      '**/test-results/**',
      '.build/**',
      '.claude/**',
      '.scratch/**',
      'scripts/**',
    ],
  },
  ...tseslint.configs.recommended,
  {
    files: ['**/*.{ts,tsx}'],
    plugins: { 'react-hooks': reactHooks },
    rules: {
      ...reactHooks.configs.recommended.rules,
      '@typescript-eslint/no-unused-vars': [
        'error',
        { argsIgnorePattern: '^_', varsIgnorePattern: '^_', caughtErrorsIgnorePattern: '^_' },
      ],
      '@typescript-eslint/consistent-type-imports': 'error',
    },
  },
  {
    // The fixtures are copied verbatim from the brief (section 7). log-sample.ts
    // destructures a bag id it never uses (b2); allow unused array-destructuring
    // names here rather than edit a file that type-checks.
    files: ['apps/web/src/fixtures/**/*.ts'],
    rules: {
      '@typescript-eslint/no-unused-vars': [
        'error',
        { argsIgnorePattern: '^_', varsIgnorePattern: '^_', destructuredArrayIgnorePattern: '.' },
      ],
    },
  },
  {
    files: ['**/*.tsx'],
    ...jsxA11y.flatConfigs.recommended,
  },
  {
    // Architecture rule 1: the decision core is pure. No clock, no randomness.
    files: ['apps/web/src/core/**/*.ts'],
    ignores: ['apps/web/src/core/**/*.test.ts'],
    rules: {
      'no-restricted-properties': [
        'error',
        { object: 'Date', property: 'now', message: 'core is pure: take the date as an argument.' },
        {
          object: 'Math',
          property: 'random',
          message: 'core is pure: take randomness as an argument.',
        },
      ],
      'no-restricted-syntax': [
        'error',
        {
          selector: "NewExpression[callee.name='Date'][arguments.length=0]",
          message: 'core is pure: new Date() reads the clock. Take the date as an argument.',
        },
      ],
      'no-restricted-globals': [
        'error',
        { name: 'crypto', message: 'core is pure: ids come from the caller.' },
        { name: 'indexedDB', message: 'core does no I/O.' },
        { name: 'fetch', message: 'core does no I/O.' },
        { name: 'localStorage', message: 'core does no I/O.' },
      ],
    },
  },
);
