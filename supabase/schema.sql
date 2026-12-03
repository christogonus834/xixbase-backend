-- XIX BASE — Supabase / PostgreSQL schema
-- Run this ONCE in Supabase: Dashboard > SQL Editor > New query > paste > Run.
-- Safe to re-run (uses IF NOT EXISTS). Later changes should be added as new, dated migration files.

-- ---------- staff ----------
create table if not exists admin_users (
  id uuid primary key default gen_random_uuid(),
  email text not null,
  password_hash text,
  display_name varchar(120) not null,
  role varchar(30) not null check (role in ('super_admin','content_editor','sales')),
  is_active boolean not null default true,
  can_export boolean not null default false,
  failed_attempts int not null default 0,
  locked_until timestamptz,
  last_login_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create unique index if not exists admin_users_email_uq on admin_users (lower(email));

create table if not exists sessions (
  id uuid primary key default gen_random_uuid(),
  admin_user_id uuid not null references admin_users(id) on delete cascade,
  token_hash text not null unique,          -- SHA-256 of the cookie token; the raw token is never stored
  csrf_token text not null,
  expires_at timestamptz not null,
  last_seen_at timestamptz,
  created_at timestamptz not null default now()
);
create index if not exists sessions_expires_idx on sessions (expires_at);
create index if not exists sessions_user_idx on sessions (admin_user_id);

-- ---------- content ----------
create table if not exists services (
  id uuid primary key default gen_random_uuid(),
  name varchar(80) not null,
  slug varchar(120) not null unique,
  short_description varchar(220),
  headline varchar(160),
  body text,
  problems jsonb not null default '[]'::jsonb,
  deliverables jsonb not null default '[]'::jsonb,
  process_steps jsonb not null default '[]'::jsonb,
  faqs jsonb not null default '[]'::jsonb,
  icon varchar(20) not null default 'code',
  image_url text,
  image_alt varchar(200),
  seo_title varchar(70),
  seo_description varchar(180),
  status varchar(20) not null default 'draft' check (status in ('draft','published','archived')),
  sort_order int not null default 0,
  published_at timestamptz,
  created_by uuid references admin_users(id) on delete set null,
  updated_by uuid references admin_users(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists services_public_idx on services (status, sort_order);

create table if not exists projects (
  id uuid primary key default gen_random_uuid(),
  title varchar(120) not null,
  slug varchar(120) not null unique,
  service_slug varchar(120),                 -- which service/type this project belongs to ('other' for custom)
  project_type varchar(60),                  -- display label for the type
  summary varchar(300),
  description text,
  images jsonb not null default '[]'::jsonb, -- up to 4: [{ "url": "...", "alt": "..." }]
  link_url text,
  link_label varchar(40),
  year int,
  tags jsonb not null default '[]'::jsonb,
  is_sample boolean not null default false,
  featured boolean not null default false,
  status varchar(20) not null default 'draft' check (status in ('draft','published','archived')),
  sort_order int not null default 0,
  published_at timestamptz,
  created_by uuid references admin_users(id) on delete set null,
  updated_by uuid references admin_users(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists projects_public_idx on projects (status, sort_order);
create index if not exists projects_type_idx on projects (service_slug);

create table if not exists products (
  id uuid primary key default gen_random_uuid(),
  name varchar(100) not null,
  slug varchar(120) not null unique,
  summary varchar(240),
  description text,
  sector varchar(80),
  lifecycle_status varchar(30) not null default 'concept' check (lifecycle_status in ('concept','in_development','available','archived')),
  cta_label varchar(80),
  cta_url text,
  image_url text,
  image_alt varchar(200),
  disclosure varchar(300),
  status varchar(20) not null default 'draft' check (status in ('draft','published','archived')),
  sort_order int not null default 0,
  published_at timestamptz,
  created_by uuid references admin_users(id) on delete set null,
  updated_by uuid references admin_users(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists products_public_idx on products (status, sort_order);

create table if not exists articles (
  id uuid primary key default gen_random_uuid(),
  title varchar(120) not null,
  slug varchar(160) not null unique,
  excerpt varchar(300),
  body text,
  author_name varchar(120) not null default 'XIX BASE team',
  category varchar(80),
  tags jsonb not null default '[]'::jsonb,
  image_url text,
  image_alt varchar(200),
  is_sample boolean not null default false,
  status varchar(20) not null default 'draft' check (status in ('draft','published','archived')),
  sort_order int not null default 0,
  published_at timestamptz,
  created_by uuid references admin_users(id) on delete set null,
  updated_by uuid references admin_users(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists articles_public_idx on articles (status, published_at desc);

create table if not exists faqs (
  id uuid primary key default gen_random_uuid(),
  question varchar(200) not null,
  answer text not null,
  status varchar(20) not null default 'draft' check (status in ('draft','published')),
  sort_order int not null default 0,
  published_at timestamptz,
  created_by uuid references admin_users(id) on delete set null,
  updated_by uuid references admin_users(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists site_settings (
  id uuid primary key default gen_random_uuid(),
  key varchar(100) not null unique,
  value jsonb not null,
  updated_by uuid references admin_users(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- ---------- leads ----------
create table if not exists enquiries (
  id uuid primary key default gen_random_uuid(),
  reference_code varchar(24) not null unique,
  full_name varchar(100) not null,
  email varchar(254) not null,
  organization varchar(120),
  phone varchar(40),
  service_id uuid references services(id) on delete set null,
  service_label varchar(120) not null,       -- preserved even if the service is later renamed/removed
  project_summary text not null,
  budget_range varchar(60),
  desired_timeline varchar(60),
  preferred_contact_method varchar(20),
  privacy_notice_version varchar(30) not null,
  status varchar(20) not null default 'new' check (status in ('new','in_review','qualified','proposal','won','lost','closed')),
  assigned_to uuid references admin_users(id) on delete set null,
  source_path text,
  email_status varchar(20) not null default 'pending' check (email_status in ('pending','sent','failed','skipped')),
  email_attempts int not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  closed_at timestamptz
);
create index if not exists enquiries_status_created_idx on enquiries (status, created_at desc);
create index if not exists enquiries_assigned_status_idx on enquiries (assigned_to, status);
create index if not exists enquiries_created_idx on enquiries (created_at desc);
create index if not exists enquiries_email_idx on enquiries (email, created_at desc);

create table if not exists enquiry_notes (
  id uuid primary key default gen_random_uuid(),
  enquiry_id uuid not null references enquiries(id) on delete cascade,
  author_id uuid references admin_users(id) on delete set null,
  note text not null,
  created_at timestamptz not null default now()
);
create index if not exists enquiry_notes_enq_idx on enquiry_notes (enquiry_id, created_at desc);

create table if not exists enquiry_events (
  id uuid primary key default gen_random_uuid(),
  enquiry_id uuid not null references enquiries(id) on delete cascade,
  actor_id uuid references admin_users(id) on delete set null,
  event_type varchar(40) not null,
  old_value jsonb,
  new_value jsonb,
  created_at timestamptz not null default now()
);
create index if not exists enquiry_events_enq_idx on enquiry_events (enquiry_id, created_at desc);

-- ---------- operations ----------
create table if not exists audit_logs (
  id uuid primary key default gen_random_uuid(),
  actor_id uuid,
  actor_label text,
  action varchar(80) not null,
  resource_type varchar(60) not null,
  resource_id uuid,
  outcome varchar(20) not null default 'success',
  ip_hash text,
  user_agent_summary text,
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);
create index if not exists audit_created_idx on audit_logs (created_at desc);
create index if not exists audit_actor_idx on audit_logs (actor_id, created_at desc);
create index if not exists audit_resource_idx on audit_logs (resource_type, resource_id);

create table if not exists media (
  id uuid primary key default gen_random_uuid(),
  url text not null,
  path text not null,
  mime varchar(60) not null,
  size_bytes int not null,
  alt varchar(200),
  original_name varchar(80),
  uploaded_by uuid references admin_users(id) on delete set null,
  created_at timestamptz not null default now()
);
create index if not exists media_created_idx on media (created_at desc);

-- ---------- lock the tables to the public/anon key ----------
-- RLS ON with NO policies = the public (anon) key can read/write NOTHING.
-- Only the server (service-role key) can touch data, and it enforces roles itself.
alter table admin_users enable row level security;
alter table sessions enable row level security;
alter table services enable row level security;
alter table projects enable row level security;
alter table products enable row level security;
alter table articles enable row level security;
alter table faqs enable row level security;
alter table site_settings enable row level security;
alter table enquiries enable row level security;
alter table enquiry_notes enable row level security;
alter table enquiry_events enable row level security;
alter table audit_logs enable row level security;
alter table media enable row level security;

-- ---------- storage bucket for admin uploads ----------
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('media', 'media', true, 5242880, array['image/jpeg','image/png','image/webp','image/gif'])
on conflict (id) do nothing;
