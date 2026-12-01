-- Additive V3-only schema. Run only when the administrator preview is explicitly enabled.
CREATE TABLE IF NOT EXISTS v3_schema(version integer PRIMARY KEY CHECK(version=1));
CREATE TABLE IF NOT EXISTS v3_learning_state(
 user_id uuid PRIMARY KEY REFERENCES users(id),last_item_id text,updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS v3_progress(
 user_id uuid NOT NULL REFERENCES users(id),item_id text NOT NULL,
 state text NOT NULL CHECK(state IN ('learning','mastered','review')),
 signals jsonb NOT NULL DEFAULT '{}'::jsonb,next_review_at timestamptz NOT NULL,
 mastery_streak integer NOT NULL DEFAULT 0 CHECK(mastery_streak BETWEEN 0 AND 5),
 updated_at timestamptz NOT NULL DEFAULT now(),PRIMARY KEY(user_id,item_id)
);
CREATE TABLE IF NOT EXISTS v3_attempts(
 user_id uuid NOT NULL REFERENCES users(id),request_id uuid NOT NULL,item_id text NOT NULL,
 mode text NOT NULL CHECK(mode IN ('listen','understand','shadow','express')),
 succeeded boolean NOT NULL,variant_level integer NOT NULL DEFAULT 1 CHECK(variant_level BETWEEN 1 AND 3),
 created_at timestamptz NOT NULL DEFAULT now(),PRIMARY KEY(user_id,request_id)
);
CREATE INDEX IF NOT EXISTS v3_progress_review_idx ON v3_progress(user_id,next_review_at);
INSERT INTO v3_schema(version) VALUES(1) ON CONFLICT DO NOTHING;
