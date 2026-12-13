-- Fake starter data for the PREVIEW Database only: the editor runs it after
-- `npx prisma migrate reset`, or on demand with `npx prisma db seed`.
-- Live data never comes from here. Safe to run twice: each block only fills an
-- empty table.
INSERT INTO "jobs" ("slug", "title", "company", "location", "type", "remote", "description", "apply_url", "status", "created_by", "updated_at")
SELECT v.slug, v.title, v.company, v.location, v.type, v.remote, v.description, v.apply_url, 'open', 0, now()
FROM (VALUES
  ('community-manager', 'Community Manager', 'Example Co', 'London', 'full-time', true,
   E'Help our members get the most out of the community.\n\nYou will run events, welcome new members and keep conversations kind.',
   'mailto:jobs@example.com'),
  ('frontend-developer', 'Frontend Developer', 'Sample Labs', 'Berlin', 'contract', true,
   E'Build fast, accessible pages with Astro and React.\n\nThree-month contract, possible extension.',
   'https://example.com/careers/frontend'),
  ('content-writer', 'Content Writer', 'Demo Media', 'New York', 'part-time', false,
   E'Write guides and stories for our blog.\n\nTwo days a week, flexible hours.',
   'https://example.com/careers/writer')
) AS v(slug, title, company, location, type, remote, description, apply_url)
WHERE NOT EXISTS (SELECT 1 FROM "jobs");

-- Sample goals for the Preview's stand-in member (profile id 0), so the
-- overview's progress card has something to show (as agreed with a sample
-- host), with deadlines that show each pace: on track, behind, overdue.
INSERT INTO "member_goals" ("profile_id", "position", "title", "progress", "agreed_by_name", "agreed_at", "due_date", "updated_at")
SELECT 0, v.position, v.title, 0, 'Alex Example', now() - v.agreed_days_ago * interval '1 day', CURRENT_DATE + v.due_in_days, now()
FROM (VALUES
  (1, 'Finish my sound design showreel', 40, 20),  -- 2 of 3 confirmed, 2/3 of the time used: on track
  (2, 'Build a 50-sound sample pack', 50, 10),     -- 1 of 3 confirmed, 5/6 of the time used: behind
  (3, 'Sound a short game trailer', 30, -3)        -- nothing confirmed, past its date: overdue
) AS v(position, title, agreed_days_ago, due_in_days)
WHERE NOT EXISTS (SELECT 1 FROM "member_goals" WHERE "profile_id" = 0);

-- Sample milestones for those goals: a mix of confirmed, awaiting the host and to do.
INSERT INTO "goal_milestones" ("goal_id", "position", "title", "status", "claimed_at", "confirmed_at", "confirmed_by_name", "updated_at")
SELECT g.id, v.position, v.title, v.status,
       CASE WHEN v.status <> 'todo' THEN now() END,
       CASE WHEN v.status = 'done' THEN now() END,
       CASE WHEN v.status = 'done' THEN 'Alex Example' END,
       now()
FROM (VALUES
  (1, 1, 'Pick my 5 strongest clips', 'done'),
  (1, 2, 'Re-sound a 60-second film scene', 'done'),
  (1, 3, 'Get feedback on the final mix', 'claimed'),
  (2, 1, 'Record 20 foley sounds at home', 'done'),
  (2, 2, 'Design 15 synth one-shots', 'todo'),
  (2, 3, 'Master and tag every sample', 'todo'),
  (3, 1, 'Break the trailer down cue by cue', 'claimed'),
  (3, 2, 'Build the ambience and SFX layers', 'todo'),
  (3, 3, 'Mix to -14 LUFS and share it', 'todo')
) AS v(goal_position, position, title, status)
JOIN "member_goals" g ON g."profile_id" = 0 AND g."position" = v.goal_position
WHERE NOT EXISTS (SELECT 1 FROM "goal_milestones" m JOIN "member_goals" mg ON mg.id = m.goal_id WHERE mg."profile_id" = 0);

-- A sample completed review the Preview member has not opened yet, so the
-- overview's Feedback card shows "1" until Feedback history is opened.
INSERT INTO "feedback_submissions" ("profile_id", "host_profile_ids", "title", "work_url", "brief", "package_key", "payment_status", "review_status", "updated_at")
SELECT 0, ARRAY[]::INTEGER[], 'Portfolio home page', 'https://example.com/portfolio', 'Does the home page make it clear what kind of work I want next?', 'standard', 'paid', 'completed', now()
WHERE NOT EXISTS (SELECT 1 FROM "feedback_submissions" WHERE "profile_id" = 0 AND "review_status" = 'completed');
