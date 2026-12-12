import js from '@eslint/js';
import tseslint from 'typescript-eslint';
import nextVitals from 'eslint-config-next/core-web-vitals';

const scopedNextVitals = nextVitals.map((entry) => ({
  ...entry,
  files: ['frontend/**/*.{ts,tsx,js,jsx,mjs}'],
  settings: {
    ...entry.settings,
    next: {
      rootDir: 'frontend/',
    },
  },
}));

export default tseslint.config(
  {
    ignores: [
      '**/node_modules/**',
      '**/.next/**',
      '**/dist/**',
      '**/build/**',
      '**/out/**',
      '**/coverage/**',
      '**/.jscpd/**',
      'frontend/next-env.d.ts',
    ],
  },
  js.configs.recommended,
  ...tseslint.configs.recommended,
  ...scopedNextVitals,
  {
    files: ['**/*.{ts,tsx,mts,cts}'],
    rules: {
      '@typescript-eslint/no-unused-vars': [
        'error',
        { argsIgnorePattern: '^_', varsIgnorePattern: '^_' },
      ],
    },
  },
  {
    files: ['packages/contracts/src/**/*.ts'],
    rules: {
      'no-restricted-imports': [
        'error',
        {
          patterns: [
            'node:*',
            '@printdesk/*',
            'express',
            'mongoose',
            'cloudinary',
            'react',
            'next',
            'next/*',
          ],
        },
      ],
    },
  },
  {
    files: ['packages/server-core/src/**/*.ts'],
    rules: {
      'no-restricted-imports': [
        'error',
        {
          patterns: [
            '@printdesk/frontend',
            '@printdesk/backend',
            '@printdesk/worker',
            '@printdesk/server-core',
            'express',
            'react',
            'next',
            'next/*',
          ],
        },
      ],
    },
  },
  {
    files: ['frontend/**/*.{ts,tsx}'],
    rules: {
      'no-restricted-imports': [
        'error',
        {
          patterns: [
            '@printdesk/frontend',
            '@printdesk/backend',
            '@printdesk/worker',
            '@printdesk/server-core',
          ],
        },
      ],
    },
  },
  {
    files: ['backend/**/*.ts', 'worker/**/*.ts'],
    rules: {
      'no-restricted-imports': [
        'error',
        {
          patterns: ['@printdesk/frontend', '@printdesk/backend', '@printdesk/worker'],
        },
      ],
    },
  },
  {
    files: ['scripts/**/*.mjs'],
    languageOptions: {
      globals: {
        process: 'readonly',
        console: 'readonly',
      },
    },
  },
);
