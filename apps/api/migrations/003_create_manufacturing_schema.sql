-- up
CREATE TABLE IF NOT EXISTS product_types (
  id serial PRIMARY KEY,
  name text NOT NULL UNIQUE,
  description text,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS products (
  id serial PRIMARY KEY,
  name text NOT NULL,
  code text NOT NULL UNIQUE,
  product_type_id integer REFERENCES product_types(id),
  strength text,
  dosage_form text,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS materials (
  id serial PRIMARY KEY,
  name text NOT NULL,
  code text NOT NULL UNIQUE,
  category text NOT NULL DEFAULT 'raw_material', -- 'raw_material' | 'packaging'
  display_unit text NOT NULL DEFAULT 'kg',
  specification text,
  reorder_level numeric(12, 3) NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS sops (
  id serial PRIMARY KEY,
  name text NOT NULL,
  objective text NOT NULL,
  scope text NOT NULL,
  accountability_role_id integer NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS sop_responsibilities (
  sop_id integer NOT NULL REFERENCES sops(id) ON DELETE CASCADE,
  role_id integer NOT NULL,
  PRIMARY KEY (sop_id, role_id)
);

CREATE TABLE IF NOT EXISTS sop_sections (
  id serial PRIMARY KEY,
  sop_id integer NOT NULL REFERENCES sops(id) ON DELETE CASCADE,
  serial_num integer NOT NULL,
  description text NOT NULL
);

CREATE TABLE IF NOT EXISTS sop_steps (
  id serial PRIMARY KEY,
  sop_section_id integer NOT NULL REFERENCES sop_sections(id) ON DELETE CASCADE,
  serial_num integer NOT NULL,
  description text NOT NULL
);

CREATE TABLE IF NOT EXISTS formulations (
  id serial PRIMARY KEY,
  name text NOT NULL,
  product_id integer REFERENCES products(id),
  version text NOT NULL DEFAULT '1.0',
  created_by_user_id integer REFERENCES users(id),
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (name, version)
);

CREATE TABLE IF NOT EXISTS formulation_items (
  id serial PRIMARY KEY,
  formulation_id integer NOT NULL REFERENCES formulations(id) ON DELETE CASCADE,
  material_id integer NOT NULL REFERENCES materials(id),
  process_stage text NOT NULL, -- e.g. 'Dry Mixing', 'Granulation', 'Lubrication', 'Coating'
  quantity numeric(12, 4) NOT NULL,
  overage_percent numeric(5, 2) NOT NULL DEFAULT 0,
  unit text NOT NULL,
  serial_num integer NOT NULL DEFAULT 1
);

CREATE TABLE IF NOT EXISTS batches (
  id serial PRIMARY KEY,
  batch_number text NOT NULL UNIQUE,
  product_id integer NOT NULL REFERENCES products(id),
  formulation_id integer REFERENCES formulations(id),
  batch_size numeric(12, 3) NOT NULL DEFAULT 0,
  unit text NOT NULL DEFAULT 'units',
  status text NOT NULL DEFAULT 'planned', -- 'planned' | 'in_progress' | 'qc_hold' | 'qa_review' | 'released' | 'rejected'
  created_by_user_id integer REFERENCES users(id),
  manufacture_date date,
  expiry_date date,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS batch_sops (
  batch_id integer NOT NULL REFERENCES batches(id) ON DELETE CASCADE,
  sop_id integer NOT NULL REFERENCES sops(id),
  PRIMARY KEY (batch_id, sop_id)
);

CREATE TABLE IF NOT EXISTS batch_steps (
  id serial PRIMARY KEY,
  batch_id integer NOT NULL REFERENCES batches(id) ON DELETE CASCADE,
  serial_num integer NOT NULL,
  name text NOT NULL, -- 'Granulation', 'Compression', 'Coating', etc.
  status text NOT NULL DEFAULT 'pending', -- 'pending' | 'in_progress' | 'completed' | 'hold'
  started_at timestamptz,
  completed_at timestamptz
);

CREATE TABLE IF NOT EXISTS batch_step_assignments (
  id serial PRIMARY KEY,
  batch_step_id integer NOT NULL REFERENCES batch_steps(id) ON DELETE CASCADE,
  user_id integer NOT NULL REFERENCES users(id),
  role text NOT NULL DEFAULT 'operator' -- 'operator' | 'supervisor' | 'qa_witness'
);

CREATE TABLE IF NOT EXISTS inventory_items (
  id serial PRIMARY KEY,
  material_id integer NOT NULL REFERENCES materials(id),
  lot_number text NOT NULL,
  quantity numeric(14, 4) NOT NULL DEFAULT 0,
  unit text NOT NULL,
  location text,
  expiry_date date,
  status text NOT NULL DEFAULT 'quarantined', -- 'quarantined' | 'approved' | 'rejected'
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS inventory_movements (
  id serial PRIMARY KEY,
  inventory_item_id integer NOT NULL REFERENCES inventory_items(id),
  movement_type text NOT NULL, -- 'item_in' | 'item_out' | 'reserved' | 'released'
  quantity_change numeric(14, 4) NOT NULL,
  balance_after numeric(14, 4) NOT NULL,
  reference_batch_id integer REFERENCES batches(id),
  performed_by_user_id integer REFERENCES users(id),
  reason text,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS rm_requests (
  id serial PRIMARY KEY,
  request_number text NOT NULL UNIQUE,
  batch_id integer NOT NULL REFERENCES batches(id),
  requested_by_user_id integer NOT NULL REFERENCES users(id),
  status text NOT NULL DEFAULT 'pending', -- 'pending' | 'fulfilled' | 'rejected'
  processed_by_user_id integer REFERENCES users(id),
  rejection_reason text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS rm_request_items (
  id serial PRIMARY KEY,
  rm_request_id integer NOT NULL REFERENCES rm_requests(id) ON DELETE CASCADE,
  material_id integer NOT NULL REFERENCES materials(id),
  requested_quantity numeric(14, 4) NOT NULL,
  fulfilled_quantity numeric(14, 4) NOT NULL DEFAULT 0,
  unit text NOT NULL
);

-- down
DROP TABLE IF EXISTS rm_request_items CASCADE;
DROP TABLE IF EXISTS rm_requests CASCADE;
DROP TABLE IF EXISTS inventory_movements CASCADE;
DROP TABLE IF EXISTS inventory_items CASCADE;
DROP TABLE IF EXISTS batch_step_assignments CASCADE;
DROP TABLE IF EXISTS batch_steps CASCADE;
DROP TABLE IF EXISTS batch_sops CASCADE;
DROP TABLE IF EXISTS batches CASCADE;
DROP TABLE IF EXISTS formulation_items CASCADE;
DROP TABLE IF EXISTS formulations CASCADE;
DROP TABLE IF EXISTS sop_steps CASCADE;
DROP TABLE IF EXISTS sop_sections CASCADE;
DROP TABLE IF EXISTS sop_responsibilities CASCADE;
DROP TABLE IF EXISTS sops CASCADE;
DROP TABLE IF EXISTS materials CASCADE;
DROP TABLE IF EXISTS products CASCADE;
DROP TABLE IF EXISTS product_types CASCADE;

