-- Wireless System Families taxonomy registry with bidirectional compatibility links
CREATE TABLE IF NOT EXISTS `wireless_families` (
  `id` text PRIMARY KEY NOT NULL,
  `label` text NOT NULL,
  `compatible_with_json` text DEFAULT '[]' NOT NULL,
  `notes` text DEFAULT '' NOT NULL,
  `sort_order` integer DEFAULT 0 NOT NULL,
  `is_builtin` integer DEFAULT 0 NOT NULL,
  CONSTRAINT `chk_wireless_families_builtin` CHECK (is_builtin IN (0, 1))
);
