// Copyright (C) 2026 StageManifest Contributors
// SPDX-License-Identifier: MIT

/** Root ESLint configuration built on `stagebus/eslint` plus StageManifest date and DAG rules. */

import js from '@eslint/js';
import prettierConfig from 'eslint-config-prettier';
import globals from 'globals';
import { createSbusEslintConfig } from 'stagebus/eslint';
import tseslint from 'typescript-eslint';

const stagemanifestPlugin = {
  rules: {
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

export default createSbusEslintConfig({
  js,
  tseslint,
  globals,
  prettierConfig,
  extraIgnores: ['app/public/**', 'app/docs/**', 'docs/tutorials/**'],
  spdxFiles: [
    'packages/*/src/**/*.{ts,js}',
    'app/src/**/*.{ts,js}',
    'app/tests/**/*.ts',
    'docs/scripts/**/*.ts',
    'tools/**/*.{ts,mjs}',
    '**/*.config.{ts,js}',
  ],
  spdxLicense: 'MIT',
  spdxHolder: 'StageManifest Contributors',
  docCommentFiles: ['packages/*/src/**/*.ts', 'app/src/**/*.ts'],
  docCommentIgnores: ['**/*.test.ts', '**/*.d.ts', '**/index.ts'],
  docCommentScope: 'exported-classes',
  maxLines: {
    level: 'error',
    max: 500,
    skipBlankLines: true,
    skipComments: true,
    files: ['packages/*/src/**/*.{ts,js}', 'app/src/**/*.{ts,js}'],
    ignores: [
      '**/*.test.ts',
      '**/*.spec.ts',
      '**/*.d.ts',
      'packages/snipeit-import/src/fixtures/**',
    ],
  },
  consistentTypeImports: 'error',
  extraConfigs: [
    {
      plugins: {
        stagemanifest: stagemanifestPlugin,
      },
      rules: {
        'stagemanifest/no-utc-iso-date-slice': 'error',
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
    {
      files: ['app/src/lib/**/*.ts'],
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
              {
                group: [
                  '**/features/**',
                  '../features/**',
                  '**/shared/**',
                  '../shared/**',
                  '**/shell/**',
                  '../shell/**',
                ],
                message:
                  'app/src/lib must stay pure and independent of features, shared, and shell.',
              },
              NODE_BUILTIN_PATTERN,
              SERVER_STACK_PATTERN,
            ],
          },
        ],
      },
    },
    {
      files: ['app/src/shared/**/*.ts'],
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
              {
                group: ['**/features/**', '../features/**', '**/shell/**', '../shell/**'],
                message: 'app/src/shared must not import from features or shell.',
              },
              NODE_BUILTIN_PATTERN,
              SERVER_STACK_PATTERN,
            ],
          },
        ],
      },
    },
    ...[
      'auth',
      'share',
      'dashboard',
      'catalog',
      'models',
      'assets',
      'units',
      'bulk',
      'containers',
      'labels',
      'kits',
      'rf',
      'issues',
      'valuation',
      'events',
      'taxonomy',
      'enrichment',
      'settings',
    ].map((feature, _i, allFeatures) => {
      const otherFeatures = allFeatures.filter((f) => f !== feature);
      return {
        files: [`app/src/features/${feature}/**/*.ts`],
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
                {
                  group: [
                    '**/shell/**',
                    ...otherFeatures.flatMap((other) => [
                      `../${other}/**`,
                      `../../${other}/**`,
                      `**/features/${other}/**`,
                    ]),
                  ],
                  message: `Feature '${feature}' may only import from itself, shared/, lib/, and routing/ (never sibling features or shell/).`,
                },
                NODE_BUILTIN_PATTERN,
                SERVER_STACK_PATTERN,
              ],
            },
          ],
        },
      };
    }),
  ],
});
