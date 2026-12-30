import { supabase } from './supabase';

function requireSupabase() {
  if (!supabase) throw new Error('Supabase is not configured');
}

// العضوية السارية فقط: الحالة active وتاريخ الانتهاء لم يمر.
export async function getMembershipForUser(userId) {
  requireSupabase();

  const { data, error } = await supabase
    .from('subscriptions')
    .select('*, membership_tiers(*)')
    .eq('user_id', userId)
    .eq('status', 'active')
    .gt('ends_at', new Date().toISOString())
    .order('ends_at', { ascending: false })
    .limit(1)
    .maybeSingle();

  if (error) throw error;
  return data;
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

export async function getLoyaltyPoints(userId) {
  requireSupabase();

  const { data, error } = await supabase
    .from('loyalty_ledger')
    .select('points')
    .eq('user_id', userId);

  if (error) throw error;
  return (data ?? []).reduce((total, entry) => total + entry.points, 0);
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
