CREATE TABLE `enrichment_proposal_attachments` (
	`id` text PRIMARY KEY NOT NULL,
	`proposal_id` text NOT NULL,
	`model_id` text NOT NULL,
	`kind` text NOT NULL,
	`filename` text NOT NULL,
	`mime_type` text NOT NULL,
	`byte_size` integer NOT NULL,
	`sha256` text NOT NULL,
	`storage_path` text NOT NULL,
	`source_url` text,
	`metadata_json` text DEFAULT '{}' NOT NULL,
	`created_at` text NOT NULL,
	FOREIGN KEY (`proposal_id`) REFERENCES `enrichment_proposals`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`model_id`) REFERENCES `item_models`(`id`) ON UPDATE no action ON DELETE cascade,
	CONSTRAINT "chk_epa_kind" CHECK(kind IN ('manual_pdf', 'datasheet_pdf', 'photo', 'wss_speaker', 'other')),
	CONSTRAINT "chk_epa_byte_size" CHECK(byte_size >= 0)
);
--> statement-breakpoint
CREATE INDEX `idx_epa_proposal` ON `enrichment_proposal_attachments` (`proposal_id`);--> statement-breakpoint
CREATE INDEX `idx_epa_sha256` ON `enrichment_proposal_attachments` (`sha256`);--> statement-breakpoint
DELETE FROM `connector_types` WHERE `id` IN ('dc-barrel-m', 'dc-barrel-f') AND `is_builtin` = 1 AND NOT EXISTS (SELECT 1 FROM `item_models` WHERE `ports_json` LIKE '%dc-barrel-m%' OR `ports_json` LIKE '%dc-barrel-f%' OR `specs_json` LIKE '%dc-barrel-m%' OR `specs_json` LIKE '%dc-barrel-f%');