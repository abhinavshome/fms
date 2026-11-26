-- up
CREATE TABLE IF NOT EXISTS deviations (
  id serial PRIMARY KEY,
  deviation_number text UNIQUE,
  title text NOT NULL,
  description text NOT NULL,
  severity text NOT NULL CHECK (severity IN ('low', 'medium', 'high', 'critical')),
  status text NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'investigating', 'capa_open', 'closed')),
  batch_id integer REFERENCES batches(id) ON DELETE SET NULL,
  investigation text,
  root_cause text,
  resolution text,
  reported_by_user_id integer REFERENCES users(id),
  owner_user_id integer REFERENCES users(id),
  due_date date,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_deviations_status ON deviations(status, created_at DESC);

CREATE TABLE IF NOT EXISTS capa_actions (
  id serial PRIMARY KEY,
  deviation_id integer NOT NULL REFERENCES deviations(id) ON DELETE CASCADE,
  description text NOT NULL,
  owner_user_id integer REFERENCES users(id),
  due_date date,
  status text NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'in_progress', 'completed', 'verified')),
  completed_at timestamptz,
  verified_by_user_id integer REFERENCES users(id),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_capa_deviation ON capa_actions(deviation_id, status);

CREATE TABLE IF NOT EXISTS equipment (
  id serial PRIMARY KEY,
  equipment_tag text NOT NULL UNIQUE,
  name text NOT NULL,
  location text,
  status text NOT NULL DEFAULT 'available' CHECK (status IN ('available', 'out_of_service', 'retired')),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS maintenance_tasks (
  id serial PRIMARY KEY,
  equipment_id integer NOT NULL REFERENCES equipment(id) ON DELETE RESTRICT,
  activity text NOT NULL,
  task_type text NOT NULL CHECK (task_type IN ('preventive', 'calibration', 'qualification', 'repair')),
  status text NOT NULL DEFAULT 'scheduled' CHECK (status IN ('scheduled', 'in_progress', 'completed', 'overdue', 'cancelled')),
  due_date date NOT NULL,
  completed_at timestamptz,
  performed_by_user_id integer REFERENCES users(id),
  completion_note text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_maintenance_due ON maintenance_tasks(status, due_date);

-- down
DROP TABLE IF EXISTS maintenance_tasks;
DROP TABLE IF EXISTS equipment;
DROP TABLE IF EXISTS capa_actions;
DROP TABLE IF EXISTS deviations;
