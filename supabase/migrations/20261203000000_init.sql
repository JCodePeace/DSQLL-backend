-- Application schema. Everything except the task sandboxes (PGlite) lives here.
-- Only the backend reads and writes, with the secret key. RLS is enabled on every
-- table with no policies, so the publishable/anon key can read and write nothing.

-- ---------- Content ----------
CREATE TABLE topics (
  id          BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  title       TEXT NOT NULL UNIQUE,
  theory_md   TEXT NOT NULL DEFAULT '',
  position    INT  NOT NULL DEFAULT 0
);

CREATE TABLE datasets (
  id                 BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  name               TEXT NOT NULL UNIQUE,
  setup_sql          TEXT NOT NULL,              -- CREATE TABLE + INSERT, run into each sandbox
  schema_description TEXT NOT NULL DEFAULT ''    -- shown to the student
);

CREATE TABLE tasks (
  id              BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  topic_id        BIGINT NOT NULL REFERENCES topics(id),
  dataset_id      BIGINT NOT NULL REFERENCES datasets(id),
  title           TEXT NOT NULL,
  description     TEXT NOT NULL,                 -- business case + expected column names
  requires_order  BOOLEAN NOT NULL DEFAULT FALSE,
  position        INT  NOT NULL DEFAULT 0,
  created_at      TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (topic_id, title)
);

-- Separate table, so that no select on `tasks` can ever return the solution.
CREATE TABLE task_references (
  task_id         BIGINT PRIMARY KEY REFERENCES tasks(id) ON DELETE CASCADE,
  reference_query TEXT NOT NULL
);

-- ---------- Submissions and progress ----------
CREATE TABLE submissions (
  id               BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  task_id          BIGINT NOT NULL REFERENCES tasks(id),
  student_id       TEXT NOT NULL,
  query            TEXT NOT NULL,                -- as submitted, comments included
  status           TEXT NOT NULL CHECK (status IN ('error', 'match', 'mismatch')),
  error            TEXT,                         -- truncated PostgreSQL message
  result           JSONB,                        -- { columns, rows, rowCount, truncated }
  reference_result JSONB NOT NULL,
  created_at       TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX submissions_task_student_idx ON submissions (task_id, student_id, created_at DESC);

CREATE TABLE task_completions (
  task_id      BIGINT NOT NULL REFERENCES tasks(id),
  student_id   TEXT NOT NULL,
  completed_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  PRIMARY KEY (task_id, student_id)
);

-- ---------- LLM responses ----------
CREATE TABLE feedback (
  id            BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  task_id       BIGINT NOT NULL REFERENCES tasks(id),
  student_id    TEXT NOT NULL,
  submission_id BIGINT NOT NULL REFERENCES submissions(id),
  content       TEXT NOT NULL,
  blocked       BOOLEAN NOT NULL DEFAULT FALSE,
  provider      TEXT NOT NULL,
  model         TEXT NOT NULL,
  input_tokens  INT,
  output_tokens INT,
  created_at    TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE hints (
  id            BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  task_id       BIGINT NOT NULL REFERENCES tasks(id),
  student_id    TEXT NOT NULL,
  submission_id BIGINT REFERENCES submissions(id),  -- null when asked before any submission
  level         INT  NOT NULL,
  content       TEXT NOT NULL,
  blocked       BOOLEAN NOT NULL DEFAULT FALSE,
  provider      TEXT NOT NULL,
  model         TEXT NOT NULL,
  input_tokens  INT,
  output_tokens INT,
  created_at    TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX feedback_task_student_idx ON feedback (task_id, student_id, created_at);
CREATE INDEX hints_task_student_idx    ON hints    (task_id, student_id, created_at);

-- ---------- Access ----------
ALTER TABLE topics           ENABLE ROW LEVEL SECURITY;
ALTER TABLE datasets         ENABLE ROW LEVEL SECURITY;
ALTER TABLE tasks            ENABLE ROW LEVEL SECURITY;
ALTER TABLE task_references  ENABLE ROW LEVEL SECURITY;
ALTER TABLE submissions      ENABLE ROW LEVEL SECURITY;
ALTER TABLE task_completions ENABLE ROW LEVEL SECURITY;
ALTER TABLE feedback         ENABLE ROW LEVEL SECURITY;
ALTER TABLE hints            ENABLE ROW LEVEL SECURITY;
