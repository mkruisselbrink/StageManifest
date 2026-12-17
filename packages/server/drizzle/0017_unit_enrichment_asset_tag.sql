-- Support proposing asset tag updates in unit enrichment proposals.
ALTER TABLE `unit_enrichment_proposals` ADD COLUMN `proposed_asset_tag` text;
