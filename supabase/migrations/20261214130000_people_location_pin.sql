/*
  # A pin on the map for each person

  An address does not always find a door: a flat with no number, a house down a lane
  with no name. Standing at the door, the phone knows exactly where it is, so a
  person can be saved with a pin dropped right there and found again with the
  phone's maps app.

  1. Changes
    - `students.location` (jsonb, optional): `{ "lat": number, "lng": number,
      "accuracy": number (metres, optional), "pinned_at": "YYYY-MM-DD" }`.
      Empty when no pin has been dropped.

  2. Security
    - No new table; the existing row-level policies on `students` already keep each
      user's people, and their pins, to themselves.
*/

ALTER TABLE students
  ADD COLUMN IF NOT EXISTS location jsonb;

ALTER TABLE students DROP CONSTRAINT IF EXISTS students_location_shape;

ALTER TABLE students ADD CONSTRAINT students_location_shape CHECK (
  location IS NULL
  OR (
    jsonb_typeof(location -> 'lat') = 'number'
    AND jsonb_typeof(location -> 'lng') = 'number'
    AND (location ->> 'lat')::numeric BETWEEN -90 AND 90
    AND (location ->> 'lng')::numeric BETWEEN -180 AND 180
  )
);
