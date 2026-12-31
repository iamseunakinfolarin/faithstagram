-- The service role is the trusted server: let it run every private helper
-- that triggers call (set_updated_at uses content_changed, and so on).
grant execute on all functions in schema private to service_role;
alter default privileges in schema private grant execute on functions to service_role;
