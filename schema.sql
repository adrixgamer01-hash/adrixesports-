drop policy if exists "profiles readable" on public.profiles;
drop policy if exists "profile self update" on public.profiles;
drop policy if exists "published tournaments public" on public.tournaments;
drop policy if exists "admin manages tournaments" on public.tournaments;
drop policy if exists "player sees own applications" on public.applications;
drop policy if exists "player submits own application" on public.applications;
drop policy if exists "admin reviews applications" on public.applications;
drop policy if exists "results readable" on public.results;
drop policy if exists "admin manages results" on public.results;

create policy "profiles readable"
on public.profiles for select to authenticated
using (id = auth.uid() or public.is_admin());

create policy "profile self update"
on public.profiles for update to authenticated
using (id = auth.uid())
with check (id = auth.uid() and role = 'player');

create policy "published tournaments public"
on public.tournaments for select
using (published = true or public.is_admin());

create policy "admin manages tournaments"
on public.tournaments for all to authenticated
using (public.is_admin())
with check (public.is_admin());

create policy "player sees own applications"
on public.applications for select to authenticated
using (user_id = auth.uid() or public.is_admin());

create policy "player submits own application"
on public.applications for insert to authenticated
with check (user_id = auth.uid() and status = 'pending');

create policy "admin reviews applications"
on public.applications for update to authenticated
using (public.is_admin())
with check (public.is_admin());

create policy "results readable"
on public.results for select
using (true);

create policy "admin manages results"
on public.results for all to authenticated
using (public.is_admin())
with check (public.is_admin());
