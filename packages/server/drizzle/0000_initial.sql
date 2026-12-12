CREATE TABLE `api_tokens` (
	`id` text PRIMARY KEY NOT NULL,
	`user_id` text NOT NULL,
	`name` text NOT NULL,
	`token_prefix` text NOT NULL,
	`token_hash` text NOT NULL,
	`scopes_json` text NOT NULL,
	`last_used_at` text,
	`expires_at` text,
	`revoked_at` text,
	`created_at` text NOT NULL,
	FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE UNIQUE INDEX `api_tokens_token_hash_unique` ON `api_tokens` (`token_hash`);--> statement-breakpoint
CREATE INDEX `idx_api_tokens_user` ON `api_tokens` (`user_id`);--> statement-breakpoint
CREATE TABLE `asset_units` (
	`id` text PRIMARY KEY NOT NULL,
	`model_id` text NOT NULL,
	`asset_tag` text NOT NULL,
	`name` text,
	`serial` text,
	`order_number` text,
	`parent_unit_id` text,
	`mount_kind` text,
	`home_location_id` text,
	`purchase_cost_cents` integer,
	`purchase_date` text,
	`supplier_id` text,
	`warranty_months` integer,
	`weight_grams_override` integer,
	`spec_overrides_json` text DEFAULT '{"schemaVersion":1,"custom":{}}' NOT NULL,
	`status` text DEFAULT 'available' NOT NULL,
	`notes` text DEFAULT '' NOT NULL,
	`created_at` text NOT NULL,
	`updated_at` text NOT NULL,
	FOREIGN KEY (`model_id`) REFERENCES `item_models`(`id`) ON UPDATE no action ON DELETE restrict,
	FOREIGN KEY (`parent_unit_id`) REFERENCES `asset_units`(`id`) ON UPDATE no action ON DELETE restrict,
	FOREIGN KEY (`home_location_id`) REFERENCES `locations`(`id`) ON UPDATE no action ON DELETE restrict,
	FOREIGN KEY (`supplier_id`) REFERENCES `suppliers`(`id`) ON UPDATE no action ON DELETE restrict,
	CONSTRAINT "chk_units_mount_kind" CHECK(mount_kind IS NULL OR mount_kind IN ('mounted', 'stored', 'attached')),
	CONSTRAINT "chk_units_purchase_cost" CHECK(purchase_cost_cents IS NULL OR purchase_cost_cents >= 0),
	CONSTRAINT "chk_units_warranty" CHECK(warranty_months IS NULL OR warranty_months >= 0),
	CONSTRAINT "chk_units_weight_override" CHECK(weight_grams_override IS NULL OR weight_grams_override >= 0),
	CONSTRAINT "chk_units_status" CHECK(status IN ('available', 'needs_repair', 'missing', 'retired')),
	CONSTRAINT "chk_units_parent_mount_pair" CHECK((parent_unit_id IS NULL) = (mount_kind IS NULL))
);
--> statement-breakpoint
CREATE UNIQUE INDEX `asset_units_asset_tag_unique` ON `asset_units` (`asset_tag`);--> statement-breakpoint
CREATE INDEX `idx_units_model` ON `asset_units` (`model_id`);--> statement-breakpoint
CREATE INDEX `idx_units_parent` ON `asset_units` (`parent_unit_id`);--> statement-breakpoint
CREATE INDEX `idx_units_location` ON `asset_units` (`home_location_id`);--> statement-breakpoint
CREATE INDEX `idx_units_status` ON `asset_units` (`status`);--> statement-breakpoint
CREATE TABLE `attachments` (
	`id` text PRIMARY KEY NOT NULL,
	`entity_type` text NOT NULL,
	`entity_id` text NOT NULL,
	`kind` text NOT NULL,
	`filename` text NOT NULL,
	`mime_type` text NOT NULL,
	`byte_size` integer NOT NULL,
	`sha256` text NOT NULL,
	`storage_path` text NOT NULL,
	`source_url` text,
	`metadata_json` text DEFAULT '{}' NOT NULL,
	`created_at` text NOT NULL,
	CONSTRAINT "chk_attachments_entity_type" CHECK(entity_type IN ('model', 'unit', 'event', 'import')),
	CONSTRAINT "chk_attachments_kind" CHECK(kind IN ('photo', 'manual_pdf', 'datasheet_pdf', 'wss_speaker', 'wss_project', 'receipt', 'import_dump', 'other')),
	CONSTRAINT "chk_attachments_byte_size" CHECK(byte_size >= 0)
);
--> statement-breakpoint
CREATE INDEX `idx_attachments_entity` ON `attachments` (`entity_type`,`entity_id`,`kind`);--> statement-breakpoint
CREATE INDEX `idx_attachments_sha256` ON `attachments` (`sha256`);--> statement-breakpoint
CREATE TABLE `bulk_stock` (
	`id` text PRIMARY KEY NOT NULL,
	`model_id` text NOT NULL,
	`location_id` text,
	`container_unit_id` text,
	`quantity` integer NOT NULL,
	`notes` text DEFAULT '' NOT NULL,
	`updated_at` text NOT NULL,
	FOREIGN KEY (`model_id`) REFERENCES `item_models`(`id`) ON UPDATE no action ON DELETE restrict,
	FOREIGN KEY (`location_id`) REFERENCES `locations`(`id`) ON UPDATE no action ON DELETE restrict,
	FOREIGN KEY (`container_unit_id`) REFERENCES `asset_units`(`id`) ON UPDATE no action ON DELETE restrict,
	CONSTRAINT "chk_bulk_stock_qty" CHECK(quantity >= 0),
	CONSTRAINT "chk_bulk_stock_xor" CHECK(NOT (location_id IS NOT NULL AND container_unit_id IS NOT NULL))
);
--> statement-breakpoint
CREATE UNIQUE INDEX `idx_bulk_model_loc` ON `bulk_stock` (`model_id`,`location_id`) WHERE location_id IS NOT NULL;--> statement-breakpoint
CREATE UNIQUE INDEX `idx_bulk_model_container` ON `bulk_stock` (`model_id`,`container_unit_id`) WHERE container_unit_id IS NOT NULL;--> statement-breakpoint
CREATE UNIQUE INDEX `idx_bulk_model_unassigned` ON `bulk_stock` (`model_id`) WHERE location_id IS NULL AND container_unit_id IS NULL;--> statement-breakpoint
CREATE TABLE `categories` (
	`id` text PRIMARY KEY NOT NULL,
	`slug` text NOT NULL,
	`name` text NOT NULL,
	`spec_schema_key` text,
	`default_tracking_mode` text DEFAULT 'serialized' NOT NULL,
	`sort_order` integer DEFAULT 0 NOT NULL,
	CONSTRAINT "chk_categories_tracking" CHECK(default_tracking_mode IN ('serialized', 'bulk', 'consumable'))
);
--> statement-breakpoint
CREATE UNIQUE INDEX `categories_slug_unique` ON `categories` (`slug`);--> statement-breakpoint
CREATE TABLE `connector_types` (
	`id` text PRIMARY KEY NOT NULL,
	`label` text NOT NULL,
	`family` text DEFAULT 'Other' NOT NULL,
	`gender` text NOT NULL,
	`mates_with_json` text DEFAULT '[]' NOT NULL,
	`warn_mates_with_json` text DEFAULT '[]' NOT NULL,
	`sort_order` integer DEFAULT 0 NOT NULL,
	`is_builtin` integer DEFAULT false NOT NULL,
	CONSTRAINT "chk_connector_types_gender" CHECK(gender IN ('male', 'female')),
	CONSTRAINT "chk_connector_types_builtin" CHECK(is_builtin IN (0, 1))
);
--> statement-breakpoint
CREATE TABLE `item_models` (
	`id` text PRIMARY KEY NOT NULL,
	`slug` text NOT NULL,
	`name` text NOT NULL,
	`model_number` text,
	`manufacturer_id` text,
	`category_id` text NOT NULL,
	`tracking_mode` text NOT NULL,
	`is_container` integer DEFAULT false NOT NULL,
	`is_public` integer DEFAULT false NOT NULL,
	`default_replacement_cost_cents` integer,
	`weight_grams` integer,
	`image_attachment_id` text,
	`wss_builtin_speaker_id` text,
	`specs_json` text DEFAULT '{"schemaVersion":1,"custom":{}}' NOT NULL,
	`ports_json` text DEFAULT '{"schemaVersion":1,"items":[]}' NOT NULL,
	`requirements_json` text DEFAULT '{"schemaVersion":1,"items":[]}' NOT NULL,
	`provides_json` text DEFAULT '{"schemaVersion":1,"items":[]}' NOT NULL,
	`provides_internally_json` text DEFAULT '{"schemaVersion":1,"items":[]}' NOT NULL,
	`enrichment_status` text DEFAULT 'unreviewed' NOT NULL,
	`archived_at` text,
	`notes` text DEFAULT '' NOT NULL,
	`created_at` text NOT NULL,
	`updated_at` text NOT NULL,
	FOREIGN KEY (`manufacturer_id`) REFERENCES `manufacturers`(`id`) ON UPDATE no action ON DELETE restrict,
	FOREIGN KEY (`category_id`) REFERENCES `categories`(`id`) ON UPDATE no action ON DELETE restrict,
	FOREIGN KEY (`image_attachment_id`) REFERENCES `attachments`(`id`) ON UPDATE no action ON DELETE set null,
	CONSTRAINT "chk_item_models_tracking" CHECK(tracking_mode IN ('serialized', 'bulk', 'consumable')),
	CONSTRAINT "chk_item_models_is_container" CHECK(is_container IN (0, 1)),
	CONSTRAINT "chk_item_models_is_public" CHECK(is_public IN (0, 1)),
	CONSTRAINT "chk_item_models_cost" CHECK(default_replacement_cost_cents IS NULL OR default_replacement_cost_cents >= 0),
	CONSTRAINT "chk_item_models_weight" CHECK(weight_grams IS NULL OR weight_grams >= 0),
	CONSTRAINT "chk_item_models_enrichment" CHECK(enrichment_status IN ('unreviewed', 'verified'))
);
--> statement-breakpoint
CREATE UNIQUE INDEX `item_models_slug_unique` ON `item_models` (`slug`);--> statement-breakpoint
CREATE INDEX `idx_models_category` ON `item_models` (`category_id`);--> statement-breakpoint
CREATE INDEX `idx_models_manufacturer` ON `item_models` (`manufacturer_id`);--> statement-breakpoint
CREATE INDEX `idx_models_tracking` ON `item_models` (`tracking_mode`);--> statement-breakpoint
CREATE INDEX `idx_models_enrichment` ON `item_models` (`enrichment_status`);--> statement-breakpoint
CREATE INDEX `idx_models_archived` ON `item_models` (`archived_at`);--> statement-breakpoint
CREATE TABLE `locations` (
	`id` text PRIMARY KEY NOT NULL,
	`name` text NOT NULL,
	`parent_location_id` text,
	`notes` text DEFAULT '' NOT NULL,
	`created_at` text NOT NULL,
	`updated_at` text NOT NULL,
	FOREIGN KEY (`parent_location_id`) REFERENCES `locations`(`id`) ON UPDATE no action ON DELETE restrict
);
--> statement-breakpoint
CREATE TABLE `manufacturers` (
	`id` text PRIMARY KEY NOT NULL,
	`slug` text NOT NULL,
	`name` text NOT NULL,
	`url` text,
	`notes` text DEFAULT '' NOT NULL,
	`created_at` text NOT NULL,
	`updated_at` text NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX `manufacturers_slug_unique` ON `manufacturers` (`slug`);--> statement-breakpoint
CREATE TABLE `sessions` (
	`id` text PRIMARY KEY NOT NULL,
	`user_id` text NOT NULL,
	`token_hash` text NOT NULL,
	`user_agent` text DEFAULT '' NOT NULL,
	`expires_at` text NOT NULL,
	`last_seen_at` text NOT NULL,
	`created_at` text NOT NULL,
	FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE UNIQUE INDEX `sessions_token_hash_unique` ON `sessions` (`token_hash`);--> statement-breakpoint
CREATE INDEX `idx_sessions_user` ON `sessions` (`user_id`);--> statement-breakpoint
CREATE TABLE `signal_types` (
	`id` text PRIMARY KEY NOT NULL,
	`label` text NOT NULL,
	`group_name` text DEFAULT 'Other' NOT NULL,
	`notes` text DEFAULT '' NOT NULL,
	`sort_order` integer DEFAULT 0 NOT NULL,
	`is_builtin` integer DEFAULT false NOT NULL,
	CONSTRAINT "chk_signal_types_builtin" CHECK(is_builtin IN (0, 1))
);
--> statement-breakpoint
CREATE TABLE `suppliers` (
	`id` text PRIMARY KEY NOT NULL,
	`name` text NOT NULL,
	`url` text,
	`contact_info` text DEFAULT '' NOT NULL,
	`notes` text DEFAULT '' NOT NULL,
	`created_at` text NOT NULL,
	`updated_at` text NOT NULL
);
--> statement-breakpoint
CREATE TABLE `users` (
	`id` text PRIMARY KEY NOT NULL,
	`email` text NOT NULL,
	`name` text NOT NULL,
	`password_hash` text NOT NULL,
	`role` text DEFAULT 'crew' NOT NULL,
	`disabled_at` text,
	`created_at` text NOT NULL,
	`updated_at` text NOT NULL,
	CONSTRAINT "chk_users_role" CHECK(role IN ('admin', 'crew'))
);
--> statement-breakpoint
CREATE UNIQUE INDEX `users_email_unique` ON `users` (`email`);--> statement-breakpoint
CREATE TABLE `activity_logs` (
	`id` text PRIMARY KEY NOT NULL,
	`entity_type` text NOT NULL,
	`entity_id` text NOT NULL,
	`action` text NOT NULL,
	`actor_user_id` text,
	`actor_token_id` text,
	`summary` text NOT NULL,
	`details_json` text DEFAULT '{}' NOT NULL,
	`sensitive_details_json` text,
	`created_at` text NOT NULL,
	FOREIGN KEY (`actor_user_id`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE set null,
	FOREIGN KEY (`actor_token_id`) REFERENCES `api_tokens`(`id`) ON UPDATE no action ON DELETE set null,
	CONSTRAINT "chk_activity_entity_type" CHECK(entity_type IN ('model', 'unit', 'event', 'kit', 'bulk_stock', 'import'))
);
--> statement-breakpoint
CREATE INDEX `idx_activity_entity` ON `activity_logs` (`entity_type`,`entity_id`,`created_at`);--> statement-breakpoint
CREATE TABLE `enrichment_proposals` (
	`id` text PRIMARY KEY NOT NULL,
	`model_id` text NOT NULL,
	`base_updated_at` text NOT NULL,
	`proposed_specs_json` text,
	`proposed_ports_json` text,
	`proposed_requirements_json` text,
	`proposed_provides_json` text,
	`proposed_provides_internally_json` text,
	`proposed_weight_grams` integer,
	`proposed_notes` text,
	`source_summary` text DEFAULT '' NOT NULL,
	`created_by_token_id` text,
	`status` text DEFAULT 'pending' NOT NULL,
	`created_at` text NOT NULL,
	`reviewed_at` text,
	FOREIGN KEY (`model_id`) REFERENCES `item_models`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`created_by_token_id`) REFERENCES `api_tokens`(`id`) ON UPDATE no action ON DELETE set null,
	CONSTRAINT "chk_proposals_status" CHECK(status IN ('pending', 'approved', 'rejected', 'superseded'))
);
--> statement-breakpoint
CREATE INDEX `idx_proposals_model_status` ON `enrichment_proposals` (`model_id`,`status`);--> statement-breakpoint
CREATE TABLE `event_container_overrides` (
	`id` text PRIMARY KEY NOT NULL,
	`event_id` text NOT NULL,
	`target_unit_id` text,
	`target_bulk_stock_id` text,
	`action` text NOT NULL,
	`replacement_unit_id` text,
	`reason` text DEFAULT '' NOT NULL,
	`created_at` text NOT NULL,
	FOREIGN KEY (`event_id`) REFERENCES `events`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`target_unit_id`) REFERENCES `asset_units`(`id`) ON UPDATE no action ON DELETE restrict,
	FOREIGN KEY (`target_bulk_stock_id`) REFERENCES `bulk_stock`(`id`) ON UPDATE no action ON DELETE restrict,
	FOREIGN KEY (`replacement_unit_id`) REFERENCES `asset_units`(`id`) ON UPDATE no action ON DELETE restrict,
	CONSTRAINT "chk_eco_action" CHECK(action IN ('exclude', 'swap')),
	CONSTRAINT "chk_eco_target_xor" CHECK((target_unit_id IS NOT NULL) != (target_bulk_stock_id IS NOT NULL)),
	CONSTRAINT "chk_eco_swap_requires_unit" CHECK(action != 'swap' OR (target_unit_id IS NOT NULL AND replacement_unit_id IS NOT NULL))
);
--> statement-breakpoint
CREATE UNIQUE INDEX `idx_eco_event_unit` ON `event_container_overrides` (`event_id`,`target_unit_id`) WHERE target_unit_id IS NOT NULL;--> statement-breakpoint
CREATE UNIQUE INDEX `idx_eco_event_bulk` ON `event_container_overrides` (`event_id`,`target_bulk_stock_id`) WHERE target_bulk_stock_id IS NOT NULL;--> statement-breakpoint
CREATE TABLE `event_items` (
	`id` text PRIMARY KEY NOT NULL,
	`event_id` text NOT NULL,
	`model_id` text NOT NULL,
	`quantity` integer NOT NULL,
	`packed_quantity` integer DEFAULT 0 NOT NULL,
	`returned_quantity` integer DEFAULT 0 NOT NULL,
	`pack_container_unit_id` text,
	`source` text DEFAULT 'manual' NOT NULL,
	`parent_event_item_id` text,
	`source_bulk_stock_id` text,
	`notes` text DEFAULT '' NOT NULL,
	`created_at` text NOT NULL,
	FOREIGN KEY (`event_id`) REFERENCES `events`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`model_id`) REFERENCES `item_models`(`id`) ON UPDATE no action ON DELETE restrict,
	FOREIGN KEY (`pack_container_unit_id`) REFERENCES `asset_units`(`id`) ON UPDATE no action ON DELETE set null,
	FOREIGN KEY (`parent_event_item_id`) REFERENCES `event_items`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`source_bulk_stock_id`) REFERENCES `bulk_stock`(`id`) ON UPDATE no action ON DELETE restrict,
	CONSTRAINT "chk_event_items_qty" CHECK(quantity >= 1),
	CONSTRAINT "chk_event_items_packed_qty" CHECK(packed_quantity >= 0),
	CONSTRAINT "chk_event_items_returned_qty" CHECK(returned_quantity >= 0),
	CONSTRAINT "chk_event_items_source" CHECK(source IN ('manual', 'requirement', 'wss_import', 'kit', 'container_child'))
);
--> statement-breakpoint
CREATE INDEX `idx_event_items_event` ON `event_items` (`event_id`);--> statement-breakpoint
CREATE TABLE `event_requirement_overrides` (
	`id` text PRIMARY KEY NOT NULL,
	`event_id` text NOT NULL,
	`requirement_kind` text NOT NULL,
	`waived_quantity` integer NOT NULL,
	`reason` text DEFAULT '' NOT NULL,
	FOREIGN KEY (`event_id`) REFERENCES `events`(`id`) ON UPDATE no action ON DELETE cascade,
	CONSTRAINT "chk_ero_waived_qty" CHECK(waived_quantity >= 0)
);
--> statement-breakpoint
CREATE UNIQUE INDEX `uq_ero_event_kind` ON `event_requirement_overrides` (`event_id`,`requirement_kind`);--> statement-breakpoint
CREATE TABLE `event_unit_assignments` (
	`id` text PRIMARY KEY NOT NULL,
	`event_id` text NOT NULL,
	`event_item_id` text NOT NULL,
	`unit_id` text NOT NULL,
	`binding_mode` text DEFAULT 'assigned' NOT NULL,
	`pack_container_unit_id` text,
	`override_blocking_issue` integer DEFAULT false NOT NULL,
	`packed_at` text,
	`returned_at` text,
	FOREIGN KEY (`event_id`) REFERENCES `events`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`event_item_id`) REFERENCES `event_items`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`unit_id`) REFERENCES `asset_units`(`id`) ON UPDATE no action ON DELETE restrict,
	FOREIGN KEY (`pack_container_unit_id`) REFERENCES `asset_units`(`id`) ON UPDATE no action ON DELETE set null,
	CONSTRAINT "chk_eua_binding_mode" CHECK(binding_mode IN ('pinned', 'assigned', 'container_child')),
	CONSTRAINT "chk_eua_override_flag" CHECK(override_blocking_issue IN (0, 1))
);
--> statement-breakpoint
CREATE INDEX `idx_eua_unit_event` ON `event_unit_assignments` (`unit_id`,`event_id`);--> statement-breakpoint
CREATE UNIQUE INDEX `uq_eua_event_unit` ON `event_unit_assignments` (`event_id`,`unit_id`);--> statement-breakpoint
CREATE TABLE `events` (
	`id` text PRIMARY KEY NOT NULL,
	`name` text NOT NULL,
	`event_kind` text DEFAULT 'gig' NOT NULL,
	`venue` text DEFAULT '' NOT NULL,
	`address` text DEFAULT '' NOT NULL,
	`client` text DEFAULT '' NOT NULL,
	`contact_name` text DEFAULT '' NOT NULL,
	`contact_phone` text DEFAULT '' NOT NULL,
	`start_at` text NOT NULL,
	`end_at` text NOT NULL,
	`load_out_at` text,
	`return_at` text,
	`status` text DEFAULT 'planned' NOT NULL,
	`packing_snapshot_at` text,
	`notes` text DEFAULT '' NOT NULL,
	`crew_notes` text DEFAULT '' NOT NULL,
	`created_at` text NOT NULL,
	`updated_at` text NOT NULL,
	CONSTRAINT "chk_events_kind" CHECK(event_kind IN ('gig', 'loan', 'repair')),
	CONSTRAINT "chk_events_status" CHECK(status IN ('planned', 'packing', 'packed', 'on_site', 'returned', 'cancelled')),
	CONSTRAINT "chk_events_end_after_start" CHECK(end_at >= start_at),
	CONSTRAINT "chk_events_load_out_before_start" CHECK(load_out_at IS NULL OR load_out_at <= start_at),
	CONSTRAINT "chk_events_return_after_end" CHECK(return_at IS NULL OR return_at >= end_at)
);
--> statement-breakpoint
CREATE INDEX `idx_events_status` ON `events` (`status`);--> statement-breakpoint
CREATE TABLE `external_refs` (
	`source` text NOT NULL,
	`external_entity` text NOT NULL,
	`external_id` text NOT NULL,
	`internal_entity` text NOT NULL,
	`internal_id` text NOT NULL,
	`metadata_json` text DEFAULT '{}' NOT NULL,
	PRIMARY KEY(`source`, `external_entity`, `external_id`)
);
--> statement-breakpoint
CREATE TABLE `import_runs` (
	`id` text PRIMARY KEY NOT NULL,
	`source` text NOT NULL,
	`filename` text NOT NULL,
	`summary_json` text NOT NULL,
	`raw_dump_attachment_id` text,
	`created_at` text NOT NULL,
	FOREIGN KEY (`raw_dump_attachment_id`) REFERENCES `attachments`(`id`) ON UPDATE no action ON DELETE set null
);
--> statement-breakpoint
CREATE TABLE `kit_items` (
	`id` text PRIMARY KEY NOT NULL,
	`kit_id` text NOT NULL,
	`model_id` text NOT NULL,
	`pinned_unit_id` text,
	`quantity` integer NOT NULL,
	`notes` text DEFAULT '' NOT NULL,
	FOREIGN KEY (`kit_id`) REFERENCES `kits`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`model_id`) REFERENCES `item_models`(`id`) ON UPDATE no action ON DELETE restrict,
	FOREIGN KEY (`pinned_unit_id`) REFERENCES `asset_units`(`id`) ON UPDATE no action ON DELETE restrict,
	CONSTRAINT "chk_kit_items_qty" CHECK(quantity >= 1),
	CONSTRAINT "chk_kit_items_pinned_qty" CHECK(pinned_unit_id IS NULL OR quantity = 1)
);
--> statement-breakpoint
CREATE INDEX `idx_kit_items_kit` ON `kit_items` (`kit_id`);--> statement-breakpoint
CREATE TABLE `kits` (
	`id` text PRIMARY KEY NOT NULL,
	`slug` text NOT NULL,
	`name` text NOT NULL,
	`description` text DEFAULT '' NOT NULL,
	`created_at` text NOT NULL,
	`updated_at` text NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX `kits_slug_unique` ON `kits` (`slug`);--> statement-breakpoint
CREATE TABLE `unit_issues` (
	`id` text PRIMARY KEY NOT NULL,
	`unit_id` text NOT NULL,
	`title` text NOT NULL,
	`description` text DEFAULT '' NOT NULL,
	`severity` text NOT NULL,
	`status` text DEFAULT 'open' NOT NULL,
	`reported_event_id` text,
	`created_at` text NOT NULL,
	`resolved_at` text,
	`resolution_notes` text DEFAULT '' NOT NULL,
	FOREIGN KEY (`unit_id`) REFERENCES `asset_units`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`reported_event_id`) REFERENCES `events`(`id`) ON UPDATE no action ON DELETE set null,
	CONSTRAINT "chk_unit_issues_severity" CHECK(severity IN ('info', 'warning', 'blocking')),
	CONSTRAINT "chk_unit_issues_status" CHECK(status IN ('open', 'resolved'))
);
--> statement-breakpoint
CREATE INDEX `idx_issues_unit_status` ON `unit_issues` (`unit_id`,`status`);