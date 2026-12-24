import { createClient } from "npm:@supabase/supabase-js@2.49.8";
import push from "npm:web-push@3.6.7";

const db = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!,
  { auth: { persistSession: false, autoRefreshToken: false } });
const headers = {
  "Access-Control-Allow-Origin": "https://anluv.com",
  "Access-Control-Allow-Headers": "authorization, apikey, content-type, x-client-info",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
const reply = (body: object, status = 200) => Response.json(body, { status, headers });

async function keys() {
  const table = db.from("order_push_keys");
  const row = await table.select("keys").eq("id", 1).maybeSingle().throwOnError();
  if (row.data) return row.data.keys;
  const { error } = await table.insert({ id: 1, keys: push.generateVAPIDKeys() });
  if (error && error.code !== "23505") throw error;
  return (await table.select("keys").eq("id", 1).single().throwOnError()).data.keys;
}
function allowed(endpoint: string) {
  const url = new URL(endpoint);
  return url.protocol === "https:" && !url.port && !url.username && !url.password &&
    /^(fcm\.googleapis\.com|updates\.push\.services\.mozilla\.com|([a-z0-9-]+\.)*push\.apple\.com|([a-z0-9-]+\.)*notify\.windows\.com)$/.test(url.hostname);
}
async function send(subscription: any, vapidKeys: any, test: boolean) {
  if (!allowed(subscription.endpoint)) return false;
  const options = push.generateRequestDetails(subscription, JSON.stringify({ test, tag: crypto.randomUUID() }), {
    vapidDetails: { subject: "https://anluv.com", ...vapidKeys }, TTL: 3600, urgency: "high",
  });
  const response = await fetch(options.endpoint, {
    method: "POST", headers: options.headers, body: options.body,
    redirect: "error", signal: AbortSignal.timeout(12000),
  });
  await response.body?.cancel();
  if ([404, 410].includes(response.status)) {
    await db.from("order_push_devices").delete().eq("endpoint", subscription.endpoint);
  }
  return response.ok;
}

Deno.serve(async req => {
  if (req.method === "OPTIONS") return new Response(null, { headers });
  if (req.method !== "POST") return reply({}, 405);
  try {
    const body = await req.json();
    if (typeof body.event === "string" && /^[0-9a-f-]{36}$/.test(body.event)) {
      // The trigger issues one random, short-lived token per order. Consume it once.
      const { data } = await db.from("order_push_events").delete().eq("token", body.event)
        .gt("created_at", new Date(Date.now() - 3600000).toISOString()).select("token").maybeSingle();
      if (!data) return reply({}, 403);
      const devices = await db.from("order_push_devices").select("subscription,profiles!inner(role)")
        .eq("profiles.role", "admin").throwOnError();
      const vapid = await keys();
      const deliveries = await Promise.allSettled(devices.data.map(d => send(d.subscription, vapid, false)));
      const sent = deliveries.filter(d => d.status === "fulfilled" && d.value).length;
      return reply({ sent }, sent === deliveries.length ? 200 : 502);
    }
    const auth = req.headers.get("Authorization");
    if (!auth?.startsWith("Bearer ")) return reply({}, 401);
    const { data: { user } } = await db.auth.getUser(auth.slice(7));
    if (!user) return reply({}, 401);
    const profile = await db.from("profiles").select("role").eq("id", user.id).single();
    if (profile.data?.role !== "admin") return reply({}, 403);
    const devices = db.from("order_push_devices");
    if (body.action === "key") return reply({ key: (await keys()).publicKey });
    const sub = body.subscription;
    if (!sub?.endpoint || !allowed(sub.endpoint)) return reply({}, 400);
    if (body.action === "disable") {
      await devices.delete().eq("endpoint", sub.endpoint).eq("owner_id", user.id).throwOnError();
      return reply({ ok: true });
    }
    if (body.action === "status") {
      const device = await devices.select("endpoint").eq("endpoint", sub.endpoint)
        .eq("owner_id", user.id).maybeSingle().throwOnError();
      return reply({ enabled: !!device.data });
    }
    if (body.action !== "enable" || !sub.keys?.auth || !sub.keys?.p256dh) return reply({}, 400);
    if (!await send(sub, await keys(), true)) return reply({}, 502);
    await devices.upsert({ endpoint: sub.endpoint, owner_id: user.id, subscription: sub }).throwOnError();
    return reply({ ok: true });
  } catch {
    return reply({ error: "No se pudo procesar el aviso" }, 500);
  }
});
