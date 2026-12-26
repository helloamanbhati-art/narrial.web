import tseslint from 'typescript-eslint'

export default [
  { ignores: ['**/dist/**', '**/vite.config.js', '**/vite.config.d.ts'] },
  {
    files: ['frontend/**/*.ts', 'frontend/**/*.tsx', 'backend/**/*.ts'],
    plugins: { '@typescript-eslint': tseslint.plugin },
    rules: {
      'constructor-super': 'error',
      'for-direction': 'error',
      'no-async-promise-executor': 'error',
      'no-debugger': 'error',
      'no-duplicate-case': 'error',
      'no-fallthrough': 'error',
      'no-unreachable': 'error',
      'no-unsafe-finally': 'error',
      'no-unused-labels': 'error',
      '@typescript-eslint/ban-ts-comment': 'error',
      '@typescript-eslint/no-explicit-any': 'error',
      '@typescript-eslint/no-floating-promises': ['error', { ignoreVoid: true }],
    },
    languageOptions: {
      parser: tseslint.parser,
      parserOptions: { projectService: true, tsconfigRootDir: import.meta.dirname },
    },
  },
  {
    files: ['backend/db/**/*.ts', 'backend/packages/database/vitest.integration.config.ts'],
    languageOptions: { parserOptions: { projectService: false } },
    rules: { '@typescript-eslint/no-floating-promises': 'off' },
  },
]
