CREATE TABLE IF NOT EXISTS `event_embedded_documents` (
	`id` text PRIMARY KEY NOT NULL,
	`event_id` text NOT NULL REFERENCES `events`(`id`) ON UPDATE no action ON DELETE cascade,
	`app_kind` text NOT NULL,
	`label` text DEFAULT 'Main Stage' NOT NULL,
	`sort_order` integer DEFAULT 0 NOT NULL,
	`revision` integer DEFAULT 1 NOT NULL,
	`document_json` text NOT NULL,
	`document_sha256` text NOT NULL,
	`summary_json` text NOT NULL,
	`summary_sha256` text DEFAULT '' NOT NULL,
	`derived_exports_json` text,
	`updated_at` text NOT NULL,
	`updated_by_user_id` text REFERENCES `users`(`id`) ON UPDATE no action ON DELETE set null,
	CONSTRAINT "chk_embedded_docs_app_kind" CHECK(app_kind IN ('stageplot', 'speakersim')),
	CONSTRAINT "chk_embedded_docs_revision" CHECK(revision >= 1)
);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS `idx_event_embedded_docs_event_kind` ON `event_embedded_documents` (`event_id`, `app_kind`, `sort_order`);
--> statement-breakpoint
CREATE TABLE `__new_share_links` (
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
	FOREIGN KEY (`created_by_user_id`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE set null,
	CONSTRAINT "chk_share_links_kind" CHECK(target_kind IN ('filtered_catalog', 'filtered_assets', 'event_advancing')),
	CONSTRAINT "chk_share_links_count" CHECK(access_count >= 0)
);
--> statement-breakpoint
INSERT INTO `__new_share_links` (`id`, `token`, `label`, `target_kind`, `event_id`, `act_id`, `scope_json`, `expires_at`, `revoked_at`, `access_count`, `last_accessed_at`, `created_by_user_id`, `created_at`) SELECT `id`, `token`, `label`, `target_kind`, `event_id`, `act_id`, `scope_json`, `expires_at`, `revoked_at`, `access_count`, `last_accessed_at`, `created_by_user_id`, `created_at` FROM `share_links`;
--> statement-breakpoint
DROP TABLE `share_links`;
--> statement-breakpoint
ALTER TABLE `__new_share_links` RENAME TO `share_links`;
--> statement-breakpoint
CREATE UNIQUE INDEX `share_links_token_unique` ON `share_links` (`token`);
--> statement-breakpoint
CREATE INDEX `idx_share_links_event` ON `share_links` (`event_id`);
