-- JJCON SetUp · groups within material lists
-- Run once, in Supabase → SQL Editor → New query → paste → Run, BEFORE the app update that adds
-- material list groups goes live (that update reads this table as soon as it opens).
--
-- Lets a material list (Main materials, Computers & network) be split into named groups, such as
-- "Mat Area" or "Scoring Table". Groups are optional: lines in no group stay as they are, so every
-- existing list keeps working as a flat list. Nothing existing is changed or moved.
--
-- Who can do what, the same as for the lines themselves:
--   admins, and editors on sectors they lead or own   add, rename, reorder and remove groups,
--                                                     and move lines between groups
--   everyone else signed in and active                sees the groups; changes to them are refused

begin;

create table material_groups (
  id        text primary key default gen_random_uuid()::text,
  block_id  text not null references content_blocks (id) on delete cascade,
  position  integer not null default 0,
  name      text not null default ''
);
create index material_groups_block on material_groups (block_id, position);

-- Which group a line is in. Empty: the ungrouped lines. Removing a group never deletes its lines.
alter table material_items add column group_id text references material_groups (id) on delete set null;

alter table material_groups enable row level security;
grant select, insert, update, delete on material_groups to authenticated;
create policy "team members: data switch" on material_groups for all to authenticated
  using (public.is_member()) with check (public.is_member());

-- Same guard as list lines: only admins and the sector's editors change groups. For lines, only
-- the tick may be changed by others, so moving a line to another group is for editors too.
create trigger guard before insert or update or delete on material_groups
  for each row execute function public.guard_block_rows('-');

commit;

select count(*) as material_lines_kept from material_items;
