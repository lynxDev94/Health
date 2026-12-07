-- Template only. Copy into the Supabase SQL editor, replace the placeholders
-- with the two real Google account emails (lowercase), and run it.
-- Do not commit real emails.

insert into public.allowed_emails (email) values
  ('owner@example.com'),
  ('partner@example.com')
on conflict (email) do nothing;
