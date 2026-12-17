-- Unit-level purchase metadata enrichment columns and `receipt` staged unit attachment kind.
ALTER TABLE `unit_enrichment_proposals` ADD COLUMN `proposed_purchase_date` text;
--> statement-breakpoint
ALTER TABLE `unit_enrichment_proposals` ADD COLUMN `proposed_purchase_cost_cents` integer;
--> statement-breakpoint
ALTER TABLE `unit_enrichment_proposals` ADD COLUMN `proposed_supplier_id` text REFERENCES `suppliers`(`id`) ON DELETE SET NULL;
--> statement-breakpoint
ALTER TABLE `unit_enrichment_proposals` ADD COLUMN `proposed_supplier_name` text;
--> statement-breakpoint
ALTER TABLE `unit_enrichment_proposals` ADD COLUMN `proposed_order_number` text;
--> statement-breakpoint
ALTER TABLE `unit_enrichment_proposals` ADD COLUMN `proposed_warranty_months` integer;
--> statement-breakpoint
CREATE TABLE `unit_enrichment_proposal_attachments_new` (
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
	CONSTRAINT "chk_uepa_kind" CHECK(kind IN ('manual_pdf', 'datasheet_pdf', 'photo', 'frequency_response_chart', 'polar_pattern_chart', 'gll_data', 'wss_speaker', 'receipt', 'other')),
	CONSTRAINT "chk_uepa_byte_size" CHECK(byte_size >= 0)
);
--> statement-breakpoint
INSERT INTO `unit_enrichment_proposal_attachments_new` SELECT * FROM `unit_enrichment_proposal_attachments`;
--> statement-breakpoint
DROP TABLE `unit_enrichment_proposal_attachments`;
--> statement-breakpoint
ALTER TABLE `unit_enrichment_proposal_attachments_new` RENAME TO `unit_enrichment_proposal_attachments`;
--> statement-breakpoint
CREATE INDEX `idx_uepa_proposal` ON `unit_enrichment_proposal_attachments` (`proposal_id`);
--> statement-breakpoint
CREATE INDEX `idx_uepa_sha256` ON `unit_enrichment_proposal_attachments` (`sha256`);
