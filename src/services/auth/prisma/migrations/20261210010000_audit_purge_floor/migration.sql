CREATE OR REPLACE FUNCTION audit_purge(cutoff TIMESTAMPTZ) RETURNS INTEGER LANGUAGE plpgsql AS $$
DECLARE removed INTEGER;
BEGIN
  IF cutoff > now() - interval '730 days' THEN
    RAISE EXCEPTION 'audit_purge cutoff is inside the retention window';
  END IF;
  PERFORM set_config('audit.purge', 'on', true);
  DELETE FROM "audit_entry" WHERE "at" < cutoff;
  GET DIAGNOSTICS removed = ROW_COUNT;
  PERFORM set_config('audit.purge', 'off', true);
  RETURN removed;
END;
$$;

REVOKE ALL ON FUNCTION audit_purge(TIMESTAMPTZ) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION audit_purge(TIMESTAMPTZ) TO CURRENT_USER;
