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

const ENV_RESTRICTED_PROPERTY = {
  object: 'process',
  property: 'env',
  message:
    'Access process.env only inside centralized env modules (packages/server-core/src/env.ts or frontend/src/lib/env.ts).',
};

const BACKEND_WORKER_RESTRICTED_IMPORTS = [
  '@printdesk/frontend',
  '@printdesk/backend',
  '@printdesk/worker',
  '@aws-sdk/*',
  'react',
  'react-dom',
  'next',
  'next/*',
];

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
    files: ['packages/contracts/src/**/*.{ts,tsx,mts,cts}'],
    rules: {
      'no-restricted-imports': [
        'error',
        {
          patterns: [
            'node:*',
            '@printdesk/*',
            'express',
            'mongoose',
            'mongodb',
            '@aws-sdk/*',
            'react',
            'react-dom',
            'next',
            'next/*',
          ],
        },
      ],
    },
  },
  {
    files: ['packages/server-core/src/**/*.{ts,tsx,mts,cts}'],
    rules: {
      'no-restricted-imports': [
        'error',
        {
          patterns: [
            '@printdesk/frontend',
            '@printdesk/backend',
            '@printdesk/worker',
            '@printdesk/server-core',
            '@printdesk/editor-core',
            '@printdesk/print-engine',
            'express',
            'react',
            'react-dom',
            'next',
            'next/*',
          ],
        },
      ],
    },
  },
  {
    files: [
      'packages/editor-core/src/**/*.{ts,tsx,mts,cts}',
      'packages/print-engine/src/**/*.{ts,tsx,mts,cts}',
    ],
    rules: {
      'no-restricted-imports': [
        'error',
        {
          patterns: [
            '@printdesk/server-core',
            '@printdesk/frontend',
            '@printdesk/backend',
            '@printdesk/worker',
            'express',
            'mongoose',
            'mongodb',
            '@aws-sdk/*',
            'node:*',
          ],
        },
      ],
    },
  },
  {
    files: ['frontend/**/*.{ts,tsx,js,jsx,mjs}'],
    rules: {
      'no-restricted-imports': [
        'error',
        {
          patterns: [
            '@printdesk/frontend',
            '@printdesk/backend',
            '@printdesk/worker',
            '@printdesk/server-core',
            '@aws-sdk/*',
            'mongoose',
            'mongodb',
            'express',
            'node:*',
          ],
        },
      ],
    },
  },
  {
    files: ['frontend/src/**/*.{ts,tsx,js,jsx}'],
    ignores: ['frontend/src/lib/apiClient.ts', '**/__tests__/**', '**/*.test.*', '**/*.spec.*'],
    rules: {
      'no-restricted-globals': [
        'error',
        {
          name: 'fetch',
          message:
            'Use centralized frontend/src/lib/apiClient.ts instead of calling fetch directly.',
        },
      ],
    },
  },
  {
    files: [
      'frontend/src/app/**/*.{ts,tsx,js,jsx}',
      'frontend/src/components/**/*.{ts,tsx,js,jsx}',
    ],
    ignores: ['**/__tests__/**', '**/*.test.*', '**/*.spec.*'],
    rules: {
      'no-restricted-imports': [
        'error',
        {
          patterns: [
            {
              regex: '/lib/api(?:/|$)',
              message:
                'Consume frontend hooks or sessionStore instead of calling lib/api modules from pages or UI components.',
            },
          ],
        },
      ],
    },
  },
  {
    files: ['backend/**/*.{ts,js,mts,mjs}', 'worker/**/*.{ts,js,mts,mjs}'],
    rules: {
      'no-restricted-imports': [
        'error',
        {
          patterns: BACKEND_WORKER_RESTRICTED_IMPORTS,
        },
      ],
    },
  },
  {
    files: [
      'backend/src/routes/**/*.{ts,js,mts,mjs}',
      'backend/src/controllers/**/*.{ts,js,mts,mjs}',
    ],
    rules: {
      'no-restricted-imports': [
        'error',
        {
          patterns: [...BACKEND_WORKER_RESTRICTED_IMPORTS, 'mongoose', 'mongodb'],
        },
      ],
    },
  },
  {
    files: [
      'packages/*/src/**/*.{ts,tsx,mts,cts}',
      'frontend/src/**/*.{ts,tsx,js,jsx,mjs}',
      'backend/src/**/*.{ts,js,mts,mjs}',
      'worker/src/**/*.{ts,js,mts,mjs}',
    ],
    ignores: [
      'packages/server-core/src/env.ts',
      'frontend/src/lib/env.ts',
      '**/__tests__/**',
      '**/*.test.*',
      '**/*.spec.*',
    ],
    rules: {
      'no-restricted-properties': ['error', ENV_RESTRICTED_PROPERTY],
    },
  },
  {
    files: [
      'packages/*/src/**/*.{ts,tsx,mts,cts}',
      'backend/src/**/*.{ts,js,mts,mjs}',
      'worker/src/**/*.{ts,js,mts,mjs}',
    ],
    ignores: ['**/__tests__/**', '**/*.test.*', '**/*.spec.*'],
    rules: {
      'no-console': 'error',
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
