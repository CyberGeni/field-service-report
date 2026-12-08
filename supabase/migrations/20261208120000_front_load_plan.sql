/*
  # Front-loaded monthly plan

  A publisher can ask for the month's plan to be heavier at the start and lighter at
  the end, so a missed day early on can be made up later without a crushing final
  week. A front-loaded plan also stays steady: once it says Monday is 3h, Monday stays
  3h, and the plan is only rebuilt when they fall behind it or change what it was
  built from. Keeping it steady means keeping it, so it is saved with the settings.

  1. Changes
    - `user_settings.front_load` (boolean, default false): the "Front-load my month"
      switch.
    - `user_settings.month_plan` (jsonb, nullable): the saved plan for the current
      month, `{ "month": "YYYY-MM", "fingerprint": text, "loggedAtSave": number,
      "days": [{ "date": "YYYY-MM-DD", "hours": number }] }`. Null until a
      front-loaded plan is first made.

  2. Security
    - No new tables, so the existing row-level policies on user_settings cover both.
*/

ALTER TABLE user_settings
  ADD COLUMN IF NOT EXISTS front_load boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS month_plan jsonb;
