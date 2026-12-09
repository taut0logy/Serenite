alter table persona add column voice text not null default 'female' check (voice in ('male', 'female'));
alter table persona alter column voice drop default;
