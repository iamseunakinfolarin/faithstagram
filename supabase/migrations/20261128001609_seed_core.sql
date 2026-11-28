-- Core seed data that every environment needs: the Faithstagram workspace,
-- the seven Original channels and the nine topics. Scripture is loaded by
-- scripts/seed-bible.ts.

insert into public.workspaces (slug, name)
values ('faithstagram', 'Faithstagram')
on conflict (slug) do nothing;

insert into public.channels (workspace_id, kind, handle, name, bio, stories_per_day)
select w.id, 'original', c.handle, c.name, c.bio, 3
from public.workspaces w
cross join (values
  ('dailyanchor', 'Daily Anchor', 'Speak the Word over your day. Short declarations you say out loud.'),
  ('morningaltar', 'Morning Altar', 'Meet God before you meet the day. Two-minute prayer prompts.'),
  ('kingdombuilders', 'Kingdom Builders', 'Faith for people building things: leaders, founders, managers.'),
  ('bestill', 'Be Still', 'Thirty seconds of quiet. Breath prayers from Scripture.'),
  ('testify', 'Testify', 'God''s track record, one Bible story at a time.'),
  ('wordin60', 'Word in 60', 'One verse. Its backstory. Your Monday.'),
  ('grateful', 'Grateful', 'Count one blessing. Short gratitude prompts for your day.')
) as c (handle, name, bio)
where w.slug = 'faithstagram'
on conflict (handle) do nothing;

insert into public.topics (slug, name, position)
values
  ('prayer', 'Prayer', 1),
  ('purpose', 'Purpose', 2),
  ('leadership', 'Leadership', 3),
  ('peace', 'Peace', 4),
  ('courage', 'Courage', 5),
  ('hope', 'Hope', 6),
  ('gratitude', 'Gratitude', 7),
  ('work-and-calling', 'Work and calling', 8),
  ('wisdom', 'Wisdom', 9)
on conflict (slug) do nothing;
