// Supabase Edge Function: keeps Nooks Plus (credits.plus_until) in step with RevenueCat.
//
// Called two ways:
//  1. By the app right after a purchase or restore (with the person's login), so Nooks Plus
//     switches on straight away.
//  2. By RevenueCat's webhook on every subscription change (renewal, cancellation,
//     expiry, refund...), with the shared secret in the Authorization header.
// Either way it asks RevenueCat's API for the truth and writes the end date of the "plus"
// entitlement, so nothing the caller sends can grant Nooks Plus by itself.
//
// Secrets (supabase secrets set ...):
//   REVENUECAT_SECRET_KEY    RevenueCat > Project settings > API keys > secret key (sk_...)
//   REVENUECAT_WEBHOOK_AUTH  any long random string; paste the same in RevenueCat's webhook
//                            "Authorization header value"
// Deploy with: supabase functions deploy owl-plus --no-verify-jwt
import { createClient } from 'npm:@supabase/supabase-js@2';

const ENTITLEMENT = 'plus';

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

/** Asks RevenueCat when this person's Nooks Plus ends. Null when they don't have it. */
async function plusUntil(userId: string): Promise<string | null> {
  const res = await fetch(`https://api.revenuecat.com/v1/subscribers/${encodeURIComponent(userId)}`, {
    headers: { Authorization: `Bearer ${Deno.env.get('REVENUECAT_SECRET_KEY')}` },
  });
  if (!res.ok) throw new Error(`RevenueCat ${res.status}`);
  const body = await res.json();
  const ent = body?.subscriber?.entitlements?.[ENTITLEMENT];
  if (!ent) return null;
  // Lifetime purchases have no end date.
  if (!ent.expires_date) return '9999-12-31T00:00:00Z';
  return new Date(ent.expires_date) > new Date() ? ent.expires_date : null;
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors });
  if (req.method !== 'POST') return json({ error: 'Use POST' }, 405);
  if (!Deno.env.get('REVENUECAT_SECRET_KEY')) return json({ error: 'Nooks Plus is not set up yet' }, 503);

  const admin = createClient(Deno.env.get('SUPABASE_URL')!, serviceKey(), { auth: { persistSession: false } });
  const header = (req.headers.get('Authorization') ?? '').replace(/^Bearer\s+/i, '');

  // Which people to refresh.
  let ids: string[] = [];
  const webhookSecret = Deno.env.get('REVENUECAT_WEBHOOK_AUTH');
  if (webhookSecret && header === webhookSecret) {
    const body = await req.json().catch(() => ({}));
    const e = body?.event ?? {};
    ids = [e.app_user_id, e.original_app_user_id, ...(e.aliases ?? []), ...(e.transferred_from ?? []), ...(e.transferred_to ?? [])];
  } else {
    const { data } = await admin.auth.getUser(header);
    if (!data.user) return json({ error: 'Not signed in' }, 401);
    ids = [data.user.id];
  }
  // App user IDs are Supabase user IDs; skip RevenueCat's anonymous IDs.
  ids = [...new Set(ids.filter((id): id is string => typeof id === 'string' && UUID.test(id)))];

  const results: Record<string, string | null> = {};
  for (const id of ids) {
    const until = await plusUntil(id);
    const { data: updated, error } = await admin.from('credits').update({ plus_until: until }).eq('user_id', id).select('user_id');
    if (error) return json({ error: error.message }, 500);
    if (!updated?.length) {
      // No credits row yet (they've never opened the call screen): make one.
      const { error: insertError } = await admin.from('credits').insert({ user_id: id, plus_until: until });
      if (insertError && !/foreign key/i.test(insertError.message)) return json({ error: insertError.message }, 500);
    }
    results[id] = until;
  }
  return json({ plus_until: results });
});
