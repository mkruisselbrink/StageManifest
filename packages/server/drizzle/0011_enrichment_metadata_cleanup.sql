ALTER TABLE `enrichment_proposals` ADD COLUMN `proposed_name` text;
--> statement-breakpoint
ALTER TABLE `enrichment_proposals` ADD COLUMN `proposed_model_number` text;
--> statement-breakpoint
ALTER TABLE `enrichment_proposals` ADD COLUMN `proposed_manufacturer_id` text REFERENCES `manufacturers`(`id`) ON DELETE SET NULL;
--> statement-breakpoint
ALTER TABLE `enrichment_proposals` ADD COLUMN `proposed_category_id` text REFERENCES `categories`(`id`) ON DELETE SET NULL;
