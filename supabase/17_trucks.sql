-- JJCON SetUp · the event's truck list
-- Run once, in Supabase → SQL Editor → New query → paste → Run, BEFORE the app update that adds
-- Settings → Trucks goes live (that update reads this table as soon as it opens).
--
-- Trucks get one shared list for the event: T1, T2, T3… in the order they are loaded. The colour and
-- a note (plate, driver, company) are added when they're known. Each material line points at a truck
-- on this list, so renumbering a truck or adding its colour shows on every line straight away.
--
-- Any truck already typed on a line ("T Red", "T Blue"…) is moved onto the new list: each different
-- one becomes a truck with that colour, numbered T1, T2… in alphabetical order, and its lines stay on it.
-- Nothing else is changed.
--
-- Who can do what:
--   admins                              add, renumber, colour, note and remove trucks
--   admins and the sector's editors     put a line on a truck (same as before)
--   everyone else signed in and active  sees the trucks; changes to the list are refused

begin;

create table trucks (
  id          text primary key default ('tr-' || substr(md5(gen_random_uuid()::text), 1, 7)),
  number      integer not null check (number > 0),
  color       text check (char_length(color) <= 40),
  note        text check (char_length(note) <= 200),
  created_at  timestamptz not null default now()
);

alter table trucks enable row level security;
grant select, insert, update, delete on trucks to authenticated;
create policy "team members: data switch" on trucks for all to authenticated
  using (public.is_member()) with check (public.is_member());

-- Trucks: admins only, the same way as the People list.
create function public.guard_trucks() returns trigger
language plpgsql as $$
begin
  if not public.by_app_user() or public.my_role() = 'admin' then return coalesce(new, old); end if;
  if tg_op = 'INSERT' and exists (select 1 from trucks where id = new.id) then return new; end if;
  if tg_op = 'UPDATE' then return public.keep_only(new, old, '{}'); end if;
  perform public.refuse('Only an admin can change the truck list.');
  return null;
end $$;

create trigger guard before insert or update or delete on trucks
  for each row execute function public.guard_trucks();

-- Move trucks already typed on lines onto the list.
insert into trucks (id, number, color)
select 'tr-' || left(md5(v), 12),
       row_number() over (order by v),
       nullif(trim(regexp_replace(v, '^\s*T\s+', '', 'i')), '')
from (select distinct trim(truck) as v from material_items where nullif(trim(truck), '') is not null) x;

update material_items set truck = case when nullif(trim(truck), '') is null then null
                                       else 'tr-' || left(md5(trim(truck)), 12) end
where truck is not null;

-- A line now points at a truck. Removing a truck puts its lines back to "not assigned yet".
alter table material_items
  add constraint material_items_truck_fk foreign key (truck) references trucks (id) on delete set null;

commit;

select (select count(*) from trucks) as trucks_made,
       (select count(*) from material_items where truck is not null) as lines_on_a_truck,
       (select count(*) from material_items) as material_lines_kept;
