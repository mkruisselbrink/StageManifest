ALTER TABLE `categories` ADD `default_ports_json` text DEFAULT '{"schemaVersion":1,"items":[]}' NOT NULL;
--> statement-breakpoint
UPDATE `categories` SET `default_ports_json` = '{"schemaVersion":1,"items":[{"direction":"out","connector":"xlr-3m","signal":"audio-analog-mic-line","count":1,"label":"Mic Out"}]}' WHERE `spec_schema_key` = 'microphone' AND `default_ports_json` = '{"schemaVersion":1,"items":[]}';
