CREATE TABLE IF NOT EXISTS auction_rooms (
  id uuid PRIMARY KEY,
  code text NOT NULL,
  state jsonb NOT NULL,
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE UNIQUE INDEX IF NOT EXISTS auction_rooms_code_idx
  ON auction_rooms (code);
