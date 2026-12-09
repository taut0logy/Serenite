alter table persona add column name_alt text not null default '';
alter table persona add column previous_name text;
alter table persona add column renamed_at timestamptz;
