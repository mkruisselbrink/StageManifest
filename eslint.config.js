// Copyright (C) 2026 StageManifest Contributors
// SPDX-License-Identifier: MIT

/** Root ESLint configuration built on `stagebus/eslint` with resolved-path DAG, lazy-load, and pure-element rules. */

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

const NODE_BUILTIN_BAN = {
  pattern: 'node:*',
  message: 'Browser/zero-DOM packages must not import Node built-in modules (node:*).',
};

const LIT_BANS = [
  { pattern: 'lit', message: 'Zero-DOM/Node packages must not import lit.' },
  { pattern: 'lit/*', message: 'Zero-DOM/Node packages must not import lit/*.' },
];

const SERVER_STACK_BANS = [
  'zod',
  'zod/*',
  'hono',
  'hono/*',
  '@hono/*',
  'drizzle-orm',
  'drizzle-orm/*',
  'drizzle-kit',
  'drizzle-kit/*',
].map((pattern) => ({
  pattern,
  message:
    'Server stack libraries (zod, hono, drizzle-orm) are restricted to @stagemanifest/server.',
}));

const withSubpathTwins = (packages, message) =>
  packages.flatMap((pkg) => [
    { pattern: pkg, message },
    { pattern: `${pkg}/*`, message },
  ]);

const STAGEBUS_BARREL_BANS = [
  {
    pattern: 'stagebus/ui',
    message:
      "Do not import the bare 'stagebus/ui' barrel; import scoped subpaths (stagebus/ui/* or stagebus/define/*).",
  },
  {
    pattern: 'stagebus/ui/all',
    message:
      "Do not import 'stagebus/ui/all'; import scoped subpaths (stagebus/ui/* or stagebus/define/*).",
  },
  {
    pattern: 'stagebus/audio-ui',
    message:
      "Do not import the bare 'stagebus/audio-ui' barrel; import scoped subpaths (stagebus/audio-ui/* or stagebus/define/*).",
  },
  {
    pattern: 'stagebus/audio-ui/all',
    message:
      "Do not import 'stagebus/audio-ui/all'; import scoped subpaths (stagebus/audio-ui/* or stagebus/define/*).",
  },
];

const STAGEBUS_UI_SUBPATH_BANS = [
  ...STAGEBUS_BARREL_BANS,
  {
    pattern: 'stagebus/ui/*',
    message: 'Zero-DOM packages must not import stagebus/ui/*.',
  },
  {
    pattern: 'stagebus/define/*',
    message: 'Zero-DOM packages must not import stagebus/define/*.',
  },
  {
    pattern: 'stagebus/audio-ui/*',
    message: 'Zero-DOM packages must not import stagebus/audio-ui/*.',
  },
];

const WORKSPACE_OUTSIDE_BANS = [
  {
    prefix: 'app/',
    message: 'Workspace packages must never import from app/.',
  },
  {
    prefix: 'docs/',
    message: 'Workspace packages must never import from docs/.',
  },
  {
    prefix: 'tools/',
    message: 'Workspace packages must never import from tools/.',
  },
];

const OTHER_PACKAGES_FOR = (allowedPackages) => {
  const allPackages = [
    'packages/core/',
    'packages/snipeit-import/',
    'packages/state/',
    'packages/pwa/',
    'packages/server/',
    'packages/mcp/',
    'packages/ui/',
  ];
  return [
    ...WORKSPACE_OUTSIDE_BANS,
    ...allPackages
      .filter((pkg) => !allowedPackages.includes(pkg))
      .map((prefix) => ({
        prefix,
        message: `Relative cross-package import into '${prefix}' is forbidden; use package exports allowed by the DAG.`,
      })),
  ];
};

export default createSbusEslintConfig({
  rootDir: import.meta.dirname,
  js,
  tseslint,
  globals,
  prettierConfig,
  extraIgnores: ['app/public/**', 'app/docs/**', 'docs/tutorials/**'],
  spdxFiles: [
    'packages/*/src/**/*.{ts,js}',
    'packages/server/tests/**/*.ts',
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
  boundaries: [
    {
      from: ['packages/core/src/'],
      disallowPackages: [
        ...LIT_BANS,
        ...STAGEBUS_UI_SUBPATH_BANS,
        {
          pattern: '@stagemanifest/*',
          message: '@stagemanifest/core must have zero workspace deps.',
        },
        NODE_BUILTIN_BAN,
        ...SERVER_STACK_BANS,
      ],
      disallowResolved: OTHER_PACKAGES_FOR(['packages/core/']),
    },
    {
      from: ['packages/snipeit-import/src/'],
      disallowPackages: [
        ...LIT_BANS,
        ...STAGEBUS_UI_SUBPATH_BANS,
        ...withSubpathTwins(
          [
            '@stagemanifest/state',
            '@stagemanifest/pwa',
            '@stagemanifest/server',
            '@stagemanifest/mcp',
            '@stagemanifest/ui',
          ],
          '@stagemanifest/snipeit-import may only depend on @stagemanifest/core.',
        ),
        NODE_BUILTIN_BAN,
        ...SERVER_STACK_BANS,
      ],
      disallowResolved: OTHER_PACKAGES_FOR(['packages/snipeit-import/', 'packages/core/']),
    },
    {
      from: ['packages/state/src/'],
      disallowPackages: [
        ...LIT_BANS,
        ...STAGEBUS_UI_SUBPATH_BANS,
        ...withSubpathTwins(
          [
            '@stagemanifest/snipeit-import',
            '@stagemanifest/pwa',
            '@stagemanifest/server',
            '@stagemanifest/mcp',
            '@stagemanifest/ui',
          ],
          '@stagemanifest/state may only depend on @stagemanifest/core.',
        ),
        NODE_BUILTIN_BAN,
        ...SERVER_STACK_BANS,
      ],
      disallowResolved: OTHER_PACKAGES_FOR(['packages/state/', 'packages/core/']),
    },
    {
      from: ['packages/pwa/src/'],
      disallowPackages: [
        ...LIT_BANS,
        ...STAGEBUS_UI_SUBPATH_BANS,
        {
          pattern: '@stagemanifest/*',
          message: '@stagemanifest/pwa must have zero workspace deps.',
        },
        ...SERVER_STACK_BANS,
      ],
      disallowResolved: OTHER_PACKAGES_FOR(['packages/pwa/']),
    },
    {
      from: ['packages/server/src/', 'packages/server/tests/'],
      disallowPackages: [
        ...LIT_BANS,
        ...STAGEBUS_UI_SUBPATH_BANS,
        ...withSubpathTwins(
          ['@stagemanifest/state', '@stagemanifest/pwa', '@stagemanifest/mcp', '@stagemanifest/ui'],
          '@stagemanifest/server may only depend on core and snipeit-import.',
        ),
      ],
      disallowResolved: OTHER_PACKAGES_FOR([
        'packages/server/',
        'packages/core/',
        'packages/snipeit-import/',
      ]),
    },
    {
      from: ['packages/mcp/src/'],
      disallowPackages: [
        ...LIT_BANS,
        ...STAGEBUS_UI_SUBPATH_BANS,
        ...withSubpathTwins(
          [
            '@stagemanifest/snipeit-import',
            '@stagemanifest/state',
            '@stagemanifest/pwa',
            '@stagemanifest/server',
            '@stagemanifest/ui',
          ],
          '@stagemanifest/mcp may only depend on @stagemanifest/core.',
        ),
      ],
      disallowResolved: OTHER_PACKAGES_FOR(['packages/mcp/', 'packages/core/']),
    },
    {
      from: ['packages/ui/src/'],
      disallowPackages: [
        ...STAGEBUS_BARREL_BANS,
        ...withSubpathTwins(
          [
            '@stagemanifest/snipeit-import',
            '@stagemanifest/state',
            '@stagemanifest/pwa',
            '@stagemanifest/server',
            '@stagemanifest/mcp',
          ],
          '@stagemanifest/ui may only depend on lit, stagebus, and @stagemanifest/core.',
        ),
        NODE_BUILTIN_BAN,
        ...SERVER_STACK_BANS,
      ],
      disallowResolved: OTHER_PACKAGES_FOR(['packages/ui/', 'packages/core/']),
    },
    {
      from: ['packages/ui/src/'],
      exceptFrom: ['packages/ui/src/define/**', '**/*.test.ts'],
      disallowResolved: [
        {
          prefix: 'packages/ui/src/define/',
          message:
            'Pure UI modules must not import side-effectful packages/ui/src/define/* registration wrappers.',
        },
      ],
    },
    {
      from: ['app/src/'],
      disallowPackages: [
        ...withSubpathTwins(
          ['@stagemanifest/snipeit-import', '@stagemanifest/server', '@stagemanifest/mcp'],
          'Browser app must never import Node-only or importer packages.',
        ),
        {
          pattern: '@stagemanifest/ui',
          message:
            "Do not import the bare '@stagemanifest/ui' barrel in app/; import '@stagemanifest/ui/define/*', '@stagemanifest/ui/styles', or '@stagemanifest/ui/acoustics'.",
        },
        ...STAGEBUS_BARREL_BANS,
        NODE_BUILTIN_BAN,
        ...SERVER_STACK_BANS,
      ],
      disallowResolved: [
        { prefix: 'docs/', message: 'Browser app must never import from docs/.' },
        { prefix: 'tools/', message: 'Browser app must never import from tools/.' },
        {
          prefix: 'packages/',
          message:
            'Browser app must import workspace packages via @stagemanifest/*, not relative paths.',
        },
      ],
    },
    {
      from: ['app/src/lib/'],
      disallowResolved: [
        {
          prefix: 'app/src/features/',
          message: 'app/src/lib must stay pure and independent of features/.',
        },
        {
          prefix: 'app/src/shared/',
          message: 'app/src/lib must stay pure and independent of shared/.',
        },
        {
          prefix: 'app/src/shell/',
          message: 'app/src/lib must stay pure and independent of shell/.',
        },
        {
          prefix: 'app/src/routing/',
          message: 'app/src/lib must stay pure and independent of routing/.',
        },
      ],
    },
    {
      from: ['app/src/routing/'],
      exceptFrom: ['app/src/routing/routes.ts'],
      disallowResolved: [
        {
          prefix: 'app/src/features/',
          message:
            'app/src/routing must not import from features/ outside the lazy routes.ts table.',
        },
        {
          prefix: 'app/src/shell/',
          message: 'app/src/routing must not import from shell/.',
        },
      ],
    },
    {
      from: ['app/src/routing/routes.ts'],
      disallowResolved: [
        {
          prefix: 'app/src/shell/',
          message: 'app/src/routing/routes.ts must not import from shell/.',
        },
      ],
    },
    {
      from: ['app/src/shared/'],
      disallowResolved: [
        {
          prefix: 'app/src/features/',
          message: 'app/src/shared must not import from features/.',
        },
        {
          prefix: 'app/src/shell/',
          message: 'app/src/shared must not import from shell/.',
        },
      ],
    },
    {
      from: ['app/src/features/'],
      disallowResolved: [
        {
          prefix: 'app/src/shell/',
          message: 'Feature modules must not import from shell/.',
        },
      ],
      isolateSiblings: {
        root: 'app/src/features',
        message:
          'Feature folders are isolated: a feature may only import from itself, shared/, lib/, and routing/.',
      },
    },
    {
      from: ['app/src/features/events/*.ts'],
      disallowResolved: [
        {
          prefix: 'app/src/features/events/patch/',
          message: 'Root events/ modules must not statically import patch/; use event-lazy.ts.',
        },
        {
          prefix: 'app/src/features/events/stage-plot/',
          message:
            'Root events/ modules must not statically import stage-plot/; use event-lazy.ts.',
        },
        {
          prefix: 'app/src/features/events/pack/',
          message: 'Root events/ modules must not statically import pack/; use event-lazy.ts.',
        },
        {
          prefix: 'app/src/features/events/print/',
          message: 'Root events/ modules must not statically import print/; use event-lazy.ts.',
        },
      ],
    },
    {
      from: ['app/src/features/events/'],
      exceptFrom: [
        'app/src/features/events/detail/event-lazy.ts',
        'app/src/features/events/detail/sm-event-detail-view.ts',
        'app/src/features/events/pack/event-pack-planned.ts',
      ],
      isolateSiblings: {
        root: 'app/src/features/events',
        message:
          'Event subfolders (detail/, gear/, pack/, patch/, stage-plot/, print/) are isolated; lazy-load tabs and print via event-lazy.ts.',
      },
    },
    {
      from: ['app/src/features/events/detail/sm-event-detail-view.ts'],
      disallowResolved: [
        {
          prefix: 'app/src/features/events/patch/',
          message: 'Must not statically import patch/; use event-lazy.ts.',
        },
        {
          prefix: 'app/src/features/events/stage-plot/',
          message: 'Must not statically import stage-plot/; use event-lazy.ts.',
        },
        {
          prefix: 'app/src/features/events/pack/',
          message: 'Must not statically import pack/; use event-lazy.ts.',
        },
        {
          prefix: 'app/src/features/events/print/',
          message: 'Must not statically import print/; use event-lazy.ts.',
        },
      ],
    },
    {
      from: ['app/src/features/events/pack/event-pack-planned.ts'],
      disallowResolved: [
        {
          prefix: 'app/src/features/events/detail/',
          message: 'pack/ must not import detail/.',
        },
        {
          prefix: 'app/src/features/events/patch/',
          message: 'pack/ must not import patch/.',
        },
        {
          prefix: 'app/src/features/events/stage-plot/',
          message: 'pack/ must not import stage-plot/.',
        },
        {
          prefix: 'app/src/features/events/print/',
          message: 'pack/ must not import print/.',
        },
      ],
    },
  ],
  disallowDynamicImports: {
    files: ['packages/*/src/**/*.ts', 'app/src/**/*.ts'],
    allowFiles: [
      'app/src/main.ts',
      'app/src/routing/routes.ts',
      'app/src/features/events/detail/event-lazy.ts',
      'app/src/shell/sm-app.ts',
      'app/src/features/models/model-charts-card.ts',
    ],
  },
  noDomGlobals: {
    files: [
      'packages/core/src/**/*.ts',
      'packages/state/src/**/*.ts',
      'packages/snipeit-import/src/**/*.ts',
      'packages/server/src/**/*.ts',
      'packages/mcp/src/**/*.ts',
    ],
    workerFiles: ['packages/pwa/src/sw*.ts'],
    ignores: ['**/*.test.ts', '**/*.d.ts'],
  },
  pureElementFiles: {
    files: ['packages/ui/src/**/*.ts'],
    ignores: ['packages/ui/src/define/**', '**/*.test.ts', '**/*.d.ts', '**/*.css.ts'],
  },
  bannedFilenamePatterns: {
    files: ['packages/*/src/**/*.ts', 'app/src/**/*.ts'],
  },
  extraConfigs: [
    {
      plugins: {
        stagemanifest: stagemanifestPlugin,
      },
      rules: {
        'stagemanifest/no-utc-iso-date-slice': 'error',
      },
    },
  ],
});
