-- Every email read from the inbox is claimed here first, so a reply is processed exactly once
-- even when the scheduler and the dashboard poll the inbox at the same time.
create table if not exists inbound_messages (
  message_id text primary key,
  created_at timestamptz not null default now(),
  from_address text,
  subject text,
  invite_id text,
  status text not null default 'claimed', -- claimed | processed | ignored | failed
  note text
);
alter table inbound_messages enable row level security;
