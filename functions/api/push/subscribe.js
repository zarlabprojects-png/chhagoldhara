import { json, idOf, validSub, sameOrigin } from '../../_lib/webpush.js';
/* POST /api/push/subscribe  {sub}  — নতুন গ্রাহক সংরক্ষণ; DELETE — বাতিল */
export async function onRequestPost({ request, env }) {
  if (!sameOrigin(request)) return json({ ok: false, error: 'forbidden' }, 403);
  if (!env.PUSH_KV) return json({ ok: false, error: 'kv-missing' }, 500);
  if (Number(request.headers.get('content-length') || 0) > 4096) return json({ ok: false, error: 'too-large' }, 413);
  const ip = request.headers.get('CF-Connecting-IP') || 'x', rk = 'rl:' + ip, rn = Number(await env.PUSH_KV.get(rk) || 0);
  if (rn >= 30) return json({ ok: false, error: 'too-many' }, 429);
  await env.PUSH_KV.put(rk, String(rn + 1), { expirationTtl: 3600 });
  let b; try { b = await request.json(); } catch (e) { return json({ ok: false }, 400); }
  if (!validSub(b.sub)) return json({ ok: false, error: 'bad-subscription' }, 400);
  let host = ''; try { host = new URL(b.sub.endpoint).hostname; } catch (e) {}
  if (!/(^|\.)(googleapis\.com|mozilla\.com|push\.apple\.com|notify\.windows\.com)$/.test(host)) return json({ ok: false, error: 'bad-endpoint' }, 400);
  const id = await idOf(b.sub.endpoint);
  const sub = { endpoint: b.sub.endpoint, keys: { p256dh: b.sub.keys.p256dh, auth: b.sub.keys.auth } };
  await env.PUSH_KV.put('s:' + id, JSON.stringify({ sub, t: Date.now() }));
  return json({ ok: true });
}
export async function onRequestDelete({ request, env }) {
  if (!sameOrigin(request)) return json({ ok: false, error: 'forbidden' }, 403);
  if (!env.PUSH_KV) return json({ ok: false }, 500);
  let b; try { b = await request.json(); } catch (e) { return json({ ok: false }, 400); }
  if (!b || typeof b.endpoint !== 'string' || b.endpoint.length > 600) return json({ ok: false }, 400);
  await env.PUSH_KV.delete('s:' + await idOf(b.endpoint));
  return json({ ok: true });
}
