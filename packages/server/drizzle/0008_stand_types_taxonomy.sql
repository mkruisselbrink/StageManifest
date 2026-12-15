CREATE TABLE `stand_types` (
	`id` text PRIMARY KEY NOT NULL,
	`label` text NOT NULL,
	`default_elevation_ft` real DEFAULT 0 NOT NULL,
	`show_in_mic_patch` integer DEFAULT 1 NOT NULL,
	`notes` text DEFAULT '' NOT NULL,
	`sort_order` integer DEFAULT 0 NOT NULL,
	`is_builtin` integer DEFAULT 0 NOT NULL,
	CONSTRAINT "chk_stand_types_elev" CHECK(default_elevation_ft >= 0),
	CONSTRAINT "chk_stand_types_mic" CHECK(show_in_mic_patch IN (0, 1)),
	CONSTRAINT "chk_stand_types_builtin" CHECK(is_builtin IN (0, 1))
);
