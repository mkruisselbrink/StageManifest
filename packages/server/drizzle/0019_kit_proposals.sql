CREATE TABLE IF NOT EXISTS `kit_proposals` (
	`id` text PRIMARY KEY NOT NULL,
	`kit_id` text REFERENCES `kits`(`id`) ON UPDATE no action ON DELETE set null,
	`name` text NOT NULL,
	`slug` text,
	`description` text,
	`items_json` text NOT NULL,
	`source_summary` text DEFAULT '' NOT NULL,
	`created_by_token_id` text REFERENCES `api_tokens`(`id`) ON UPDATE no action ON DELETE set null,
	`status` text DEFAULT 'pending' NOT NULL,
	`result_kit_id` text REFERENCES `kits`(`id`) ON UPDATE no action ON DELETE set null,
	`created_at` text NOT NULL,
	`reviewed_at` text,
	CONSTRAINT "chk_kp_status" CHECK(status IN ('pending', 'approved', 'rejected'))
);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS `idx_kp_status` ON `kit_proposals` (`status`);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS `idx_kp_kit_id` ON `kit_proposals` (`kit_id`);
