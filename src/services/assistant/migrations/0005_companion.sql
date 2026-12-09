alter table persona add column companion text;
update persona set companion = 'layla';
alter table persona alter column companion set not null;
alter table persona add constraint persona_companion_check check (companion in ('faisal', 'layla'));
alter table persona drop column name;
