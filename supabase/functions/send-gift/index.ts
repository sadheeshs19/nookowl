// Supabase Edge Function: gives a paid gift.
//
// The app buys the gift through the store (RevenueCat), then calls this with the person's
// login. It asks RevenueCat for that person's purchases and uses one that hasn't been turned
// into a gift yet, so nothing the caller sends can create a paid gift by itself. A purchase
// whose gift couldn't be sent stays unused and is offered again in the app.
//
//   POST { action: "unused" }                    -> { unused: { storyteller: 1 } }
//   POST { action: "send", gift, to, note }      -> { id }
//
// Secrets: REVENUECAT_SECRET_KEY (the same one owl-plus uses).
// Deploy with: supabase functions deploy send-gift --no-verify-jwt (it checks the login itself)
import { createClient } from 'npm:@supabase/supabase-js@2';

const cors = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
};

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), { status, headers: { ...cors, 'Content-Type': 'application/json' } });
}

/** The project's admin key. Newer projects expose it as SUPABASE_SECRET_KEYS. */
function serviceKey(): string {
  const legacy = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');
  if (legacy) return legacy;
  try {
    const keys = JSON.parse(Deno.env.get('SUPABASE_SECRET_KEYS') ?? '{}');
    return keys.default ?? Object.values(keys)[0] ?? '';
  } catch {
    return '';
  }
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

type Purchase = { id: string; gift: string; sandbox: boolean; at: string };

/** Every gift this person has bought, oldest first. */
async function purchases(userId: string, giftOf: Map<string, string>): Promise<Purchase[]> {
  const res = await fetch(`https://api.revenuecat.com/v1/subscribers/${encodeURIComponent(userId)}`, {
    headers: { Authorization: `Bearer ${Deno.env.get('REVENUECAT_SECRET_KEY')}` },
  });
  if (!res.ok) throw new Error(`RevenueCat ${res.status}`);
  const bought = (await res.json())?.subscriber?.non_subscriptions ?? {};
  const list: Purchase[] = [];
  for (const [product, items] of Object.entries(bought) as [string, Record<string, unknown>[]][]) {
    const gift = giftOf.get(product);
    if (!gift) continue;
    for (const p of items) {
      if (typeof p.id === 'string' && p.id) list.push({ id: p.id, gift, sandbox: p.is_sandbox === true, at: String(p.purchase_date ?? '') });
    }
  }
  return list.sort((a, b) => a.at.localeCompare(b.at));
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors });
  if (req.method !== 'POST') return json({ error: 'Use POST' }, 405);
  if (!Deno.env.get('REVENUECAT_SECRET_KEY')) return json({ error: 'Gifts are not set up yet.' }, 503);

  const admin = createClient(Deno.env.get('SUPABASE_URL')!, serviceKey(), { auth: { persistSession: false } });
  const { data: auth } = await admin.auth.getUser((req.headers.get('Authorization') ?? '').replace(/^Bearer\s+/i, ''));
  if (!auth.user) return json({ error: 'Not signed in' }, 401);
  const me = auth.user.id;
  const body = await req.json().catch(() => ({}));

  const { data: types, error: typesError } = await admin.from('gift_types').select('id, product_id').not('product_id', 'is', null);
  if (typesError) return json({ error: 'Could not load gifts. Please try again.' }, 500);
  const giftOf = new Map((types ?? []).map((t) => [t.product_id as string, t.id as string]));

  let unused: Purchase[];
  try {
    const all = await purchases(me, giftOf);
    const { data: used, error } = await admin.from('gift_purchases').select('transaction_id').eq('user_id', me);
    if (error) throw new Error(error.message);
    const done = new Set((used ?? []).map((u) => u.transaction_id));
    unused = all.filter((p) => !done.has(p.id));
  } catch {
    return json({ error: 'Could not check your purchase. Please try again in a moment.' }, 502);
  }

  if (body?.action === 'unused') {
    const count: Record<string, number> = {};
    for (const p of unused) count[p.gift] = (count[p.gift] ?? 0) + 1;
    return json({ unused: count });
  }

  if (body?.action === 'send') {
    const { gift, to, note } = body;
    if (typeof to !== 'string' || !UUID.test(to) || typeof gift !== 'string') return json({ error: 'Pick a gift and a person.' }, 400);
    for (const p of unused.filter((x) => x.gift === gift)) {
      const { data, error } = await admin.rpc('send_paid_gift', {
        giver: me, target: to, p_gift: gift, p_note: typeof note === 'string' ? note : null, p_transaction: p.id, p_sandbox: p.sandbox,
      });
      if (!error) return json({ id: data });
      // Another request used this purchase a moment ago: try the next one.
      if (error.code === '23505') continue;
      // P0001 = a friendly message from the database (blocked, bad words...).
      return json({ error: error.code === 'P0001' ? error.message : 'Could not send the gift. Please try again.' }, 400);
    }
    return json({ error: 'We couldn’t find your purchase yet. Please try again in a moment.' }, 402);
  }

  return json({ error: 'Unknown action' }, 400);
});
