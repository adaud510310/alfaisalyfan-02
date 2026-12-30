// يستقبل إشعارات الطلبات من متجر زد ويفعّل بطاقات العضوية.
//
// الأمان:
//  1. الرابط يحتوي سرًا: .../zid-webhook?token=<ZID_WEBHOOK_SECRET>
//  2. لا نثق بمحتوى الإشعار: نأخذ رقم الطلب فقط، ثم نجلب الطلب من API زد مباشرة
//     ونعتمد على حالة الدفع والمنتجات كما يعيدها زد.
//
// يُنشر بدون تحقق JWT لأن زد لا يرسل JWT:
//   supabase functions deploy zid-webhook --no-verify-jwt

import { createClient } from 'npm:@supabase/supabase-js@2';

const WEBHOOK_SECRET = Deno.env.get('ZID_WEBHOOK_SECRET') ?? '';
const ZID_AUTHORIZATION = Deno.env.get('ZID_AUTHORIZATION') ?? '';
const ZID_MANAGER_TOKEN = Deno.env.get('ZID_MANAGER_TOKEN') ?? '';
// تحقق من المسار في توثيق زد (Orders > Get order). {id} يُستبدل برقم الطلب.
const ZID_ORDER_URL = Deno.env.get('ZID_ORDER_URL') ?? 'https://api.zid.sa/v1/managers/store/orders/{id}/view';

const REVOKED_ORDER_STATUSES = new Set(['cancelled', 'canceled', 'reversed', 'refunded', 'reverse_in_progress']);
const REVOKED_PAYMENT_STATUSES = new Set(['refunded', 'voided', 'void', 'partially_refunded']);

const supabase = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, {
  auth: { persistSession: false },
});

const json = (status: number, body: Record<string, unknown>) =>
  new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });

function safeEqual(a: string, b: string): boolean {
  const enc = new TextEncoder();
  const x = enc.encode(a);
  const y = enc.encode(b);
  let diff = x.length ^ y.length;
  for (let i = 0; i < Math.max(x.length, y.length); i++) diff |= (x[i] ?? 0) ^ (y[i] ?? 0);
  return diff === 0;
}

// زد قد يرسل الطلب في الجذر أو داخل order أو data.
// deno-lint-ignore no-explicit-any
function extractOrderId(body: any): string | null {
  const id = body?.id ?? body?.order?.id ?? body?.data?.id ?? body?.order_id;
  return id === undefined || id === null || id === '' ? null : String(id);
}

// deno-lint-ignore no-explicit-any
async function fetchZidOrder(orderId: string): Promise<any> {
  const response = await fetch(ZID_ORDER_URL.replace('{id}', encodeURIComponent(orderId)), {
    headers: {
      Authorization: `Bearer ${ZID_AUTHORIZATION}`,
      'X-Manager-Token': ZID_MANAGER_TOKEN,
      Accept: 'application/json',
      'Accept-Language': 'ar',
    },
  });
  if (!response.ok) {
    throw new Error(`Zid API ${response.status}: ${(await response.text()).slice(0, 300)}`);
  }
  const data = await response.json();
  return data?.order ?? data?.data ?? data;
}

// deno-lint-ignore no-explicit-any
const lower = (value: any) => String(value ?? '').trim().toLowerCase();

Deno.serve(async (req) => {
  if (req.method !== 'POST') return json(405, { error: 'method_not_allowed' });

  if (!WEBHOOK_SECRET || !ZID_AUTHORIZATION || !ZID_MANAGER_TOKEN) {
    console.error('zid-webhook: missing ZID_WEBHOOK_SECRET / ZID_AUTHORIZATION / ZID_MANAGER_TOKEN');
    return json(500, { error: 'not_configured' });
  }

  const token = new URL(req.url).searchParams.get('token') ?? '';
  if (!safeEqual(token, WEBHOOK_SECRET)) return json(401, { error: 'unauthorized' });

  const body = await req.json().catch(() => null);
  const orderId = extractOrderId(body);
  if (!orderId) return json(400, { error: 'missing_order_id' });

  let order;
  try {
    order = await fetchZidOrder(orderId);
  } catch (error) {
    console.error(`zid-webhook: failed to fetch order ${orderId}`, error);
    // 502 حتى يعيد زد المحاولة لاحقًا.
    return json(502, { error: 'zid_fetch_failed' });
  }

  const paymentStatus = lower(order?.payment_status ?? order?.payment?.status);
  const orderStatus = lower(order?.order_status?.code ?? order?.status?.code ?? order?.order_status ?? order?.status);
  const customer = order?.customer ?? {};
  const customerEmail = customer.email ?? null;
  const customerMobile = customer.mobile ?? customer.phone ?? null;

  const { data: tiers, error: tiersError } = await supabase
    .from('membership_tiers')
    .select('slug, zid_product_id')
    .not('zid_product_id', 'is', null);
  if (tiersError) {
    console.error('zid-webhook: failed to load tiers', tiersError);
    return json(500, { error: 'db_error' });
  }

  // مطابقة منتجات الطلب مع الباقات عبر رقم المنتج أو SKU.
  const quantities = new Map<string, number>();
  const products = Array.isArray(order?.products) ? order.products : Array.isArray(order?.items) ? order.items : [];
  for (const product of products) {
    const ids = [product?.id, product?.product_id, product?.sku].filter((v) => v !== undefined && v !== null).map(String);
    const tier = tiers.find((t) => ids.includes(String(t.zid_product_id)));
    if (tier) quantities.set(tier.slug, (quantities.get(tier.slug) ?? 0) + Math.max(1, Number(product?.quantity) || 1));
  }
  const items = [...quantities].map(([slug, quantity]) => ({ slug, quantity }));

  // تسجيل الطلب (بدون المساس بالحالة إن كان مسجلًا من قبل).
  const { error: upsertError } = await supabase.from('zid_orders').upsert({
    zid_order_id: orderId,
    payment_status: paymentStatus || null,
    order_status: orderStatus || null,
    customer_name: customer.name ?? null,
    customer_email: customerEmail,
    customer_mobile: customerMobile,
    raw: order,
    updated_at: new Date().toISOString(),
  }, { onConflict: 'zid_order_id' });
  if (upsertError) {
    console.error('zid-webhook: failed to record order', upsertError);
    return json(500, { error: 'db_error' });
  }

  if (!items.length) {
    await supabase.from('zid_orders').update({ status: 'ignored' }).eq('zid_order_id', orderId).eq('status', 'received');
    return json(200, { result: 'ignored', reason: 'no_membership_products' });
  }

  if (REVOKED_ORDER_STATUSES.has(orderStatus) || REVOKED_PAYMENT_STATUSES.has(paymentStatus)) {
    const { error } = await supabase.rpc('revoke_zid_order', { p_order_id: orderId });
    if (error) {
      console.error('zid-webhook: revoke failed', error);
      return json(500, { error: 'db_error' });
    }
    return json(200, { result: 'revoked' });
  }

  if (paymentStatus !== 'paid') {
    await supabase.from('zid_orders').update({ status: 'pending' }).eq('zid_order_id', orderId).in('status', ['received', 'pending']);
    return json(200, { result: 'pending', payment_status: paymentStatus });
  }

  const { data: userId, error: findError } = await supabase.rpc('find_user_by_contact', {
    p_email: customerEmail,
    p_mobile: customerMobile,
  });
  if (findError) {
    console.error('zid-webhook: user lookup failed', findError);
    return json(500, { error: 'db_error' });
  }

  const { data: result, error: fulfillError } = await supabase.rpc('fulfill_zid_order', {
    p_order_id: orderId,
    p_user_id: userId ?? null,
    p_items: items,
  });
  if (fulfillError) {
    console.error('zid-webhook: fulfill failed', fulfillError);
    await supabase.from('zid_orders').update({ error: fulfillError.message }).eq('zid_order_id', orderId);
    return json(500, { error: 'fulfill_failed' });
  }

  // لا نعيد الأكواد في الرد؛ تظهر للمدير في لوحة الإدارة.
  return json(200, { result: 'fulfilled', activated: result?.activated ?? false, codes_issued: result?.codes?.length ?? 0 });
});
