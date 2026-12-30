-- الأساس: الجداول التي يستخدمها التطبيق + سياسات RLS.
-- آمن للتشغيل على قاعدة موجودة: لا يُنشئ الجداول إذا كانت موجودة.
-- تنبيه: إذا كانت لديك سياسات قديمة بأسماء أخرى تسمح للمستخدم بالكتابة،
-- احذفها يدويًا من Supabase Dashboard > Authentication > Policies.

create extension if not exists pgcrypto with schema extensions;

create table if not exists public.membership_tiers (
  id bigint generated always as identity primary key,
  name text not null,
  price numeric(10,2) not null default 0,
  voucher_value numeric(10,2) not null default 0,
  discount_percent numeric(5,2) not null default 0,
  created_at timestamptz not null default now()
);

create table if not exists public.subscriptions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  tier_id bigint references public.membership_tiers(id),
  status text not null default 'active',
  starts_at timestamptz not null default now(),
  ends_at timestamptz,
  created_at timestamptz not null default now()
);

create table if not exists public.wallet_vouchers (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  code text not null unique,
  title text,
  value numeric(10,2) not null default 0,
  status text not null default 'available',
  expires_at date,
  created_at timestamptz not null default now()
);

create table if not exists public.loyalty_ledger (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  points integer not null,
  source text,
  reference_id text,
  created_at timestamptz not null default now()
);

-- المدير يُعرَّف من app_metadata فقط (لا يستطيع المستخدم تعديلها من المتصفح).
create or replace function public.is_admin()
returns boolean
language sql
stable
as $$
  select coalesce(auth.jwt() -> 'app_metadata' ->> 'role', '') = 'admin'
$$;

alter table public.membership_tiers enable row level security;
alter table public.subscriptions enable row level security;
alter table public.wallet_vouchers enable row level security;
alter table public.loyalty_ledger enable row level security;

-- الباقات: قراءة للجميع (الأسعار عامة)، والتعديل للمدير فقط.
drop policy if exists tiers_public_read on public.membership_tiers;
create policy tiers_public_read on public.membership_tiers
  for select using (true);
drop policy if exists tiers_admin_write on public.membership_tiers;
create policy tiers_admin_write on public.membership_tiers
  for all to authenticated using (public.is_admin()) with check (public.is_admin());

-- الاشتراكات والقسائم والنقاط: العضو يقرأ بياناته فقط، والكتابة للمدير أو للخادم.
drop policy if exists subscriptions_read_own on public.subscriptions;
create policy subscriptions_read_own on public.subscriptions
  for select to authenticated using (user_id = (select auth.uid()) or public.is_admin());
drop policy if exists subscriptions_admin_write on public.subscriptions;
create policy subscriptions_admin_write on public.subscriptions
  for all to authenticated using (public.is_admin()) with check (public.is_admin());

drop policy if exists vouchers_read_own on public.wallet_vouchers;
create policy vouchers_read_own on public.wallet_vouchers
  for select to authenticated using (user_id = (select auth.uid()) or public.is_admin());
drop policy if exists vouchers_admin_write on public.wallet_vouchers;
create policy vouchers_admin_write on public.wallet_vouchers
  for all to authenticated using (public.is_admin()) with check (public.is_admin());

drop policy if exists loyalty_read_own on public.loyalty_ledger;
create policy loyalty_read_own on public.loyalty_ledger
  for select to authenticated using (user_id = (select auth.uid()) or public.is_admin());
drop policy if exists loyalty_admin_write on public.loyalty_ledger;
create policy loyalty_admin_write on public.loyalty_ledger
  for all to authenticated using (public.is_admin()) with check (public.is_admin());
