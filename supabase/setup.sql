create extension if not exists pgcrypto;

create table if not exists public.media (
  id uuid primary key default gen_random_uuid(),
  title text not null check (char_length(title) between 1 and 120),
  description text not null default '' check (char_length(description) <= 500),
  category text not null check (category in ('achievement', 'project', 'other')),
  academic_period text not null default 'Final'
    check (academic_period in ('Prelim', 'Midterm', 'Pre-Final', 'Final')),
  content_type text not null,
  file_name text not null,
  storage_path text not null unique,
  url text not null,
  owner_uid uuid not null references auth.users(id) on delete cascade,
  created_at timestamptz not null default now()
);

alter table public.media
  add column if not exists academic_period text not null default 'Final'
  check (academic_period in ('Prelim', 'Midterm', 'Pre-Final', 'Final'));

alter table public.media enable row level security;

grant usage on schema public to anon, authenticated;
grant select on public.media to anon, authenticated;
grant insert, update, delete on public.media to authenticated;

drop policy if exists "Public can read portfolio media records" on public.media;
create policy "Public can read portfolio media records"
  on public.media for select
  to anon, authenticated
  using (true);

drop policy if exists "Admin can add portfolio media records" on public.media;
create policy "Admin can add portfolio media records"
  on public.media for insert
  to authenticated
  with check (
    auth.uid() = 'REPLACE_WITH_ADMIN_USER_ID'::uuid
    and owner_uid = auth.uid()
  );

drop policy if exists "Admin can update portfolio media records" on public.media;
create policy "Admin can update portfolio media records"
  on public.media for update
  to authenticated
  using (
    auth.uid() = 'REPLACE_WITH_ADMIN_USER_ID'::uuid
    and owner_uid = auth.uid()
  )
  with check (
    auth.uid() = 'REPLACE_WITH_ADMIN_USER_ID'::uuid
    and owner_uid = auth.uid()
  );

drop policy if exists "Admin can delete portfolio media records" on public.media;
create policy "Admin can delete portfolio media records"
  on public.media for delete
  to authenticated
  using (
    auth.uid() = 'REPLACE_WITH_ADMIN_USER_ID'::uuid
    and owner_uid = auth.uid()
  );

insert into storage.buckets (id, name, public, file_size_limit)
values ('portfolio-media', 'portfolio-media', true, 52428800)
on conflict (id) do update
set public = excluded.public,
    file_size_limit = excluded.file_size_limit;

drop policy if exists "Public can read portfolio media files" on storage.objects;
create policy "Public can read portfolio media files"
  on storage.objects for select
  to anon, authenticated
  using (bucket_id = 'portfolio-media');

drop policy if exists "Admin can upload portfolio media files" on storage.objects;
create policy "Admin can upload portfolio media files"
  on storage.objects for insert
  to authenticated
  with check (
    bucket_id = 'portfolio-media'
    and auth.uid() = 'REPLACE_WITH_ADMIN_USER_ID'::uuid
    and (storage.foldername(name))[1] = auth.uid()::text
  );

drop policy if exists "Admin can delete portfolio media files" on storage.objects;
create policy "Admin can delete portfolio media files"
  on storage.objects for delete
  to authenticated
  using (
    bucket_id = 'portfolio-media'
    and auth.uid() = 'REPLACE_WITH_ADMIN_USER_ID'::uuid
    and (storage.foldername(name))[1] = auth.uid()::text
  );
