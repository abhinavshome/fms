-- up
UPDATE roles SET permissions = ARRAY['dashboard','batches','rm-requests','formulations','sops','inventory','quality','maintenance','audit']
WHERE name = 'Plant Head' AND is_admin = false;

UPDATE roles SET permissions = ARRAY['dashboard','batches','sops','inventory','quality','maintenance','audit']
WHERE name = 'QA Manager' AND is_admin = false;

UPDATE roles SET permissions = ARRAY['dashboard','batches','inventory','quality']
WHERE name = 'QC Analyst' AND is_admin = false;

UPDATE roles SET permissions = ARRAY['dashboard','inventory','rm-requests']
WHERE name = 'Store Keeper' AND is_admin = false;

INSERT INTO roles(name, description, is_admin, permissions)
VALUES('Maintenance Engineer', 'Manage equipment records and scheduled maintenance.', false, ARRAY['dashboard','maintenance'])
ON CONFLICT(name) DO UPDATE SET
  description = EXCLUDED.description,
  permissions = EXCLUDED.permissions
WHERE roles.is_admin = false;

-- down
UPDATE roles SET permissions = ARRAY['dashboard','batches','rm-requests','formulations','sops','inventory','audit'] WHERE name = 'Plant Head' AND is_admin = false;
UPDATE roles SET permissions = ARRAY['dashboard','batches','sops','audit'] WHERE name = 'QA Manager' AND is_admin = false;
UPDATE roles SET permissions = ARRAY['dashboard','batches'] WHERE name = 'QC Analyst' AND is_admin = false;
UPDATE roles SET permissions = ARRAY['dashboard','inventory','rm-requests'] WHERE name = 'Store Keeper' AND is_admin = false;
DELETE FROM roles WHERE name = 'Maintenance Engineer' AND is_admin = false AND NOT EXISTS (SELECT 1 FROM users WHERE users.role_id = roles.id);
