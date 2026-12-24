-- JJCON SetUp · box, pallet and truck on material list lines
-- Run once, in Supabase → SQL Editor → New query → paste → Run, BEFORE the app update that adds the
-- BOX / PALLET / TRUCK columns goes live (that update saves these fields).
--
-- Adds three optional packing details to every material line: the box it's packed in, the pallet the
-- box is on, and the truck the pallet is loaded on ("T Red", "T Blue"…). They start empty on every
-- existing line, which reads as "not assigned yet". Names, quantities and ticks are not touched.
-- The same rules as the rest of a line apply: admins and the sector's editors fill them in; crew can
-- only tick.

begin;

alter table material_items
  add column box    text check (char_length(box) <= 24),
  add column pallet text check (char_length(pallet) <= 24),
  add column truck  text check (char_length(truck) <= 24);

commit;

select count(*) as material_lines_kept from material_items;
