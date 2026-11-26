-- up
create table if not exists sops (
    id serial primary key,
    name varchar not null,
    objective text,
    scope text,
    accountability_role_id int references roles(id) on delete set null,
    created_at timestamptz not null default now()
);

create table if not exists sop_responsibilities (
    sop_id int not null references sops(id) on delete cascade,
    role_id int not null references roles(id) on delete cascade,
    primary key (sop_id, role_id)
);

create table if not exists sop_sections (
    id serial primary key,
    serial_num int not null,
    sop_id int not null references sops(id) on delete cascade,
    description text not null,
    created_at timestamptz not null default now()
);

create table if not exists sop_steps (
    id serial primary key,
    serial_num int not null,
    sop_section_id int not null references sop_sections(id) on delete cascade,
    description text not null,
    created_at timestamptz not null default now()
);

create index if not exists idx_sop_sections_sop_id on sop_sections(sop_id);
create index if not exists idx_sop_steps_id on sop_steps(sop_section_id);


-- down
-- These tables are also created by 003_create_manufacturing_schema. Keep them
-- intact on rollback so migration 003 and existing SOP records remain usable.
