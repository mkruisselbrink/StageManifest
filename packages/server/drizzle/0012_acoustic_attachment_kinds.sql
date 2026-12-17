CREATE TABLE `__new_attachments` (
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
	CONSTRAINT "chk_attachments_kind" CHECK(kind IN ('photo', 'frequency_response_chart', 'polar_pattern_chart', 'gll_data', 'manual_pdf', 'datasheet_pdf', 'wss_speaker', 'wss_project', 'stage_underlay', 'receipt', 'import_dump', 'other')),
	CONSTRAINT "chk_attachments_byte_size" CHECK(byte_size >= 0)
);
--> statement-breakpoint
INSERT INTO `__new_attachments`(`id`, `entity_type`, `entity_id`, `kind`, `filename`, `mime_type`, `byte_size`, `sha256`, `storage_path`, `source_url`, `metadata_json`, `created_at`) SELECT `id`, `entity_type`, `entity_id`, `kind`, `filename`, `mime_type`, `byte_size`, `sha256`, `storage_path`, `source_url`, `metadata_json`, `created_at` FROM `attachments`;
--> statement-breakpoint
DROP TABLE `attachments`;
--> statement-breakpoint
ALTER TABLE `__new_attachments` RENAME TO `attachments`;
--> statement-breakpoint
CREATE INDEX `idx_attachments_entity` ON `attachments` (`entity_type`,`entity_id`,`kind`);
--> statement-breakpoint
CREATE INDEX `idx_attachments_sha256` ON `attachments` (`sha256`);
--> statement-breakpoint
CREATE TABLE `__new_enrichment_proposal_attachments` (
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
	CONSTRAINT "chk_epa_kind" CHECK(kind IN ('manual_pdf', 'datasheet_pdf', 'photo', 'frequency_response_chart', 'polar_pattern_chart', 'gll_data', 'wss_speaker', 'other')),
	CONSTRAINT "chk_epa_byte_size" CHECK(byte_size >= 0)
);
--> statement-breakpoint
INSERT INTO `__new_enrichment_proposal_attachments`(`id`, `proposal_id`, `model_id`, `kind`, `filename`, `mime_type`, `byte_size`, `sha256`, `storage_path`, `source_url`, `metadata_json`, `created_at`) SELECT `id`, `proposal_id`, `model_id`, `kind`, `filename`, `mime_type`, `byte_size`, `sha256`, `storage_path`, `source_url`, `metadata_json`, `created_at` FROM `enrichment_proposal_attachments`;
--> statement-breakpoint
DROP TABLE `enrichment_proposal_attachments`;
--> statement-breakpoint
ALTER TABLE `__new_enrichment_proposal_attachments` RENAME TO `enrichment_proposal_attachments`;
--> statement-breakpoint
CREATE INDEX `idx_epa_proposal` ON `enrichment_proposal_attachments` (`proposal_id`);
--> statement-breakpoint
CREATE INDEX `idx_epa_sha256` ON `enrichment_proposal_attachments` (`sha256`);
--> statement-breakpoint
CREATE TABLE `__new_unit_enrichment_proposal_attachments` (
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
	CONSTRAINT "chk_uepa_kind" CHECK(kind IN ('manual_pdf', 'datasheet_pdf', 'photo', 'frequency_response_chart', 'polar_pattern_chart', 'gll_data', 'wss_speaker', 'other')),
	CONSTRAINT "chk_uepa_byte_size" CHECK(byte_size >= 0)
);
--> statement-breakpoint
INSERT INTO `__new_unit_enrichment_proposal_attachments`(`id`, `proposal_id`, `unit_id`, `kind`, `filename`, `mime_type`, `byte_size`, `sha256`, `storage_path`, `source_url`, `metadata_json`, `created_at`) SELECT `id`, `proposal_id`, `unit_id`, `kind`, `filename`, `mime_type`, `byte_size`, `sha256`, `storage_path`, `source_url`, `metadata_json`, `created_at` FROM `unit_enrichment_proposal_attachments`;
--> statement-breakpoint
DROP TABLE `unit_enrichment_proposal_attachments`;
--> statement-breakpoint
ALTER TABLE `__new_unit_enrichment_proposal_attachments` RENAME TO `unit_enrichment_proposal_attachments`;
--> statement-breakpoint
CREATE INDEX `idx_uepa_proposal` ON `unit_enrichment_proposal_attachments` (`proposal_id`);
--> statement-breakpoint
CREATE INDEX `idx_uepa_sha256` ON `unit_enrichment_proposal_attachments` (`sha256`);
--> statement-breakpoint
ALTER TABLE `enrichment_proposals` ADD COLUMN `proposed_attachment_reclassifications_json` text;
--> statement-breakpoint
UPDATE `attachments`
SET `kind` = 'polar_pattern_chart'
WHERE `entity_type` = 'model'
  AND `kind` = 'photo'
  AND `mime_type` LIKE 'image/%'
  AND (
    lower(`filename`) LIKE '%polar%'
    OR lower(`filename`) LIKE '%directivity%'
    OR lower(`filename`) LIKE '%pickup%pattern%'
    OR lower(`filename`) LIKE '%directional%pattern%'
  );
--> statement-breakpoint
UPDATE `attachments`
SET `kind` = 'frequency_response_chart'
WHERE `entity_type` = 'model'
  AND `kind` = 'photo'
  AND `mime_type` LIKE 'image/%'
  AND (
    lower(`filename`) LIKE '%freq%'
    OR lower(`filename`) LIKE '%response%curve%'
    OR lower(`filename`) LIKE '%fr_chart%'
    OR lower(`filename`) LIKE '%fr-chart%'
    OR lower(`filename`) LIKE '%fr_plot%'
    OR lower(`filename`) LIKE '%fr-plot%'
  );
--> statement-breakpoint
UPDATE `attachments`
SET `kind` = 'gll_data'
WHERE `kind` = 'other'
  AND lower(`filename`) LIKE '%.gll';
--> statement-breakpoint
UPDATE `item_models`
SET `image_attachment_id` = (
  SELECT `a`.`id`
  FROM `attachments` AS `a`
  WHERE `a`.`entity_type` = 'model'
    AND `a`.`entity_id` = `item_models`.`id`
    AND `a`.`kind` = 'photo'
  ORDER BY `a`.`created_at` ASC
  LIMIT 1
)
WHERE `image_attachment_id` IS NOT NULL
  AND `image_attachment_id` IN (
    SELECT `id`
    FROM `attachments`
    WHERE `kind` IN ('polar_pattern_chart', 'frequency_response_chart')
  );
