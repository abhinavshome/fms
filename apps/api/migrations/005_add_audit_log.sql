-- up
CREATE TABLE IF NOT EXISTS audit_log (
  id serial PRIMARY KEY,
  entity text NOT NULL,
  entity_id integer,
  action text NOT NULL,
  old_value jsonb,
  new_value jsonb,
  reason text,
  performed_by_user_id integer REFERENCES users(id),
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_audit_log_entity ON audit_log(entity, entity_id);
CREATE INDEX IF NOT EXISTS idx_audit_log_created_at ON audit_log(created_at DESC);

-- down
DROP TABLE IF EXISTS audit_log;

