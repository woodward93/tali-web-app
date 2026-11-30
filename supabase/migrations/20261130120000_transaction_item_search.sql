/*
  # Make transactions searchable by item name

  1. Changes
    - Add `item_names` to `transactions`: a stored generated column holding the
      names of the items in the `items` JSON array, e.g. ["Rice 50kg", "Sugar"]
      - Kept in sync automatically by Postgres whenever `items` changes
      - Lets the app search transactions by item name with a plain ILIKE filter

  2. Security
    - No changes to existing RLS policies
*/

ALTER TABLE transactions ADD COLUMN IF NOT EXISTS item_names text
GENERATED ALWAYS AS (jsonb_path_query_array(items, '$[*].name')::text) STORED;

COMMENT ON COLUMN transactions.item_names IS 'Generated: item names from the items JSON, used for search';
