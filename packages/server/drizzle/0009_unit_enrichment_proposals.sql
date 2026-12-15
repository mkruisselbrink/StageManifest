CREATE TABLE `unit_enrichment_proposal_attachments` (
	`id` text PRIMARY KEY NOT NULL,
	`proposal_id` text NOT NULL,
	`unit_id` text NOT NULL,
	`kind` text NOT NULL,
	`filename` text NOT NULL,
	`mime_type` text NOT NULL,
	`byte_size` integer NOT NULL,
	`sha256` text NOT NULL,
	`storage_path` text NOT NULL,
	`source_url` text,
	`metadata_json` text DEFAULT '{}' NOT NULL,
	`created_at` text NOT NULL,
	FOREIGN KEY (`proposal_id`) REFERENCES `unit_enrichment_proposals`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`unit_id`) REFERENCES `asset_units`(`id`) ON UPDATE no action ON DELETE cascade,
	CONSTRAINT "chk_uepa_kind" CHECK(kind IN ('manual_pdf', 'datasheet_pdf', 'photo', 'wss_speaker', 'other')),
	CONSTRAINT "chk_uepa_byte_size" CHECK(byte_size >= 0)
);
--> statement-breakpoint
CREATE INDEX `idx_uepa_proposal` ON `unit_enrichment_proposal_attachments` (`proposal_id`);--> statement-breakpoint
CREATE INDEX `idx_uepa_sha256` ON `unit_enrichment_proposal_attachments` (`sha256`);--> statement-breakpoint
CREATE TABLE `unit_enrichment_proposals` (
	`id` text PRIMARY KEY NOT NULL,
	`unit_id` text NOT NULL,
	`base_updated_at` text NOT NULL,
	`proposed_spec_overrides_json` text,
	`proposed_serial_number` text,
	`proposed_weight_grams_override` integer,
	`proposed_notes` text,
	`source_summary` text DEFAULT '' NOT NULL,
	`created_by_token_id` text,
	`status` text DEFAULT 'pending' NOT NULL,
	`created_at` text NOT NULL,
	`reviewed_at` text,
	FOREIGN KEY (`unit_id`) REFERENCES `asset_units`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`created_by_token_id`) REFERENCES `api_tokens`(`id`) ON UPDATE no action ON DELETE set null,
	CONSTRAINT "chk_unit_proposals_status" CHECK(status IN ('pending', 'approved', 'rejected', 'superseded'))
);
--> statement-breakpoint
CREATE INDEX `idx_unit_proposals_unit_status` ON `unit_enrichment_proposals` (`unit_id`,`status`);