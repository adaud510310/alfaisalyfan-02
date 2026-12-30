-- عضويات الأشبال: عضوية مستقلة لكل طفل داخل حساب ولي الأمر.
--   - لا تستبدل عضوية ولي الأمر ولا عضوية شبل آخر.
--   - ولي الأمر يُدخل اسم الطفل وتاريخ ميلاده بعد التفعيل (مرة واحدة)، ويظهر على البطاقة.

alter table public.membership_tiers
  add column if not exists is_child boolean not null default false;
update public.membership_tiers set is_child = true where slug = 'cub';

alter table public.subscriptions
  add column if not exists is_child boolean not null default false,
  add column if not exists member_name text,
  add column if not exists member_birthdate date;

-- عضوية واحدة نشطة للبالغ، وعدد غير محدود من عضويات الأشبال.
drop index if exists public.subscriptions_one_active_per_user;
do $$
begin
  create unique index subscriptions_one_active_per_user
    on public.subscriptions (user_id) where status = 'active' and not is_child;
exception when unique_violation then
  raise notice 'يوجد مستخدمون لديهم أكثر من اشتراك نشط. نظّف البيانات ثم أعد إنشاء الفهرس subscriptions_one_active_per_user.';
end $$;

create or replace function public.activate_membership(
  p_user_id uuid, p_tier_slug text, p_source text, p_source_ref text
)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_tier public.membership_tiers%rowtype;
  v_current public.subscriptions%rowtype;
  v_base timestamptz := now();
begin
  perform pg_advisory_xact_lock(hashtext('membership:' || p_user_id::text));

  if exists (select 1 from public.subscriptions where source = p_source and source_ref = p_source_ref) then
    return;
  end if;

  select * into v_tier from public.membership_tiers where slug = p_tier_slug;
  if not found then
    raise exception 'unknown membership tier: %', p_tier_slug;
  end if;

  -- عضوية شبل: سجل مستقل دائمًا، لا يمس عضوية ولي الأمر ولا الأشبال الآخرين.
  if v_tier.is_child then
    insert into public.subscriptions (user_id, tier_id, status, starts_at, ends_at, source, source_ref, is_child)
    values (p_user_id, v_tier.id, 'active', now(), now() + make_interval(months => v_tier.duration_months), p_source, p_source_ref, true);
    return;
  end if;

  select * into v_current from public.subscriptions
  where user_id = p_user_id and status = 'active' and not is_child
  order by ends_at desc nulls last
  limit 1;

  if found then
    if v_current.ends_at > now() then
      v_base := v_current.ends_at;
    end if;
    update public.subscriptions set status = 'superseded'
    where user_id = p_user_id and status = 'active' and not is_child;
  end if;

  insert into public.subscriptions (user_id, tier_id, status, starts_at, ends_at, source, source_ref)
  values (p_user_id, v_tier.id, 'active', now(), v_base + make_interval(months => v_tier.duration_months), p_source, p_source_ref);
end;
$$;

-- يرجع slug أيضًا حتى يعرف التطبيق أن البطاقة لشبل ويطلب اسمه.
create or replace function public.redeem_activation_code(p_code text)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
  v_code text;
  v_row public.activation_codes%rowtype;
  v_error text;
  v_tier public.membership_tiers%rowtype;
begin
  if v_uid is null then
    return jsonb_build_object('ok', false, 'error', 'not_authenticated');
  end if;

  if (select count(*) from public.code_redeem_attempts
      where user_id = v_uid and attempted_at > now() - interval '15 minutes') >= 5 then
    return jsonb_build_object('ok', false, 'error', 'too_many_attempts');
  end if;

  v_code := upper(regexp_replace(coalesce(p_code, ''), '[^A-Za-z0-9]', '', 'g'));
  if length(v_code) = 11 and left(v_code, 3) = 'FSL' then
    v_code := 'FSL-' || substr(v_code, 4, 4) || '-' || substr(v_code, 8, 4);
  end if;

  select * into v_row from public.activation_codes where code = v_code for update;
  if not found then
    v_error := 'invalid';
  elsif v_row.status = 'redeemed' then
    v_error := 'already_redeemed';
  elsif v_row.status <> 'available' then
    v_error := 'invalid';
  end if;

  if v_error is not null then
    insert into public.code_redeem_attempts (user_id) values (v_uid);
    return jsonb_build_object('ok', false, 'error', v_error);
  end if;

  update public.activation_codes
  set status = 'redeemed', redeemed_by = v_uid, redeemed_at = now()
  where code = v_code;

  perform public.activate_membership(v_uid, v_row.tier_slug, 'code', v_code);

  select * into v_tier from public.membership_tiers where slug = v_row.tier_slug;
  return jsonb_build_object('ok', true, 'tier', v_tier.name, 'slug', v_tier.slug, 'is_child', v_tier.is_child);
end;
$$;

-- ولي الأمر يُدخل اسم الشبل وتاريخ ميلاده مرة واحدة (التعديل بعدها عبر الإدارة فقط،
-- حتى لا تُنقل البطاقة من طفل لآخر).
create or replace function public.set_child_member_details(p_subscription_id uuid, p_name text, p_birthdate date)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
  v_sub public.subscriptions%rowtype;
  v_name text := btrim(regexp_replace(coalesce(p_name, ''), '\s+', ' ', 'g'));
begin
  if v_uid is null then
    return jsonb_build_object('ok', false, 'error', 'not_authenticated');
  end if;

  select * into v_sub from public.subscriptions
  where id = p_subscription_id and user_id = v_uid and is_child and status = 'active'
  for update;
  if not found then
    return jsonb_build_object('ok', false, 'error', 'not_found');
  end if;
  if v_sub.member_name is not null then
    return jsonb_build_object('ok', false, 'error', 'already_set');
  end if;
  if char_length(v_name) < 3 or char_length(v_name) > 60 then
    return jsonb_build_object('ok', false, 'error', 'invalid_name');
  end if;
  if p_birthdate is null or p_birthdate > current_date or p_birthdate < current_date - interval '18 years' then
    return jsonb_build_object('ok', false, 'error', 'invalid_birthdate');
  end if;

  update public.subscriptions set member_name = v_name, member_birthdate = p_birthdate
  where id = p_subscription_id;

  return jsonb_build_object('ok', true);
end;
$$;

revoke all on function public.set_child_member_details(uuid, text, date) from public, anon;
grant execute on function public.set_child_member_details(uuid, text, date) to authenticated;
revoke all on function public.activate_membership(uuid, text, text, text) from public, anon, authenticated;
grant execute on function public.activate_membership(uuid, text, text, text) to service_role;
revoke all on function public.redeem_activation_code(text) from public, anon;
grant execute on function public.redeem_activation_code(text) to authenticated;
