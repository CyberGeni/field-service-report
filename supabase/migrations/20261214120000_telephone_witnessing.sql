/*
  # Telephone witnessing

  Time spent witnessing by phone (or letter) is field service like house to house and
  cart, and the report counts it the same way. The app now logs it as its own type so
  the calendar, stats and plan can show it apart from the other two.

  1. Changes
    - `service_records.type` accepts `phone` alongside the two other preaching types
      and the two credits.
    - Field days and one-off extra days live in `user_settings` as JSON and already
      accept any type the app writes, so they need no change here.

  2. Security
    - No new tables or columns; the existing row-level policies still apply.
*/

ALTER TABLE service_records DROP CONSTRAINT IF EXISTS service_records_type_check;

ALTER TABLE service_records ADD CONSTRAINT service_records_type_check
  CHECK (type = ANY (ARRAY['h2h'::text, 'cart'::text, 'phone'::text, 'volunteer'::text, 'school'::text]));
