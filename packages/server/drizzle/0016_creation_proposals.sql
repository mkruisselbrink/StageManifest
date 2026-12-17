-- AI/MCP Creation Proposals: New Models, New Serialized Units, and Bulk Stock Additions
CREATE TABLE IF NOT EXISTS `model_creation_proposals` (
  `id` text PRIMARY KEY NOT NULL,
  `name` text NOT NULL,
  `model_number` text,
  `category_id` text NOT NULL REFERENCES `categories`(`id`) ON DELETE restrict,
  `manufacturer_id` text REFERENCES `manufacturers`(`id`) ON DELETE set null,
  `manufacturer_name` text,
  `tracking_mode` text DEFAULT 'serialized' NOT NULL,
  `is_container` integer DEFAULT 0 NOT NULL,
  `weight_grams` integer,
  `default_replacement_cost_cents` integer,
  `specs_json` text DEFAULT '{"schemaVersion":1,"custom":{}}' NOT NULL,
  `ports_json` text DEFAULT '{"schemaVersion":1,"items":[]}' NOT NULL,
  `requirements_json` text DEFAULT '{"schemaVersion":1,"items":[]}' NOT NULL,
  `provides_json` text DEFAULT '{"schemaVersion":1,"items":[]}' NOT NULL,
  `provides_internally_json` text DEFAULT '{"schemaVersion":1,"items":[]}' NOT NULL,
  `notes` text DEFAULT '' NOT NULL,
  `source_summary` text DEFAULT '' NOT NULL,
  `created_by_token_id` text REFERENCES `api_tokens`(`id`) ON DELETE set null,
  `status` text DEFAULT 'pending' NOT NULL,
  `created_model_id` text REFERENCES `item_models`(`id`) ON DELETE set null,
  `created_at` text NOT NULL,
  `reviewed_at` text,
  CONSTRAINT `chk_mcp_tracking` CHECK (tracking_mode IN ('serialized', 'bulk', 'consumable')),
  CONSTRAINT `chk_mcp_container` CHECK (is_container IN (0, 1)),
  CONSTRAINT `chk_mcp_weight` CHECK (weight_grams IS NULL OR weight_grams >= 0),
  CONSTRAINT `chk_mcp_cost` CHECK (default_replacement_cost_cents IS NULL OR default_replacement_cost_cents >= 0),
  CONSTRAINT `chk_mcp_status` CHECK (status IN ('pending', 'approved', 'rejected'))
);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS `idx_mcp_status` ON `model_creation_proposals` (`status`);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS `model_creation_proposal_attachments` (
  `id` text PRIMARY KEY NOT NULL,
  `proposal_id` text NOT NULL REFERENCES `model_creation_proposals`(`id`) ON DELETE cascade,
  `kind` text NOT NULL,
  `filename` text NOT NULL,
  `mime_type` text NOT NULL,
  `byte_size` integer NOT NULL,
  `sha256` text NOT NULL,
  `storage_path` text NOT NULL,
  `source_url` text,
  `metadata_json` text DEFAULT '{}' NOT NULL,
  `created_at` text NOT NULL,
  CONSTRAINT `chk_mcpa_kind` CHECK (kind IN ('manual_pdf', 'datasheet_pdf', 'photo', 'frequency_response_chart', 'polar_pattern_chart', 'gll_data', 'wss_speaker', 'other')),
  CONSTRAINT `chk_mcpa_byte_size` CHECK (byte_size >= 0)
);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS `idx_mcpa_proposal` ON `model_creation_proposal_attachments` (`proposal_id`);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS `idx_mcpa_sha256` ON `model_creation_proposal_attachments` (`sha256`);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS `unit_creation_proposals` (
  `id` text PRIMARY KEY NOT NULL,
  `model_id` text REFERENCES `item_models`(`id`) ON DELETE cascade,
  `model_creation_proposal_id` text REFERENCES `model_creation_proposals`(`id`) ON DELETE cascade,
  `quantity` integer DEFAULT 1 NOT NULL,
  `asset_tag` text,
  `name` text,
  `serial` text,
  `status` text DEFAULT 'available' NOT NULL,
  `home_location_id` text REFERENCES `locations`(`id`) ON DELETE set null,
  `parent_unit_id` text REFERENCES `asset_units`(`id`) ON DELETE set null,
  `mount_kind` text,
  `weight_grams_override` integer,
  `spec_overrides_json` text DEFAULT '{"schemaVersion":1,"custom":{}}' NOT NULL,
  `purchase_date` text,
  `purchase_cost_cents` integer,
  `supplier_id` text REFERENCES `suppliers`(`id`) ON DELETE set null,
  `supplier_name` text,
  `order_number` text,
  `warranty_months` integer,
  `notes` text DEFAULT '' NOT NULL,
  `source_summary` text DEFAULT '' NOT NULL,
  `created_by_token_id` text REFERENCES `api_tokens`(`id`) ON DELETE set null,
  `proposal_status` text DEFAULT 'pending' NOT NULL,
  `created_unit_ids_json` text DEFAULT '[]' NOT NULL,
  `created_at` text NOT NULL,
  `reviewed_at` text,
  CONSTRAINT `chk_ucp_model_xor` CHECK ((model_id IS NOT NULL) != (model_creation_proposal_id IS NOT NULL)),
  CONSTRAINT `chk_ucp_qty` CHECK (quantity >= 1),
  CONSTRAINT `chk_ucp_unit_status` CHECK (status IN ('available', 'needs_repair', 'missing', 'retired')),
  CONSTRAINT `chk_ucp_mount` CHECK (mount_kind IS NULL OR mount_kind IN ('mounted', 'stored', 'attached')),
  CONSTRAINT `chk_ucp_parent_mount_pair` CHECK ((parent_unit_id IS NULL) = (mount_kind IS NULL)),
  CONSTRAINT `chk_ucp_cost` CHECK (purchase_cost_cents IS NULL OR purchase_cost_cents >= 0),
  CONSTRAINT `chk_ucp_warranty` CHECK (warranty_months IS NULL OR warranty_months >= 0),
  CONSTRAINT `chk_ucp_status` CHECK (proposal_status IN ('pending', 'approved', 'rejected'))
);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS `idx_ucp_status` ON `unit_creation_proposals` (`proposal_status`);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS `idx_ucp_model_prop` ON `unit_creation_proposals` (`model_creation_proposal_id`);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS `unit_creation_proposal_attachments` (
  `id` text PRIMARY KEY NOT NULL,
  `proposal_id` text NOT NULL REFERENCES `unit_creation_proposals`(`id`) ON DELETE cascade,
  `kind` text NOT NULL,
  `filename` text NOT NULL,
  `mime_type` text NOT NULL,
  `byte_size` integer NOT NULL,
  `sha256` text NOT NULL,
  `storage_path` text NOT NULL,
  `source_url` text,
  `metadata_json` text DEFAULT '{}' NOT NULL,
  `created_at` text NOT NULL,
  CONSTRAINT `chk_ucpa_kind` CHECK (kind IN ('manual_pdf', 'datasheet_pdf', 'photo', 'frequency_response_chart', 'polar_pattern_chart', 'gll_data', 'wss_speaker', 'receipt', 'other')),
  CONSTRAINT `chk_ucpa_byte_size` CHECK (byte_size >= 0)
);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS `idx_ucpa_proposal` ON `unit_creation_proposal_attachments` (`proposal_id`);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS `idx_ucpa_sha256` ON `unit_creation_proposal_attachments` (`sha256`);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS `bulk_stock_proposals` (
  `id` text PRIMARY KEY NOT NULL,
  `model_id` text REFERENCES `item_models`(`id`) ON DELETE cascade,
  `model_creation_proposal_id` text REFERENCES `model_creation_proposals`(`id`) ON DELETE cascade,
  `mode` text DEFAULT 'add' NOT NULL,
  `quantity` integer NOT NULL,
  `location_id` text REFERENCES `locations`(`id`) ON DELETE set null,
  `container_unit_id` text REFERENCES `asset_units`(`id`) ON DELETE set null,
  `notes` text DEFAULT '' NOT NULL,
  `source_summary` text DEFAULT '' NOT NULL,
  `created_by_token_id` text REFERENCES `api_tokens`(`id`) ON DELETE set null,
  `status` text DEFAULT 'pending' NOT NULL,
  `created_bulk_stock_id` text REFERENCES `bulk_stock`(`id`) ON DELETE set null,
  `created_at` text NOT NULL,
  `reviewed_at` text,
  CONSTRAINT `chk_bsp_model_xor` CHECK ((model_id IS NOT NULL) != (model_creation_proposal_id IS NOT NULL)),
  CONSTRAINT `chk_bsp_mode` CHECK (mode IN ('add', 'set')),
  CONSTRAINT `chk_bsp_qty` CHECK (quantity >= 0),
  CONSTRAINT `chk_bsp_loc_xor` CHECK (NOT (location_id IS NOT NULL AND container_unit_id IS NOT NULL)),
  CONSTRAINT `chk_bsp_status` CHECK (status IN ('pending', 'approved', 'rejected'))
);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS `idx_bsp_status` ON `bulk_stock_proposals` (`status`);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS `idx_bsp_model_prop` ON `bulk_stock_proposals` (`model_creation_proposal_id`);
