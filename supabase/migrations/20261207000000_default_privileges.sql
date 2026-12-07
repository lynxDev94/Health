-- Supabase's default privileges grant ALL on new public tables and EXECUTE on new
-- functions to anon and authenticated. Turn that off so every future table and
-- function must grant access explicitly (and a forgotten revoke can't expose it).

alter default privileges for role postgres in schema public
  revoke all on tables from anon, authenticated;
alter default privileges for role postgres in schema public
  revoke all on sequences from anon, authenticated;
alter default privileges for role postgres in schema public
  revoke execute on functions from public, anon, authenticated;
