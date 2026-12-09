create table ladder (
  user_id text primary key,
  level int not null,
  last_hit timestamptz,
  alerted boolean not null default false,
  version int not null default 0
);

create table countdown (
  user_id text primary key references ladder (user_id) on delete cascade,
  conversation_id uuid not null,
  ends_at timestamptz not null,
  status text not null check (status in ('running', 'stopped', 'fired'))
);
create index countdown_due_idx on countdown (ends_at) where status = 'running';

create table alert_log (
  id bigserial primary key,
  user_id text not null,
  contact_id text,
  kind text not null check (kind in ('stopped', 'alerted')),
  at timestamptz not null
);
create index alert_log_user_idx on alert_log (user_id, at);
