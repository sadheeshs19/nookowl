// Supabase Edge Function: counts for the admin page (nooksowl.com/admin.html).
// Sign-ups by date and accounts per country. Counts only: never emails, names or IDs.
// Needs the ADMIN_KEY secret (Edge Functions → Secrets). Without it, every request is refused.
// Deploy with: supabase functions deploy admin-stats --no-verify-jwt
// (Verify JWT stays off; the function checks the admin key itself.)
import { createClient } from 'npm:@supabase/supabase-js@2';

const cors = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type, x-admin-key',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...cors, 'Content-Type': 'application/json', 'Cache-Control': 'no-store' },
  });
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

/** Compares two strings in constant time, so the key can't be guessed letter by letter. */
function sameKey(a: string, b: string) {
  const x = new TextEncoder().encode(a);
  const y = new TextEncoder().encode(b);
  let diff = x.length ^ y.length;
  for (let i = 0; i < Math.max(x.length, y.length); i++) diff |= (x[i] ?? 0) ^ (y[i] ?? 0);
  return diff === 0;
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors });
  if (req.method !== 'POST') return json({ error: 'Use POST' }, 405);

  const adminKey = Deno.env.get('ADMIN_KEY') ?? '';
  if (adminKey.length < 12) return json({ error: 'The ADMIN_KEY secret is not set yet' }, 503);
  if (!sameKey(req.headers.get('x-admin-key') ?? '', adminKey)) return json({ error: 'Wrong key' }, 401);

  let tz = 'UTC';
  try {
    const body = await req.json();
    if (typeof body?.tz === 'string' && body.tz.length < 64) tz = body.tz;
  } catch {
    // No body: counts in UTC.
  }

  const admin = createClient(Deno.env.get('SUPABASE_URL')!, serviceKey(), { auth: { persistSession: false } });
  const { data, error } = await admin.rpc('admin_stats', { tz });
  if (error) return json({ error: 'Could not read the counts' }, 500);

  const seen = req.headers.get('cf-ipcountry');
  return json({ ...data, seen_in: seen && /^[A-Z]{2}$/.test(seen) ? seen : null });
});
