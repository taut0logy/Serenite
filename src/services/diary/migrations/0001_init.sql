create table entry (
  user_id text not null,
  id uuid not null,
  day date not null,
  revision int not null,
  entry_blob text not null,
  record_blob text,
  updated_at timestamptz not null default now(),
  primary key (user_id, id)
);
create index entry_user_day_idx on entry (user_id, day);

create table rollup (
  user_id text not null,
  kind text not null check (kind in ('week', 'month')),
  start date not null,
  revision int not null,
  blob text not null,
  stale boolean not null default false,
  updated_at timestamptz not null default now(),
  primary key (user_id, kind, start)
);

create table usage (
  user_id text not null,
  bucket text not null,
  count int not null,
  primary key (user_id, bucket)
);
