CREATE TABLE `event_stage_plots` (
	`id` text PRIMARY KEY NOT NULL,
	`event_id` text NOT NULL,
	`act_id` text NOT NULL,
	`width_ft` real DEFAULT 32 NOT NULL,
	`depth_ft` real DEFAULT 20 NOT NULL,
	`foh_depth_ft` real DEFAULT 16 NOT NULL,
	`display_unit` text DEFAULT 'ft' NOT NULL,
	`grid_size_ft` real DEFAULT 2 NOT NULL,
	`underlay_attachment_id` text,
	`underlay_config_json` text,
	`nodes_json` text NOT NULL,
	`power_drops_json` text NOT NULL,
	`cable_runs_json` text NOT NULL,
	`suppressed_base_ids_json` text NOT NULL,
	`notes` text DEFAULT '' NOT NULL,
	`created_at` text NOT NULL,
	`updated_at` text NOT NULL,
	FOREIGN KEY (`event_id`) REFERENCES `events`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`act_id`) REFERENCES `event_acts`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`underlay_attachment_id`) REFERENCES `attachments`(`id`) ON UPDATE no action ON DELETE set null,
	CONSTRAINT "chk_stage_plot_unit" CHECK(display_unit IN ('ft', 'm')),
	CONSTRAINT "chk_stage_plot_dims" CHECK(width_ft > 0 AND depth_ft > 0 AND foh_depth_ft >= 0),
	CONSTRAINT "chk_stage_plot_grid" CHECK(grid_size_ft > 0)
);
--> statement-breakpoint
CREATE UNIQUE INDEX `uq_stage_plot_event_act` ON `event_stage_plots` (`event_id`,`act_id`);--> statement-breakpoint
CREATE INDEX `idx_stage_plot_event` ON `event_stage_plots` (`event_id`);
