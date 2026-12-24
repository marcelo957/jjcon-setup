# Supabase setup

Run these in order, once each, in Supabase → **SQL Editor** → **New query** → paste → **Run**:

1. `01_tables.sql` — the eight tables (people, sectors, content blocks, material items, tasks,
   steps, information rows, photo entries). Row level security is on for all of them with no
   rules yet, so nothing can be read or changed through the public key until step 5.
2. `02_demo_data.sql` — the demo's 5 people and 27 sectors (25 active, 2 archived) with their
   plans, lists, steps and task deadlines. Generated from the app's demo data by
   `app/src/supabase/demoSql.ts`.

3. `03_logins.sql` — step 4a, logins. Links each Supabase login to a person on the People list
   (by email) with a role: admin, editor or crew. The first login linked becomes admin. Adds
   the functions the app calls for "who am I" and for the People page's login list, role
   changes, withdrawing unused invitations and signing someone out everywhere (admins only).
   Run it before creating the first user.

4. `04_storage.sql` — step 3, file storage. A private Storage bucket `floorplans` (PDF only,
   50 MB each), files kept as `<sector>/<plan-G | plan-A | … | custom block id>/<file>.pdf`.
   Anyone signed in and active can view; admins, and editors on the sectors they lead or own, can
   upload and delete. `stored_files()` tells the app what exists, so plan status follows Storage:
   a deleted file (even one deleted from the dashboard) makes that plan outstanding again.
5. `05_data_access.sql` — the data switch. Opens the eight tables to people who are signed in and
   active, so the app reads and saves sectors, people, tasks and check-offs in the database instead
   of each browser. Deactivated people and the public key see nothing. The app still decides what
   each role may change; step 5 moves those rules into the database.
6. `06_lockdown.sql` — step 5, the lockdown. The database itself enforces each role: everyone
   signed in ticks lines and steps and marks packets printed; the person responsible for a task
   writes its delay note and marks it final (editors also move its deadline); editors write the
   content of sectors they lead or own; admins do everything else. A row someone may not add or
   delete is refused with a plain message; in a row they may only partly change, the database keeps
   the original value of the rest. Supabase's own tools (SQL Editor, the invite function) aren't limited.
7. `07_checkoff_scope.sql` — ticks only on your own sectors: admins tick everywhere; editors and crew
   only on sectors they lead or own. A tick anywhere else isn't saved.
8. `12_build_status.sql` — lets the database save the build status set in the app: admins on every
   sector, editors and crew on sectors they lead or own.
9. `13_plan_rotation.sql` — a saved rotation (0, 90, 180, 270° clockwise) for each floorplan and PDF block,
   used by the viewer's rotate button. Display only; the PDF itself is never changed. Anyone signed in
   can turn a plan. Run it before the app update with the rotate button goes live.
10. `14_drop_build_status.sql` — removes the old hand-set sector status. A sector's status (Not started,
   In progress, Complete) is worked out in the app from its required items, so the field isn't used.
   Run it after the app update that stopped using it. 11 and 12 aren't needed after this.
11. `15_material_groups.sql` — optional named groups within material lists ("Mat Area", "Scoring
    Table"…). Lines in no group stay as they are. Run it before the app update with groups goes live.
12. `16_material_logistics.sql` — box, pallet and truck on each material line (optional; empty means
    not assigned yet). Run it before the app update with those columns goes live.
12b. `17_trucks.sql` — the event's truck list (Settings → Trucks): T1, T2… in load order, colour and
    note added later. Moves trucks already typed on lines onto the list. Admins only change the list.
    Run it before the app update with the Trucks page goes live.
13. `functions/invite/index.ts` — step 4b, the **invite** Edge Function the People page calls to
   send (or re-send) an invitation. Deploy it in Supabase → Edge Functions → Deploy a new function
   → Via Editor, named `invite`, with "Verify JWT" left on. Only an active admin can use it; it
   replaces an unused invitation but never touches a login that has been used.
14. `email/invite.html` and `email/reset-password.html` — the wording for Supabase's "Invite user" and
   "Reset password" email templates (Authentication → Emails). Use them: their link opens the app's page,
   which uses the one-time link only when the person presses Continue. Supabase's default link is used up
   by whatever opens it first, so an email scanner checking links makes it "expired" before the person
   arrives.

`08_clear_demo_sectors.sql` deletes the 27 demo sectors and everything in them, keeping people, logins and
any sector added since, to start the real event from empty. It can't be undone.

`09_restore_demo_sectors.sql` undoes it: puts the demo sectors back as step 2 first loaded them (later
changes to them can't be recovered), leaving everything that still exists as it is.

`10_clear_sector_content.sql` empties every sector's content (PDFs, material lists, instructions,
information, photos) and resets tasks to their defaults, keeping the sectors and which blocks they need.
Files already in Storage are deleted by hand in Storage → floorplans. It can't be undone.

`11_reset_build_status.sql` sets every sector's build status back to Not started.

`checks/crew_files.sql` is a read-only check of what the newest crew login sees in floorplan storage.

All scripts run inside a transaction: if anything fails, nothing is left half-created.
Running `01_tables.sql` a second time stops with "relation already exists" and changes nothing.

Task done / not done is deliberately not stored: the app works it out from what exists.
