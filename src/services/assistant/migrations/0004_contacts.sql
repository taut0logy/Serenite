create table contacts (
  id uuid primary key,
  user_id text not null,
  channel text not null check (channel in ('sms', 'email')),
  state text not null default 'invited'
    check (state in ('invited', 'accepted', 'declined', 'blocked')),
  locale text not null check (locale in ('en', 'bn')),
  key_id text not null,
  sealed bytea not null,
  phone_idx bytea,
  email_idx bytea,
  created_at timestamptz not null default now()
);
create index contacts_user_idx on contacts (user_id);
create unique index contacts_phone_uq on contacts (user_id, phone_idx) where phone_idx is not null;
create unique index contacts_email_uq on contacts (user_id, email_idx) where email_idx is not null;

create table contact_invites (
  token_hash bytea primary key,
  contact_id uuid not null references contacts (id) on delete cascade,
  expires_at timestamptz not null,
  used_at timestamptz
);

create table contact_blocks (idx bytea primary key);
