// Copyright (C) 2026 StageManifest Contributors
// SPDX-License-Identifier: MIT

/** Public entrypoint for `@stagemanifest/mcp`. */

export {
  loadAttachmentPayload,
  type LoadAttachmentInput,
  type LoadedAttachmentPayload,
} from './attachment-loader.js';
export {
  loadMcpConfig,
  StageManifestBearerClient,
  type CatalogTaxonomyResponse,
  type McpClientConfig,
} from './client.js';
export {
  createStageManifestMcpServer,
  STAGE_MANIFEST_MCP_TOOLS,
  type CreateMcpServerOptions,
} from './mcp-server.js';
export { runSmCli } from './sm-cli.js';
