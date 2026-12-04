-- Fix double-timezone shift in get_server_time_wita()
-- Previously `SELECT NOW() AT TIME ZONE 'Asia/Makassar'` returned a `timestamp without time zone`
-- which PostgreSQL implicitly cast back to `timestamptz` using the UTC session timezone (+8h shift).
-- Returning `NOW()` directly preserves the true UTC instant so clients can format in Asia/Makassar (WITA).
CREATE OR REPLACE FUNCTION "public"."get_server_time_wita"() RETURNS timestamp with time zone
    LANGUAGE "sql" STABLE SECURITY DEFINER
    AS $$
  SELECT NOW();
$$;
