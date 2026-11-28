-- Glowleaf creator outreach: core schema

create table if not exists campaigns (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  file_name text,
  status text not null default 'active', -- active | complete | rejected
  manager_emails text[] not null default '{}',
  validation_errors jsonb not null default '[]',
  warnings jsonb not null default '[]',
  simulated boolean not null default false,
  summary_text text,
  summary_sent_at timestamptz,
  completed_at timestamptz
);

create table if not exists creators (
  id uuid primary key default gen_random_uuid(),
  campaign_id uuid not null references campaigns(id) on delete cascade,
  creator_id text not null,
  name text,
  email text,
  niche text,
  standard_fee numeric,
  max_fee numeric
);
create index if not exists creators_campaign_idx on creators(campaign_id);

create table if not exists invitations (
  id uuid primary key default gen_random_uuid(),
  campaign_id uuid not null references campaigns(id) on delete cascade,
  position int not null default 0,
  invite_id text not null,
  creator_id text not null,
  creator_name text,
  creator_email text,
  niche text,
  campaign_name text,
  deliverables text,
  post_deadline text,
  manager_email text,
  standard_fee numeric,
  max_fee numeric,
  -- negotiation state
  state text not null default 'awaiting_reply', -- awaiting_reply | confirmed | declined | no_response | escalated
  stage text not null default 'invite',          -- invite | counter | clarification
  offered_fee numeric,
  agreed_fee numeric,
  countered boolean not null default false,
  clarification_asked boolean not null default false,
  reminder_sent boolean not null default false,
  opted_out boolean not null default false,
  escalation_reason text,
  outcome_reason text,
  next_action_at timestamptz,
  last_activity_at timestamptz not null default now(),
  created_at timestamptz not null default now()
);
create index if not exists invitations_campaign_idx on invitations(campaign_id);
create index if not exists invitations_invite_idx on invitations(invite_id);
create index if not exists invitations_due_idx on invitations(state, next_action_at);

create table if not exists emails (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  campaign_id uuid references campaigns(id) on delete cascade,
  invitation_id uuid references invitations(id) on delete cascade,
  invite_id text,
  direction text not null,          -- outbound | inbound
  kind text not null,               -- invite | reminder | clarification | counter | confirmation | decline | holding | escalation | summary | validation_error | creator_reply
  from_address text,
  to_address text,
  subject text not null,
  body text not null,
  delivery text not null default 'logged', -- logged | sent | failed | received
  provider_id text,
  error text,
  ai jsonb
);
create index if not exists emails_campaign_idx on emails(campaign_id, created_at);

create table if not exists events (
  id bigint generated always as identity primary key,
  created_at timestamptz not null default now(),
  campaign_id uuid references campaigns(id) on delete cascade,
  invite_id text,
  type text not null,
  message text not null,
  data jsonb
);
create index if not exists events_campaign_idx on events(campaign_id, created_at);

-- Server uses the service-role key; lock tables down for anon access.
alter table campaigns enable row level security;
alter table creators enable row level security;
alter table invitations enable row level security;
alter table emails enable row level security;
alter table events enable row level security;
