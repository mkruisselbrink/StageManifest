// Copyright (C) 2026 StageManifest Contributors
// SPDX-License-Identifier: MIT

/** Public entrypoint for `@stagemanifest/mcp`. */

export { loadMcpConfig, StageManifestBearerClient, type McpClientConfig } from './client.js';
export { createStageManifestMcpServer, STAGE_MANIFEST_MCP_TOOLS } from './mcp-server.js';
export { runSmCli } from './sm-cli.js';
