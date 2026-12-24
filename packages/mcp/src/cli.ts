// Copyright (C) 2026 StageManifest Contributors
// SPDX-License-Identifier: MIT

/** Thin CLI (`sm-cli`) for scripting StageManifest via Bearer API tokens. */

import { loadMcpConfig, StageManifestBearerClient } from './client.js';

/** Executes a `sm-cli` invocation and prints JSON to stdout. */
export async function runSmCli(
  argv: readonly string[],
  client: StageManifestBearerClient = new StageManifestBearerClient(loadMcpConfig()),
): Promise<number> {
  const [group, cmd, ...rest] = argv;
  if (!group || group === '--help') {
    process.stdout.write(
      [
        'Usage: sm-cli <command>',
        '  models list [query] [--missing-manual]   List equipment models',
        '  models get <id>                          Get model details',
        '  taxonomy                                 Dump categories, manufacturers, signals, connectors, and spec schemas',
        '  events list                              List events',
        '  events readiness <id>                    Compute event readiness report',
        '  events stage-plot <id> [--include-svgs]  Fetch stage plot patch lists, circuits & summary',
        '  rf                                       Show wireless RF overview',
      ].join('\n') + '\n',
    );
    return 0;
  }

  let data: unknown;
  if (group === 'models' && cmd === 'list') {
    const missingManual = rest.includes('--missing-manual');
    const q = rest.find((a) => !a.startsWith('--'));
    data = await client.searchModels({
      ...(q ? { q } : {}),
      ...(missingManual ? { missingManual: true } : {}),
    });
  } else if (group === 'models' && cmd === 'get' && rest[0]) {
    data = await client.getModel(rest[0]);
  } else if (group === 'taxonomy') {
    data = await client.getTaxonomy();
  } else if (group === 'events' && cmd === 'list') {
    data = await client.listEvents();
  } else if (group === 'events' && cmd === 'readiness' && rest[0]) {
    data = await client.getEventReadiness(rest[0]);
  } else if (group === 'events' && cmd === 'stage-plot' && rest[0]) {
    data = await client.getEventStagePlot(rest[0], rest.includes('--include-svgs'));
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
  (process.argv[1].endsWith('/cli.ts') || process.argv[1].endsWith('/cli.js'));

if (isMain) {
  void runSmCli(process.argv.slice(2)).then((code) => {
    if (code !== 0) process.exit(code);
  });
}
