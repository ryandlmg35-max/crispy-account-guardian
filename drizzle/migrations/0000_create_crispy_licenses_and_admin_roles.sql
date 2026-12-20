create type public.app_role as enum ('admin');

create table public.user_roles (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references auth.users(id) on delete cascade not null,
  role public.app_role not null,
  created_at timestamptz not null default now(),
  unique (user_id, role)
);

create unique index user_roles_single_admin_idx on public.user_roles ((role)) where role = 'admin';
create index user_roles_user_id_idx on public.user_roles (user_id);

grant select on public.user_roles to authenticated;
grant all on public.user_roles to service_role;
alter table public.user_roles enable row level security;

create or replace function public.has_role(_user_id uuid, _role public.app_role)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from public.user_roles
    where user_id = _user_id and role = _role
  )
$$;

revoke execute on function public.has_role(uuid, public.app_role) from public, anon;
grant execute on function public.has_role(uuid, public.app_role) to authenticated, service_role;

create policy "Admins can read their admin role"
on public.user_roles for select to authenticated
using (user_id = (select auth.uid()) and (select public.has_role((select auth.uid()), 'admin')));

create table public.license_users (
  id uuid primary key default gen_random_uuid(),
  username text not null,
  username_normalized text not null,
  password_hash text not null,
  product text not null default 'crispy',
  hwid text,
  is_active boolean not null default true,
  expires_at timestamptz,
  last_login_at timestamptz,
  last_version text,
  login_count integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (product, username_normalized),
  constraint license_users_username_length check (char_length(username) between 1 and 64),
  constraint license_users_product_length check (char_length(product) between 1 and 64),
  constraint license_users_hwid_length check (hwid is null or char_length(hwid) between 1 and 256),
  constraint license_users_login_count_nonnegative check (login_count >= 0)
);

create index license_users_login_lookup_idx on public.license_users (product, username_normalized);
create index license_users_created_at_idx on public.license_users (created_at desc, id);
create index license_users_expires_at_idx on public.license_users (expires_at);

grant select, insert, update, delete on public.license_users to authenticated;
grant all on public.license_users to service_role;
alter table public.license_users enable row level security;

create policy "Admins can view licenses"
on public.license_users for select to authenticated
using ((select public.has_role((select auth.uid()), 'admin')));

create policy "Admins can create licenses"
on public.license_users for insert to authenticated
with check ((select public.has_role((select auth.uid()), 'admin')));

create policy "Admins can update licenses"
on public.license_users for update to authenticated
using ((select public.has_role((select auth.uid()), 'admin')))
with check ((select public.has_role((select auth.uid()), 'admin')));

create policy "Admins can delete licenses"
on public.license_users for delete to authenticated
using ((select public.has_role((select auth.uid()), 'admin')));

create or replace function public.set_updated_at()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

create trigger license_users_set_updated_at
before update on public.license_users
for each row execute function public.set_updated_at();