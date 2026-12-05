create table if not exists public.posters (
  id text primary key,
  title text not null,
  brand text not null,
  car text not null,
  images text[] not null default '{}',
  prices jsonb not null default '{}'::jsonb,
  is_published boolean not null default true,
  sort_order integer not null default 0,
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now()),
  constraint posters_title_not_blank check (btrim(title) <> ''),
  constraint posters_brand_not_blank check (btrim(brand) <> ''),
  constraint posters_car_not_blank check (btrim(car) <> ''),
  constraint posters_prices_object check (jsonb_typeof(prices) = 'object')
);

create table if not exists public.admin_users (
  user_id uuid primary key references auth.users(id) on delete cascade,
  created_at timestamptz not null default timezone('utc', now())
);

create table if not exists public.telegram_admins (
  telegram_user_id bigint primary key,
  created_at timestamptz not null default timezone('utc', now())
);

insert into public.telegram_admins (telegram_user_id)
values (7165931307)
on conflict (telegram_user_id) do nothing;

insert into public.admin_users (user_id)
values ('5da9c76b-313d-4dd8-90de-988343f8bae0')
on conflict (user_id) do nothing;

create or replace function public.is_admin()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1
    from public.admin_users
    where user_id = auth.uid()
  );
$$;

create or replace function public.set_posters_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at = timezone('utc', now());
  return new;
end;
$$;

drop trigger if exists set_posters_updated_at on public.posters;
create trigger set_posters_updated_at
before update on public.posters
for each row
execute function public.set_posters_updated_at();

alter table public.posters enable row level security;
alter table public.admin_users enable row level security;

drop policy if exists "Public can read published posters" on public.posters;
create policy "Public can read published posters"
on public.posters
for select
to anon, authenticated
using (is_published = true);

drop policy if exists "Admins can read all posters" on public.posters;
create policy "Admins can read all posters"
on public.posters
for select
to authenticated
using (public.is_admin());

drop policy if exists "Admins can insert posters" on public.posters;
create policy "Admins can insert posters"
on public.posters
for insert
to authenticated
with check (public.is_admin());

drop policy if exists "Admins can update posters" on public.posters;
create policy "Admins can update posters"
on public.posters
for update
to authenticated
using (public.is_admin())
with check (public.is_admin());

drop policy if exists "Admins can delete posters" on public.posters;
create policy "Admins can delete posters"
on public.posters
for delete
to authenticated
using (public.is_admin());

drop policy if exists "Only admins can read admin list" on public.admin_users;
create policy "Only admins can read admin list"
on public.admin_users
for select
to authenticated
using (public.is_admin());

revoke all on table public.admin_users from anon, authenticated;
grant select on table public.admin_users to authenticated;

grant select on table public.posters to anon, authenticated;
grant insert, update, delete on table public.posters to authenticated;

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'posters',
  'posters',
  true,
  5242880,
  array['image/jpeg', 'image/png', 'image/webp']
)
on conflict (id) do update
set
  public = excluded.public,
  file_size_limit = excluded.file_size_limit,
  allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists "Public can read poster images" on storage.objects;
create policy "Public can read poster images"
on storage.objects
for select
to anon, authenticated
using (bucket_id = 'posters');

drop policy if exists "Admins can upload poster images" on storage.objects;
create policy "Admins can upload poster images"
on storage.objects
for insert
to authenticated
with check (
  bucket_id = 'posters'
  and public.is_admin()
);

drop policy if exists "Admins can update poster images" on storage.objects;
create policy "Admins can update poster images"
on storage.objects
for update
to authenticated
using (
  bucket_id = 'posters'
  and public.is_admin()
)
with check (
  bucket_id = 'posters'
  and public.is_admin()
);

drop policy if exists "Admins can delete poster images" on storage.objects;
create policy "Admins can delete poster images"
on storage.objects
for delete
to authenticated
using (
  bucket_id = 'posters'
  and public.is_admin()
);

insert into public.posters (
  id,
  title,
  brand,
  car,
  images,
  prices,
  is_published,
  sort_order
)
values (
  'porsche-911-turbo-s-mansory',
  'Porsche 911 Turbo S Mansory',
  'Porsche',
  '911 Turbo S Mansory',
  array['images/poster-placeholder.svg'],
  '{"A4":{"usd":18,"uzs":215000},"A3":{"usd":25,"uzs":300000}}'::jsonb,
  true,
  0
)
on conflict (id) do nothing;
