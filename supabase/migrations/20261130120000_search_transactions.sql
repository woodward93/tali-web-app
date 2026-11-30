/*
  # Search transactions by contact name or item name

  1. Changes
    - Add function `search_transactions(search_term text)` returning matching
      rows of `transactions`
      - Matches when the contact's name contains the term, or when any entry in
        the existing `items` JSON array has a `name` containing the term
      - Case-insensitive; the term is matched literally (% and _ are escaped)
      - No new columns: it reads the existing `items` jsonb column
      - The app calls it through the API and applies its usual filters,
        sorting, pagination and contact embedding on top

  2. Security
    - SECURITY INVOKER: runs with the caller's permissions, so the existing RLS
      policies on `transactions` and `contacts` still decide which rows are visible
*/

CREATE OR REPLACE FUNCTION public.search_transactions(search_term text)
RETURNS SETOF public.transactions
LANGUAGE sql
STABLE
SECURITY INVOKER
SET search_path = public
AS $$
  WITH pattern AS (
    SELECT '%' || replace(replace(replace(coalesce(btrim(search_term), ''), '\', '\\'), '%', '\%'), '_', '\_') || '%' AS p
  )
  SELECT t.*
  FROM public.transactions t, pattern
  WHERE EXISTS (
          SELECT 1 FROM public.contacts c
          WHERE c.id = t.contact_id AND c.name ILIKE pattern.p
        )
     OR EXISTS (
          SELECT 1
          FROM jsonb_array_elements(
                 CASE WHEN jsonb_typeof(t.items) = 'array' THEN t.items ELSE '[]'::jsonb END
               ) AS item
          WHERE item ->> 'name' ILIKE pattern.p
        );
$$;

GRANT EXECUTE ON FUNCTION public.search_transactions(text) TO authenticated;
