create table persona (
  user_id text primary key,
  name text not null,
  language text not null check (language in ('bn', 'en', 'mixed')),
  tone text not null check (tone in ('gentle', 'direct')),
  diary_link boolean not null
);

create table notebook (
  user_id text primary key,
  blob text not null,
  revision int not null,
  updated_at timestamptz not null default now()
);

create table conversations (
  id uuid primary key,
  user_id text not null,
  started_at timestamptz not null default now(),
  pending_memory boolean not null default false
);
create index conversations_user_started_idx on conversations (user_id, started_at);

create table turns (
  conversation_id uuid not null references conversations (id) on delete cascade,
  seq int not null,
  blob text not null,
  primary key (conversation_id, seq)
);

create table usage (
  user_id text not null,
  kind text not null,
  bucket text not null,
  count int not null,
  primary key (user_id, kind, bucket)
);
