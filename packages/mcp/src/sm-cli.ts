// Copyright (C) 2026 StageManifest Contributors
// SPDX-License-Identifier: MIT

/** Thin CLI (`sm-cli`) for scripting StageManifest via Bearer API tokens. */

import { loadMcpConfig, StageManifestBearerClient } from './client.js';

/** Executes a `sm-cli` invocation and prints JSON to stdout. */
export async function runSmCli(
  argv: readonly string[],
  client: StageManifestBearerClient = new StageManifestBearerClient(loadMcpConfig()),
): Promise<number> {
  const [group, cmd, arg] = argv;
  if (!group || group === '--help') {
    process.stdout.write(
      [
        'Usage: sm-cli <command>',
        '  models list [query]       List equipment models',
        '  models get <id>           Get model details',
        '  events list               List events',
        '  events readiness <id>     Compute event readiness report',
        '  rf                        Show wireless RF overview',
      ].join('\n') + '\n',
    );
    return 0;
  }

  let data: unknown;
  if (group === 'models' && cmd === 'list') {
    data = await client.searchModels(arg ? { q: arg } : {});
  } else if (group === 'models' && cmd === 'get' && arg) {
    data = await client.getModel(arg);
  } else if (group === 'events' && cmd === 'list') {
    data = await client.listEvents();
  } else if (group === 'events' && cmd === 'readiness' && arg) {
    data = await client.getEventReadiness(arg);
  } else if (group === 'rf') {
    data = await client.getRfOverview();
  } else {
    process.stderr.write(`Unknown sm-cli command: ${argv.join(' ')}\n`);
    return 1;
  }

  process.stdout.write(JSON.stringify(data, null, 2) + '\n');
  return 0;
}

const isMain =
  typeof process.argv[1] === 'string' &&
  (process.argv[1].endsWith('/sm-cli.ts') || process.argv[1].endsWith('/sm-cli.js'));

if (isMain) {
  void runSmCli(process.argv.slice(2)).then((code) => {
    if (code !== 0) process.exit(code);
  });
}
