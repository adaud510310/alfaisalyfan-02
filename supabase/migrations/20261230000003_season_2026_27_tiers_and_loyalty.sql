-- موسم 2026/2027:
--   1) فئات العضوية المعتمدة: شبل العنابي، العنابي، نخبة العنابي.
--   2) برنامج ولاء العنابي: مكافآت حسب عدد المباريات التي حضرها العضو على أرض الفيصلي.

-- 1) الفئات ------------------------------------------------------------------------
-- السماح بتحديث slug حتى لو كانت هناك أكواد تفعيل مرتبطة به.
alter table public.activation_codes drop constraint if exists activation_codes_tier_slug_fkey;
alter table public.activation_codes
  add constraint activation_codes_tier_slug_fkey
  foreign key (tier_slug) references public.membership_tiers (slug) on update cascade;

update public.membership_tiers set slug = 'cub', name = 'شبل العنابي', price = 390, discount_percent = 10, voucher_value = 0
where slug = 'base';
update public.membership_tiers set slug = 'annabi', name = 'العنابي', price = 1000, discount_percent = 15, voucher_value = 0
where slug = 'plus';
update public.membership_tiers set slug = 'elite', name = 'نخبة العنابي', price = 3000, discount_percent = 20, voucher_value = 0
where slug = 'legendary';

insert into public.membership_tiers (slug, name, price, voucher_value, discount_percent)
select v.slug, v.name, v.price, 0, v.discount_percent
from (values
  ('cub', 'شبل العنابي', 390, 10),
  ('annabi', 'العنابي', 1000, 15),
  ('elite', 'نخبة العنابي', 3000, 20)
) as v(slug, name, price, discount_percent)
where not exists (select 1 from public.membership_tiers t where t.slug = v.slug);

-- 2) برنامج ولاء العنابي --------------------------------------------------------------
create table if not exists public.matches (
  id bigint generated always as identity primary key,
  season text not null default '2026/2027',
  opponent text not null,
  competition text not null default 'دوري روشن السعودي',
  match_date date not null,
  created_at timestamptz not null default now()
);

-- حضور العضو (يُسجَّل من بيانات مسح التذاكر عند بوابات الدخول).
create table if not exists public.match_attendance (
  match_id bigint not null references public.matches (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  source text not null default 'gate_scan',
  recorded_at timestamptz not null default now(),
  primary key (match_id, user_id)
);
create index if not exists match_attendance_user on public.match_attendance (user_id);

create table if not exists public.loyalty_milestones (
  matches_required integer primary key check (matches_required > 0),
  free_tickets integer not null check (free_tickets > 0)
);
insert into public.loyalty_milestones (matches_required, free_tickets)
values (5, 1), (10, 2), (15, 5)
on conflict (matches_required) do nothing;

create table if not exists public.loyalty_rewards (
  id bigint generated always as identity primary key,
  user_id uuid not null references auth.users (id) on delete cascade,
  season text not null,
  matches_required integer not null references public.loyalty_milestones (matches_required),
  free_tickets integer not null,
  status text not null default 'pending' check (status in ('pending', 'issued')),
  issued_at timestamptz,
  created_at timestamptz not null default now(),
  unique (user_id, season, matches_required)
);

alter table public.matches enable row level security;
alter table public.match_attendance enable row level security;
alter table public.loyalty_milestones enable row level security;
alter table public.loyalty_rewards enable row level security;

drop policy if exists matches_read on public.matches;
create policy matches_read on public.matches for select to authenticated using (true);
drop policy if exists matches_admin_write on public.matches;
create policy matches_admin_write on public.matches
  for all to authenticated using (public.is_admin()) with check (public.is_admin());

drop policy if exists attendance_read_own on public.match_attendance;
create policy attendance_read_own on public.match_attendance
  for select to authenticated using (user_id = (select auth.uid()) or public.is_admin());
drop policy if exists attendance_admin_delete on public.match_attendance;
create policy attendance_admin_delete on public.match_attendance
  for delete to authenticated using (public.is_admin());

drop policy if exists milestones_public_read on public.loyalty_milestones;
create policy milestones_public_read on public.loyalty_milestones for select using (true);
drop policy if exists milestones_admin_write on public.loyalty_milestones;
create policy milestones_admin_write on public.loyalty_milestones
  for all to authenticated using (public.is_admin()) with check (public.is_admin());

drop policy if exists rewards_read_own on public.loyalty_rewards;
create policy rewards_read_own on public.loyalty_rewards
  for select to authenticated using (user_id = (select auth.uid()) or public.is_admin());
drop policy if exists rewards_admin_update on public.loyalty_rewards;
create policy rewards_admin_update on public.loyalty_rewards
  for update to authenticated using (public.is_admin()) with check (public.is_admin());

-- عند تسجيل حضور: تُمنح تلقائيًا كل مكافأة وصل العضو إلى عدد مبارياتها في نفس الموسم.
create or replace function public.grant_loyalty_rewards()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_season text;
  v_count integer;
begin
  select season into v_season from public.matches where id = new.match_id;

  select count(*) into v_count
  from public.match_attendance a
  join public.matches m on m.id = a.match_id
  where a.user_id = new.user_id and m.season = v_season;

  insert into public.loyalty_rewards (user_id, season, matches_required, free_tickets)
  select new.user_id, v_season, l.matches_required, l.free_tickets
  from public.loyalty_milestones l
  where l.matches_required <= v_count
  on conflict (user_id, season, matches_required) do nothing;

  return new;
end;
$$;

drop trigger if exists match_attendance_grant_rewards on public.match_attendance;
create trigger match_attendance_grant_rewards
  after insert on public.match_attendance
  for each row execute function public.grant_loyalty_rewards();

-- المدير يلصق قائمة البريد الإلكتروني من بيانات مسح البوابات لمباراة معينة.
create or replace function public.record_match_attendance(p_match_id bigint, p_contacts text[])
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_contact text;
  v_user uuid;
  v_rows integer;
  v_recorded integer := 0;
  v_duplicates integer := 0;
  v_missing text[] := '{}';
begin
  if not public.is_admin() then
    raise exception 'not authorized' using errcode = '42501';
  end if;
  if not exists (select 1 from public.matches where id = p_match_id) then
    raise exception 'match % not found', p_match_id;
  end if;

  foreach v_contact in array coalesce(p_contacts, '{}') loop
    v_contact := trim(v_contact);
    continue when v_contact = '';

    if position('@' in v_contact) > 0 then
      v_user := public.find_user_by_contact(v_contact, null);
    else
      v_user := public.find_user_by_contact(null, v_contact);
    end if;

    if v_user is null then
      v_missing := v_missing || v_contact;
      continue;
    end if;

    insert into public.match_attendance (match_id, user_id, source)
    values (p_match_id, v_user, 'gate_scan')
    on conflict do nothing;
    get diagnostics v_rows = row_count;

    if v_rows = 1 then v_recorded := v_recorded + 1; else v_duplicates := v_duplicates + 1; end if;
  end loop;

  return jsonb_build_object('recorded', v_recorded, 'duplicates', v_duplicates, 'not_found', to_jsonb(v_missing));
end;
$$;

-- قائمة المكافآت مع بيانات التواصل (للمدير فقط) لإصدار التذاكر المجانية.
create or replace function public.admin_loyalty_rewards(p_season text)
returns table (
  id bigint, email text, full_name text, matches_required integer, free_tickets integer,
  status text, created_at timestamptz, issued_at timestamptz
)
language sql
stable
security definer
set search_path = public, auth
as $$
  select r.id, u.email::text, u.raw_user_meta_data ->> 'full_name', r.matches_required, r.free_tickets,
         r.status, r.created_at, r.issued_at
  from public.loyalty_rewards r
  join auth.users u on u.id = r.user_id
  where public.is_admin() and r.season = p_season
  order by (r.status = 'pending') desc, r.created_at desc
$$;

-- مؤشرات البرنامج: المسجلون (المستهدف 200 بنهاية الموسم) والحضور.
create or replace function public.admin_loyalty_stats(p_season text)
returns jsonb
language sql
stable
security definer
set search_path = public, auth
as $$
  select case when not public.is_admin() then null else jsonb_build_object(
    'registered_users', (select count(*) from auth.users where email_confirmed_at is not null),
    'attending_users', (select count(distinct a.user_id) from public.match_attendance a join public.matches m on m.id = a.match_id where m.season = p_season),
    'total_attendance', (select count(*) from public.match_attendance a join public.matches m on m.id = a.match_id where m.season = p_season),
    'matches', (select count(*) from public.matches where season = p_season),
    'pending_rewards', (select count(*) from public.loyalty_rewards where season = p_season and status = 'pending')
  ) end
$$;

revoke all on function public.grant_loyalty_rewards() from public, anon, authenticated;
revoke all on function public.record_match_attendance(bigint, text[]) from public, anon;
revoke all on function public.admin_loyalty_rewards(text) from public, anon;
revoke all on function public.admin_loyalty_stats(text) from public, anon;
grant execute on function public.record_match_attendance(bigint, text[]) to authenticated;
grant execute on function public.admin_loyalty_rewards(text) to authenticated;
grant execute on function public.admin_loyalty_stats(text) to authenticated;
