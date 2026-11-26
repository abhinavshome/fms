-- up
ALTER TABLE roles
  ADD COLUMN is_admin boolean NOT NULL DEFAULT false,
  ADD COLUMN permissions text[] NOT NULL DEFAULT '{}';

ALTER TABLE users
  ADD COLUMN role_id integer REFERENCES roles(id) ON DELETE SET NULL;

INSERT INTO roles (name, description, is_admin, permissions) VALUES
  ('System Administrator', 'Manage users, roles, and all factory modules.', true,
    ARRAY['dashboard','batches','rm-requests','formulations','sops','inventory','audit','settings','users']),
  ('Plant Head', 'View and coordinate plant operations.', false,
    ARRAY['dashboard','batches','rm-requests','formulations','sops','inventory','audit']),
  ('QA Manager', 'Manage quality procedures and batch review workflows.', false,
    ARRAY['dashboard','batches','sops','audit']),
  ('QC Analyst', 'Review batches and quality operations.', false,
    ARRAY['dashboard','batches']),
  ('Production Operator', 'Work with production batches and material requests.', false,
    ARRAY['dashboard','batches','rm-requests','formulations']),
  ('Store Keeper', 'Manage inventory and material requests.', false,
    ARRAY['dashboard','inventory','rm-requests'])
ON CONFLICT (name) DO UPDATE SET
  description = EXCLUDED.description,
  is_admin = EXCLUDED.is_admin,
  permissions = EXCLUDED.permissions;

-- Preserve access for existing accounts; new accounts remain unassigned for an administrator to review.
UPDATE users
SET role_id = (SELECT id FROM roles WHERE name = 'Plant Head')
WHERE role_id IS NULL;

-- down
ALTER TABLE users DROP COLUMN role_id;
ALTER TABLE roles DROP COLUMN is_admin, DROP COLUMN permissions;
