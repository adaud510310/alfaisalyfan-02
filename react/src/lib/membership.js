import { supabase } from './supabase';

function requireSupabase() {
  if (!supabase) throw new Error('Supabase is not configured');
}

// العضويات السارية: عضوية صاحب الحساب (primary) وعضويات الأشبال المرتبطة به (cubs).
export async function getMemberships(userId) {
  requireSupabase();

  const { data, error } = await supabase
    .from('subscriptions')
    .select('*, membership_tiers(*)')
    .eq('user_id', userId)
    .eq('status', 'active')
    .gt('ends_at', new Date().toISOString())
    .order('ends_at', { ascending: false });

  if (error) throw error;
  const rows = data ?? [];
  return { primary: rows.find((row) => !row.is_child) ?? null, cubs: rows.filter((row) => row.is_child) };
}

const childDetailsErrors = {
  invalid_name: 'اكتب الاسم الكامل للشبل (3 أحرف على الأقل).',
  invalid_birthdate: 'تاريخ الميلاد غير صحيح. عضوية الشبل لمن هم دون 18 عامًا.',
  already_set: 'تم حفظ اسم الشبل مسبقًا. لتعديله تواصل مع النادي.',
  not_found: 'لم يتم العثور على عضوية الشبل.',
  not_authenticated: 'سجّل الدخول أولًا.',
};

export async function saveChildDetails(subscriptionId, name, birthdate) {
  requireSupabase();

  const { data, error } = await supabase.rpc('set_child_member_details', {
    p_subscription_id: subscriptionId,
    p_name: name,
    p_birthdate: birthdate,
  });
  if (error) throw error;
  if (!data?.ok) throw new Error(childDetailsErrors[data?.error] ?? 'تعذر حفظ بيانات الشبل.');
}

export async function getWalletVouchers(userId) {
  requireSupabase();

  const { data, error } = await supabase
    .from('wallet_vouchers')
    .select('*')
    .eq('user_id', userId)
    .order('expires_at');

  if (error) throw error;
  return data;
}

export const CURRENT_SEASON = '2026/2027';

// برنامج ولاء العنابي: مكافآت حسب عدد مباريات الفيصلي على أرضه التي حضرها العضو.
export const LOYALTY_MILESTONES = [
  { matches: 5, tickets: 1 },
  { matches: 10, tickets: 2 },
  { matches: 15, tickets: 5 },
];

export async function getLoyaltyStatus(userId) {
  requireSupabase();

  const [attendanceResult, rewardsResult] = await Promise.all([
    supabase
      .from('match_attendance')
      .select('recorded_at, matches!inner(id, opponent, competition, match_date, season)')
      .eq('user_id', userId)
      .eq('matches.season', CURRENT_SEASON),
    supabase
      .from('loyalty_rewards')
      .select('matches_required, free_tickets, status')
      .eq('user_id', userId)
      .eq('season', CURRENT_SEASON),
  ]);

  if (attendanceResult.error) throw attendanceResult.error;
  if (rewardsResult.error) throw rewardsResult.error;

  const attended = (attendanceResult.data ?? [])
    .map((row) => row.matches)
    .sort((a, b) => String(b.match_date).localeCompare(String(a.match_date)));
  return { attended, rewards: rewardsResult.data ?? [] };
}

// صيغ العدد بالعربية: مباراة واحدة، مباراتان، 3-10 مباريات، 11+ مباراة.
export function matchesLabel(count) {
  if (count === 1) return 'مباراة واحدة';
  if (count === 2) return 'مباراتان';
  if (count >= 3 && count <= 10) return `${count} مباريات`;
  return `${count} مباراة`;
}

export function ticketsLabel(count) {
  if (count === 1) return 'تذكرة مجانية';
  if (count === 2) return 'تذكرتان مجانيتان';
  if (count >= 3 && count <= 10) return `${count} تذاكر مجانية`;
  return `${count} تذكرة مجانية`;
}

// روابط منتجات الباقات في متجر زد (قراءة عامة).
export async function getStoreLinks() {
  if (!supabase) return {};

  const { data, error } = await supabase
    .from('membership_tiers')
    .select('slug, zid_product_url')
    .not('slug', 'is', null);

  if (error) throw error;
  return Object.fromEntries((data ?? []).filter((tier) => tier.zid_product_url).map((tier) => [tier.slug, tier.zid_product_url]));
}

const redeemErrors = {
  invalid: 'الكود غير صحيح. تأكد من كتابته كما وصلك.',
  already_redeemed: 'تم استخدام هذا الكود من قبل.',
  too_many_attempts: 'محاولات كثيرة خاطئة. حاول مرة أخرى بعد 15 دقيقة.',
  not_authenticated: 'سجّل الدخول أولًا لتفعيل البطاقة.',
};

export async function redeemActivationCode(code) {
  requireSupabase();

  const { data, error } = await supabase.rpc('redeem_activation_code', { p_code: code });
  if (error) throw error;
  if (!data?.ok) throw new Error(redeemErrors[data?.error] ?? 'تعذر تفعيل البطاقة.');
  return data;
}

export function formatDate(value) {
  if (!value) return 'بدون تاريخ';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return String(value);
  return new Intl.DateTimeFormat('ar-SA', { calendar: 'gregory', day: 'numeric', month: 'long', year: 'numeric' }).format(date);
}
