-- Support proposing parent container & mount kind updates in unit enrichment proposals.
ALTER TABLE `unit_enrichment_proposals` ADD COLUMN `proposed_parent_unit_id` text;
--> statement-breakpoint
ALTER TABLE `unit_enrichment_proposals` ADD COLUMN `proposed_mount_kind` text;
