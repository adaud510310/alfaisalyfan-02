-- بطاقات العضوية عبر متجر زد:
--   شراء منتج «بطاقة عضوية» في زد ← webhook ← تفعيل تلقائي لحساب بنفس البريد،
--   أو إصدار كود تفعيل يدخله العضو في التطبيق.

-- 1) ربط الباقات بمنتجات زد ----------------------------------------------------
alter table public.membership_tiers
  add column if not exists slug text,
  add column if not exists duration_months integer not null default 12,
  add column if not exists zid_product_id text,
  add column if not exists zid_product_url text;

update public.membership_tiers
set slug = case name
  when 'فيصلاوي' then 'base'
  when 'فيصلاوي بلس' then 'plus'
  when 'الفيصلاوي الأسطوري' then 'legendary'
end
where slug is null;

create unique index if not exists membership_tiers_slug_key on public.membership_tiers (slug);
create unique index if not exists membership_tiers_zid_product_key
  on public.membership_tiers (zid_product_id) where zid_product_id is not null;

-- إنشاء الباقات الثلاث إن لم تكن موجودة (عدّل الخصم والقسيمة من لوحة الإدارة).
insert into public.membership_tiers (slug, name, price, voucher_value, discount_percent)
select v.slug, v.name, v.price, v.voucher_value, v.discount_percent
from (values
  ('base', 'فيصلاوي', 115, 30, 5),
  ('plus', 'فيصلاوي بلس', 575, 200, 10),
  ('legendary', 'الفيصلاوي الأسطوري', 2300, 500, 0)
) as v(slug, name, price, voucher_value, discount_percent)
where not exists (select 1 from public.membership_tiers t where t.slug = v.slug);

-- 2) مصدر كل اشتراك (لمنع التكرار وللإلغاء عند الاسترجاع) ----------------------
alter table public.subscriptions
  add column if not exists source text,
  add column if not exists source_ref text;

create unique index if not exists subscriptions_source_ref_key
  on public.subscriptions (source, source_ref) where source_ref is not null;

do $$
begin
  create unique index if not exists subscriptions_one_active_per_user
    on public.subscriptions (user_id) where status = 'active';
exception when unique_violation then
  raise notice 'يوجد مستخدمون لديهم أكثر من اشتراك نشط. نظّف البيانات ثم أعد إنشاء الفهرس subscriptions_one_active_per_user.';
end $$;

-- 3) طلبات زد وأكواد التفعيل -----------------------------------------------------
create table if not exists public.zid_orders (
  zid_order_id text primary key,
  payment_status text,
  order_status text,
  customer_name text,
  customer_email text,
  customer_mobile text,
  matched_user_id uuid references auth.users(id) on delete set null,
  -- received | pending | ignored | activated | activated_with_codes | codes_issued | revoked
  status text not null default 'received',
  error text,
  raw jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.activation_codes (
  code text primary key,
  tier_slug text not null references public.membership_tiers (slug),
  status text not null default 'available' check (status in ('available', 'redeemed', 'void')),
  zid_order_id text references public.zid_orders (zid_order_id),
  unit_index integer,
  redeemed_by uuid references auth.users(id) on delete set null,
  redeemed_at timestamptz,
  created_at timestamptz not null default now(),
  unique (zid_order_id, tier_slug, unit_index)
);

create table if not exists public.code_redeem_attempts (
  id bigint generated always as identity primary key,
  user_id uuid not null,
  attempted_at timestamptz not null default now()
);
create index if not exists code_redeem_attempts_user_time on public.code_redeem_attempts (user_id, attempted_at);

alter table public.zid_orders enable row level security;
alter table public.activation_codes enable row level security;
alter table public.code_redeem_attempts enable row level security;

drop policy if exists zid_orders_admin_read on public.zid_orders;
create policy zid_orders_admin_read on public.zid_orders
  for select to authenticated using (public.is_admin());
drop policy if exists activation_codes_admin_read on public.activation_codes;
create policy activation_codes_admin_read on public.activation_codes
  for select to authenticated using (public.is_admin());
-- code_redeem_attempts: بلا سياسات، تُستخدم من الدوال فقط.

-- 4) الدوال ------------------------------------------------------------------------

-- كود بصيغة FSL-XXXX-XXXX بدون الأحرف المتشابهة (0/O و 1/I).
create or replace function public.generate_activation_code()
returns text
language plpgsql
volatile
set search_path = public, extensions
as $$
declare
  alphabet constant text := 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  bytes bytea := gen_random_bytes(8);
  result text := 'FSL-';
begin
  for i in 0..7 loop
    if i = 4 then result := result || '-'; end if;
    result := result || substr(alphabet, (get_byte(bytes, i) % 32) + 1, 1);
  end loop;
  return result;
end;
$$;

-- تفعيل أو تجديد عضوية. إذا كانت لدى العضو عضوية سارية، تُضاف المدة الجديدة
-- بعد تاريخ انتهائها (ولا يخسر الأيام المتبقية). آمنة للتكرار عبر source_ref.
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

  select * into v_current from public.subscriptions
  where user_id = p_user_id and status = 'active'
  order by ends_at desc nulls last
  limit 1;

  if found then
    if v_current.ends_at > now() then
      v_base := v_current.ends_at;
    end if;
    update public.subscriptions set status = 'superseded' where user_id = p_user_id and status = 'active';
  end if;

  insert into public.subscriptions (user_id, tier_id, status, starts_at, ends_at, source, source_ref)
  values (p_user_id, v_tier.id, 'active', now(), v_base + make_interval(months => v_tier.duration_months), p_source, p_source_ref);
end;
$$;

-- البحث عن حساب المشتري. يشترط أن يكون البريد/الجوال مؤكدًا، حتى لا يستطيع شخص
-- تسجيل بريد غيره (دون تأكيده) ليستلم عضوية اشتراها صاحب البريد الحقيقي.
create or replace function public.find_user_by_contact(p_email text, p_mobile text)
returns uuid
language sql
stable
security definer
set search_path = public, auth
as $$
  with input as (
    select nullif(lower(trim(p_email)), '') as email,
           nullif(right(regexp_replace(coalesce(p_mobile, ''), '\D', '', 'g'), 9), '') as mobile9
  )
  select u.id
  from auth.users u, input i
  where (i.email is not null and lower(u.email) = i.email and u.email_confirmed_at is not null)
     or (length(coalesce(i.mobile9, '')) = 9
         and right(regexp_replace(coalesce(u.phone, ''), '\D', '', 'g'), 9) = i.mobile9
         and u.phone_confirmed_at is not null)
  order by (lower(u.email) = i.email) desc nulls last
  limit 1
$$;

-- تنفيذ طلب مدفوع: أول بطاقة تُفعَّل لحساب المشتري (إن وُجد)، والباقي أكواد تفعيل.
-- p_items: [{"slug": "plus", "quantity": 1}, ...]
-- آمنة للتكرار: إعادة إرسال نفس الطلب تُرجع نفس النتيجة دون تفعيل مزدوج.
create or replace function public.fulfill_zid_order(p_order_id text, p_user_id uuid, p_items jsonb)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_prev public.zid_orders%rowtype;
  v_user uuid := p_user_id;
  v_item jsonb;
  v_slug text;
  v_qty integer;
  v_code text;
  v_codes text[] := '{}';
  v_activated boolean := false;
begin
  perform pg_advisory_xact_lock(hashtext('zid-order:' || p_order_id));

  select * into v_prev from public.zid_orders where zid_order_id = p_order_id for update;
  if not found then
    raise exception 'zid order % not recorded', p_order_id;
  end if;
  if v_prev.status = 'revoked' then
    return jsonb_build_object('activated', false, 'codes', '[]'::jsonb, 'revoked', true);
  end if;
  -- إذا نُفّذ الطلب سابقًا، التزم بنفس القرار (نفس الحساب أو أكواد).
  if v_prev.status in ('activated', 'activated_with_codes', 'codes_issued') then
    v_user := v_prev.matched_user_id;
  end if;

  for v_item in select * from jsonb_array_elements(p_items) loop
    v_slug := v_item ->> 'slug';
    v_qty := greatest(coalesce((v_item ->> 'quantity')::integer, 1), 1);

    for i in 1..v_qty loop
      if v_user is not null and not v_activated then
        perform public.activate_membership(v_user, v_slug, 'zid', p_order_id || ':' || v_slug || ':' || i);
        v_activated := true;
      else
        select code into v_code from public.activation_codes
        where zid_order_id = p_order_id and tier_slug = v_slug and unit_index = i;

        while v_code is null loop
          begin
            v_code := public.generate_activation_code();
            insert into public.activation_codes (code, tier_slug, zid_order_id, unit_index)
            values (v_code, v_slug, p_order_id, i);
          exception when unique_violation then
            v_code := null; -- تصادم نادر في الكود: جرّب كودًا آخر
          end;
        end loop;

        v_codes := v_codes || v_code;
        v_code := null;
      end if;
    end loop;
  end loop;

  update public.zid_orders
  set status = case
        when v_activated and cardinality(v_codes) = 0 then 'activated'
        when v_activated then 'activated_with_codes'
        else 'codes_issued'
      end,
      matched_user_id = v_user,
      error = null,
      updated_at = now()
  where zid_order_id = p_order_id;

  return jsonb_build_object('activated', v_activated, 'user_id', v_user, 'codes', to_jsonb(v_codes));
end;
$$;

-- إلغاء/استرجاع الطلب في زد: إلغاء العضويات الناتجة عنه وإبطال أكواده غير المستخدمة.
create or replace function public.revoke_zid_order(p_order_id text)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  perform pg_advisory_xact_lock(hashtext('zid-order:' || p_order_id));

  update public.subscriptions
  set status = 'cancelled'
  where status = 'active'
    and ((source = 'zid' and split_part(source_ref, ':', 1) = p_order_id)
      or (source = 'code' and source_ref in (select code from public.activation_codes where zid_order_id = p_order_id)));

  update public.activation_codes set status = 'void'
  where zid_order_id = p_order_id and status = 'available';

  update public.zid_orders set status = 'revoked', updated_at = now()
  where zid_order_id = p_order_id;
end;
$$;

-- يستدعيها العضو من التطبيق لتفعيل كود. 5 محاولات خاطئة كحد أقصى كل 15 دقيقة.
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
  v_tier_name text;
begin
  if v_uid is null then
    return jsonb_build_object('ok', false, 'error', 'not_authenticated');
  end if;

  if (select count(*) from public.code_redeem_attempts
      where user_id = v_uid and attempted_at > now() - interval '15 minutes') >= 5 then
    return jsonb_build_object('ok', false, 'error', 'too_many_attempts');
  end if;

  -- يقبل الكود بأي شكل: fsl 8k3p qw7m أو FSL-8K3P-QW7M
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

  select name into v_tier_name from public.membership_tiers where slug = v_row.tier_slug;
  return jsonb_build_object('ok', true, 'tier', v_tier_name);
end;
$$;

-- الصلاحيات: دوال الخادم لا يستدعيها إلا service_role (Edge Function).
revoke all on function public.generate_activation_code() from public, anon, authenticated;
revoke all on function public.activate_membership(uuid, text, text, text) from public, anon, authenticated;
revoke all on function public.find_user_by_contact(text, text) from public, anon, authenticated;
revoke all on function public.fulfill_zid_order(text, uuid, jsonb) from public, anon, authenticated;
revoke all on function public.revoke_zid_order(text) from public, anon, authenticated;
grant execute on function public.generate_activation_code() to service_role;
grant execute on function public.activate_membership(uuid, text, text, text) to service_role;
grant execute on function public.find_user_by_contact(text, text) to service_role;
grant execute on function public.fulfill_zid_order(text, uuid, jsonb) to service_role;
grant execute on function public.revoke_zid_order(text) to service_role;

revoke all on function public.redeem_activation_code(text) from public, anon;
grant execute on function public.redeem_activation_code(text) to authenticated;
