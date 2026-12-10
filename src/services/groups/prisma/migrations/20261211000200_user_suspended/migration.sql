alter table user_directory
  add column suspended boolean not null default false,
  add column suspended_version bigint not null default 0;
