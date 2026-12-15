CREATE TABLE `share_link_access_logs` (
	`id` text PRIMARY KEY NOT NULL,
	`share_link_id` text NOT NULL,
	`accessed_at` text NOT NULL,
	`user_agent` text DEFAULT '' NOT NULL,
	`is_bot` integer DEFAULT 0 NOT NULL,
	`section` text DEFAULT '' NOT NULL,
	FOREIGN KEY (`share_link_id`) REFERENCES `share_links`(`id`) ON UPDATE no action ON DELETE cascade,
	CONSTRAINT "chk_share_logs_bot" CHECK(is_bot IN (0, 1))
);
--> statement-breakpoint
CREATE INDEX `idx_share_logs_link_at` ON `share_link_access_logs` (`share_link_id`,`accessed_at`);--> statement-breakpoint
CREATE TABLE `share_links` (
	`id` text PRIMARY KEY NOT NULL,
	`token` text NOT NULL,
	`label` text NOT NULL,
	`target_kind` text NOT NULL,
	`event_id` text,
	`act_id` text,
	`scope_json` text DEFAULT '{}' NOT NULL,
	`expires_at` text,
	`revoked_at` text,
	`access_count` integer DEFAULT 0 NOT NULL,
	`last_accessed_at` text,
	`created_by_user_id` text,
	`created_at` text NOT NULL,
	FOREIGN KEY (`event_id`) REFERENCES `events`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`act_id`) REFERENCES `event_acts`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`created_by_user_id`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE set null,
	CONSTRAINT "chk_share_links_kind" CHECK(target_kind IN ('filtered_catalog', 'filtered_assets', 'event_advancing')),
	CONSTRAINT "chk_share_links_count" CHECK(access_count >= 0)
);
--> statement-breakpoint
CREATE UNIQUE INDEX `share_links_token_unique` ON `share_links` (`token`);--> statement-breakpoint
CREATE INDEX `idx_share_links_event` ON `share_links` (`event_id`);