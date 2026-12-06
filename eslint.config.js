import js from '@eslint/js';
import next from '@next/eslint-plugin-next';
import prettier from 'eslint-config-prettier';
import tseslint from 'typescript-eslint';

const forbidden = [
  'fastify*',
  '@fastify/*',
  '@prisma/*',
  '@nats-io/*',
  'pg',
  '@serenite/service-kit',
];
const layers = ['**/infrastructure/**', '**/http/**'];

export default tseslint.config(
  {
    ignores: [
      'client/',
      'agents/',
      'meet/',
      'samples/',
      'docs/',
      '**/dist/',
      '**/node_modules/',
      '**/.next/',
      '**/next-env.d.ts',
      'src/packages/api-client/src/generated/',
    ],
  },
  {
    files: ['src/**/*.{ts,tsx}', 'infra/**/*.ts'],
    extends: [js.configs.recommended, ...tseslint.configs.recommendedTypeChecked],
    languageOptions: { parserOptions: { projectService: true } },
    rules: {
      'no-restricted-syntax': [
        'error',
        { selector: 'ExportDefaultDeclaration', message: 'Use named exports.' },
      ],
      '@typescript-eslint/no-explicit-any': 'error',
      '@typescript-eslint/consistent-type-imports': 'error',
    },
  },
  {
    files: ['src/apps/web/**/*.{ts,tsx}'],
    extends: [next.configs['core-web-vitals']],
    rules: { '@next/next/no-html-link-for-pages': 'off' },
  },
  {
    files: ['**/*.config.*', 'src/apps/web/src/app/**', 'src/apps/web/src/i18n/request.ts'],
    rules: { 'no-restricted-syntax': 'off' },
  },
  {
    files: ['src/services/*/src/{domain,application}/**'],
    rules: {
      'no-restricted-imports': ['error', { patterns: [...forbidden, ...layers] }],
    },
  },
  {
    files: ['src/services/*/src/domain/**'],
    rules: {
      'no-restricted-imports': [
        'error',
        { patterns: [...forbidden, ...layers, '**/application/**'] },
      ],
    },
  },
  prettier,
);
