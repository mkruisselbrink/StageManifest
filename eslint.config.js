// Copyright (C) 2026 StageManifest Contributors
// SPDX-License-Identifier: MIT

/** Root ESLint configuration enforcing StageManifest SPDX, doc comments, module size, and strict DAG rules. */

import js from '@eslint/js';
import prettierConfig from 'eslint-config-prettier';
import globals from 'globals';
import tseslint from 'typescript-eslint';

const stagemanifestPlugin = {
  rules: {
    'spdx-header': {
      meta: {
        type: 'layout',
        docs: { description: 'Require compact MIT SPDX header.' },
        schema: [],
      },
      create(context) {
        return {
          Program(node) {
            const text = context.sourceCode.getText();
            if (
              !text.startsWith('// Copyright (C) ') ||
              !text.includes('SPDX-License-Identifier: MIT')
            ) {
              context.report({
                node,
                loc: { line: 1, column: 0 },
                message: 'Source files must start with the 2-line MIT SPDX header (see AGENTS.md).',
              });
            }
          },
        };
      },
    },
    'no-host-context': {
      meta: {
        type: 'problem',
        docs: { description: 'Disallow :host-context() in Shadow DOM CSS templates.' },
        schema: [],
      },
      create(context) {
        return {
          TemplateElement(node) {
            if (node.value.raw.includes(':host-context(')) {
              context.report({
                node,
                message:
                  'Do not use :host-context() in Shadow DOM styles; use light-dark() tokens instead.',
              });
            }
          },
        };
      },
    },
    'no-utc-iso-date-slice': {
      meta: {
        type: 'problem',
        docs: { description: 'Disallow .toISOString().slice(0, 10); use todayIsoDate().' },
        schema: [],
      },
      create(context) {
        return {
          CallExpression(node) {
            if (
              node.callee.type === 'MemberExpression' &&
              node.callee.property.type === 'Identifier' &&
              node.callee.property.name === 'slice' &&
              node.callee.object.type === 'CallExpression' &&
              node.callee.object.callee.type === 'MemberExpression' &&
              node.callee.object.callee.property.type === 'Identifier' &&
              node.callee.object.callee.property.name === 'toISOString'
            ) {
              context.report({
                node,
                message:
                  'Avoid .toISOString().slice(0, 10) (UTC day drift); use todayIsoDate() from @stagemanifest/core.',
              });
            }
          },
        };
      },
    },
    'require-doc-comments': {
      meta: {
        type: 'suggestion',
        docs: {
          description:
            'Require a top-of-file summary comment and JSDoc comment on every exported class.',
        },
        schema: [],
      },
      create(context) {
        const isSpdxLine = (c) =>
          c.type === 'Line' &&
          (c.value.trim().startsWith('Copyright (C)') ||
            c.value.trim().startsWith('SPDX-License-Identifier:'));
        return {
          Program(node) {
            const firstStmt = node.body[0];
            if (!firstStmt) return;
            const leading = context.sourceCode.getCommentsBefore(firstStmt);
            const hasSummary = leading.some((c) => !isSpdxLine(c));
            if (!hasSummary) {
              context.report({
                node: firstStmt,
                message:
                  'Source modules must include a brief top-of-file summary comment after the SPDX header (see AGENTS.md).',
              });
            }
          },
          ExportNamedDeclaration(node) {
            if (node.declaration?.type !== 'ClassDeclaration') return;
            const firstDecorator = node.declaration.decorators?.[0];
            const anchor =
              firstDecorator && firstDecorator.range[0] < node.range[0] ? firstDecorator : node;
            const leading = context.sourceCode.getCommentsBefore(anchor);
            const hasDoc = leading.some((c) => !isSpdxLine(c));
            if (!hasDoc) {
              context.report({
                node: node.declaration.id ?? node.declaration,
                message:
                  'Exported classes must have a brief JSDoc comment directly above the class or its decorators (see AGENTS.md).',
              });
            }
          },
        };
      },
    },
  },
};

const UPWARD_IMPORT_PATTERN = {
  group: ['**/app/**', '**/docs/**', '**/tools/**', '../../*', '../../**'],
  message:
    'Workspace packages must never import upward from app/, docs/, tools/, or sibling packages via relative paths.',
};

const NODE_BUILTIN_PATTERN = {
  group: ['node:*'],
  message: 'Browser/zero-DOM packages must not import Node built-in modules (node:*).',
};

const SERVER_STACK_PATTERN = {
  group: [
    'zod',
    'zod/*',
    'hono',
    'hono/*',
    '@hono/*',
    'drizzle-orm',
    'drizzle-orm/*',
    'drizzle-kit',
  ],
  message:
    'Server stack libraries (zod, hono, drizzle-orm) are restricted to @stagemanifest/server.',
};

export default tseslint.config(
  {
    ignores: [
      '**/node_modules/**',
      '**/dist/**',
      '**/coverage/**',
      '**/playwright-report/**',
      '**/test-results/**',
      'app/public/**',
      'app/docs/**',
      'docs/tutorials/**',
    ],
  },

  js.configs.recommended,
  ...tseslint.configs.recommended,

  {
    plugins: {
      stagemanifest: stagemanifestPlugin,
    },
    languageOptions: {
      ecmaVersion: 2022,
      sourceType: 'module',
      globals: {
        ...globals.browser,
        ...globals.node,
        ...globals.es2022,
      },
    },
    rules: {
      eqeqeq: ['error', 'always', { null: 'ignore' }],
      'no-var': 'error',
      'prefer-const': 'error',
      '@typescript-eslint/no-unused-vars': [
        'error',
        {
          argsIgnorePattern: '^_',
          varsIgnorePattern: '^_',
          caughtErrorsIgnorePattern: '^_',
        },
      ],
      '@typescript-eslint/no-explicit-any': 'warn',
      '@typescript-eslint/no-non-null-assertion': 'off',
      'stagemanifest/no-host-context': 'error',
      'stagemanifest/no-utc-iso-date-slice': 'error',
    },
  },

  // SPDX header enforcement
  {
    files: [
      'packages/*/src/**/*.{ts,js}',
      'app/src/**/*.{ts,js}',
      'app/tests/**/*.ts',
      'docs/scripts/**/*.ts',
      'tools/**/*.{ts,mjs}',
      '**/*.config.{ts,js}',
    ],
    rules: {
      'stagemanifest/spdx-header': 'error',
    },
  },

  // Top-of-file summary & exported class JSDoc enforcement
  {
    files: ['packages/*/src/**/*.ts', 'app/src/**/*.ts'],
    ignores: ['**/*.test.ts', '**/*.d.ts', '**/index.ts'],
    rules: {
      'stagemanifest/require-doc-comments': 'error',
    },
  },

  // Module size cap: <= 500 non-blank, non-comment lines on source modules
  {
    files: ['packages/*/src/**/*.{ts,js}', 'app/src/**/*.{ts,js}'],
    ignores: ['**/*.test.ts', '**/*.d.ts', 'packages/snipeit-import/src/fixtures/**'],
    rules: {
      'max-lines': ['error', { max: 500, skipBlankLines: true, skipComments: true }],
    },
  },

  // Strict Package Dependency DAG
  {
    files: ['packages/core/src/**/*.ts'],
    rules: {
      'no-restricted-imports': [
        'error',
        {
          patterns: [
            {
              group: ['lit', 'lit/*'],
              message: '@stagemanifest/core must remain zero-DOM (no lit).',
            },
            {
              group: ['@stagemanifest/*'],
              message: '@stagemanifest/core must have zero workspace deps.',
            },
            NODE_BUILTIN_PATTERN,
            SERVER_STACK_PATTERN,
            UPWARD_IMPORT_PATTERN,
          ],
        },
      ],
    },
  },
  {
    files: ['packages/snipeit-import/src/**/*.ts'],
    rules: {
      'no-restricted-imports': [
        'error',
        {
          patterns: [
            {
              group: ['lit', 'lit/*'],
              message: '@stagemanifest/snipeit-import must remain zero-DOM.',
            },
            {
              group: [
                '@stagemanifest/state',
                '@stagemanifest/pwa',
                '@stagemanifest/server',
                '@stagemanifest/mcp',
                '@stagemanifest/ui',
              ],
              message: '@stagemanifest/snipeit-import may only depend on @stagemanifest/core.',
            },
            NODE_BUILTIN_PATTERN,
            SERVER_STACK_PATTERN,
            UPWARD_IMPORT_PATTERN,
          ],
        },
      ],
    },
  },
  {
    files: ['packages/state/src/**/*.ts'],
    rules: {
      'no-restricted-imports': [
        'error',
        {
          patterns: [
            { group: ['lit', 'lit/*'], message: '@stagemanifest/state must remain zero-DOM.' },
            {
              group: [
                '@stagemanifest/snipeit-import',
                '@stagemanifest/pwa',
                '@stagemanifest/server',
                '@stagemanifest/mcp',
                '@stagemanifest/ui',
              ],
              message: '@stagemanifest/state may only depend on @stagemanifest/core.',
            },
            NODE_BUILTIN_PATTERN,
            SERVER_STACK_PATTERN,
            UPWARD_IMPORT_PATTERN,
          ],
        },
      ],
    },
  },
  {
    files: ['packages/pwa/src/**/*.{ts,js}'],
    rules: {
      'no-restricted-imports': [
        'error',
        {
          patterns: [
            { group: ['lit', 'lit/*'], message: '@stagemanifest/pwa must have zero lit deps.' },
            {
              group: ['@stagemanifest/*'],
              message: '@stagemanifest/pwa must have zero workspace deps.',
            },
            SERVER_STACK_PATTERN,
            UPWARD_IMPORT_PATTERN,
          ],
        },
      ],
    },
  },
  {
    files: ['packages/server/src/**/*.ts'],
    rules: {
      'no-restricted-imports': [
        'error',
        {
          patterns: [
            { group: ['lit', 'lit/*'], message: '@stagemanifest/server is Node-only (no lit).' },
            {
              group: [
                '@stagemanifest/state',
                '@stagemanifest/pwa',
                '@stagemanifest/mcp',
                '@stagemanifest/ui',
              ],
              message: '@stagemanifest/server may only depend on core and snipeit-import.',
            },
            UPWARD_IMPORT_PATTERN,
          ],
        },
      ],
    },
  },
  {
    files: ['packages/mcp/src/**/*.ts'],
    rules: {
      'no-restricted-imports': [
        'error',
        {
          patterns: [
            { group: ['lit', 'lit/*'], message: '@stagemanifest/mcp is Node-only (no lit).' },
            {
              group: [
                '@stagemanifest/snipeit-import',
                '@stagemanifest/state',
                '@stagemanifest/pwa',
                '@stagemanifest/server',
                '@stagemanifest/ui',
              ],
              message: '@stagemanifest/mcp may only depend on @stagemanifest/core.',
            },
            UPWARD_IMPORT_PATTERN,
          ],
        },
      ],
    },
  },
  {
    files: ['packages/ui/src/**/*.ts'],
    rules: {
      'no-restricted-imports': [
        'error',
        {
          patterns: [
            {
              group: [
                '@stagemanifest/snipeit-import',
                '@stagemanifest/state',
                '@stagemanifest/pwa',
                '@stagemanifest/server',
                '@stagemanifest/mcp',
              ],
              message: '@stagemanifest/ui may only depend on lit and @stagemanifest/core.',
            },
            NODE_BUILTIN_PATTERN,
            SERVER_STACK_PATTERN,
            UPWARD_IMPORT_PATTERN,
          ],
        },
      ],
    },
  },
  {
    files: ['app/src/**/*.ts'],
    rules: {
      'no-restricted-imports': [
        'error',
        {
          patterns: [
            {
              group: [
                '@stagemanifest/snipeit-import',
                '@stagemanifest/server',
                '@stagemanifest/mcp',
              ],
              message: 'Browser app must never import Node-only or importer packages.',
            },
            NODE_BUILTIN_PATTERN,
            SERVER_STACK_PATTERN,
          ],
        },
      ],
    },
  },

  prettierConfig,
);
