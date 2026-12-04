import js from '@eslint/js';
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
  { ignores: ['client/', 'agents/', 'meet/', 'samples/', 'docs/', '**/dist/', '**/node_modules/'] },
  {
    files: ['src/**/*.ts', 'infra/**/*.ts'],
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
    files: ['**/*.config.*'],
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
