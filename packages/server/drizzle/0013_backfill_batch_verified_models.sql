UPDATE `item_models`
SET `enrichment_status` = 'verified'
WHERE `enrichment_status` = 'unreviewed'
  AND `id` IN (
    SELECT DISTINCT `model_id`
    FROM `enrichment_proposals`
    WHERE `status` = 'approved'
  );
