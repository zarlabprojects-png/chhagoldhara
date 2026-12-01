import { json, sendPush, sameOrigin, safeEqual } from '../../_lib/webpush.js';
/* POST /api/push/send  {pin, title, body, url, cursor}
   অ্যাডমিন পিন যাচাই করে (Apps Script-এর পিন অথবা PUSH_ADMIN_PIN), তারপর একবারে ≤ BATCH জনকে পাঠায়।
   ফেরত: {sent, failed, removed, next} — next থাকলে ক্লায়েন্ট একই কল cursor সহ আবার দেয় (Cloudflare-এর ৫০ সাবরিকোয়েস্ট সীমা মেনে) */
const BATCH = 20; // প্রতি জনে ২টি সাবরিকোয়েস্ট (KV + পুশ) — ফ্রি সীমা ৫০-এর মধ্যে থাকে

async function pinOk(pin, env) {
  pin = String(pin || '');
  if (!pin || pin.length > 100) return false;
  if (env.PUSH_ADMIN_PIN) return safeEqual(pin, env.PUSH_ADMIN_PIN);
  if (env.APPS_SCRIPT_URL) {
    try {
      const r = await fetch(env.APPS_SCRIPT_URL, { method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: JSON.stringify({ action: 'login', pin }) });
      const j = await r.json(); return !!(j && j.ok);
    } catch (e) { return false; }
  }
  return false;
}

export async function onRequestPost({ request, env }) {
  if (!env.PUSH_KV || !env.VAPID_PUBLIC || !env.VAPID_PRIVATE) return json({ ok: false, error: 'পুশ সেটআপ সম্পূর্ণ নয় (SETUP.md §১৩)' }, 500);
  if (!sameOrigin(request)) return json({ ok: false, error: 'forbidden' }, 403);
  if (Number(request.headers.get('content-length') || 0) > 4096) return json({ ok: false, error: 'too-large' }, 413);
  let b; try { b = await request.json(); } catch (e) { return json({ ok: false }, 400); }
  if (!b || typeof b !== 'object') return json({ ok: false }, 400);
  const ip = request.headers.get('CF-Connecting-IP') || 'x', fk = 'fail:' + ip;
  const fails = Number(await env.PUSH_KV.get(fk) || 0);
  if (fails >= 8) return json({ ok: false, error: 'অনেকবার ভুল পিন — ১৫ মিনিট পরে চেষ্টা করুন' }, 429);
  if (!(await pinOk(b.pin, env))) { await env.PUSH_KV.put(fk, String(fails + 1), { expirationTtl: 900 }); return json({ ok: false, error: 'ভুল পিন' }, 401); }
  const title = String(b.title || '').slice(0, 90).trim(), body = String(b.body || '').slice(0, 220).trim();
  if (!title) return json({ ok: false, error: 'শিরোনাম লিখুন' }, 400);
  let url = String(b.url || './').trim();
  if (!/^(\.\/|\/(?!\/)|#|https:\/\/)/.test(url)) url = './';
  const payload = { title, body, url, tag: String(b.tag || 'chh-' + Date.now()).slice(0, 40), t: Date.now() };

  const list = await env.PUSH_KV.list({ prefix: 's:', limit: BATCH, cursor: b.cursor || undefined });
  let sent = 0, failed = 0, removed = 0;
  await Promise.all(list.keys.map(async k => {
    try {
      const rec = await env.PUSH_KV.get(k.name, 'json');
      if (!rec || !rec.sub) { await env.PUSH_KV.delete(k.name); removed++; return; }
      const st = await sendPush(rec.sub, payload, env);
      if (st >= 200 && st < 300) sent++;
      else if (st === 404 || st === 410) { await env.PUSH_KV.delete(k.name); removed++; }
      else failed++;
    } catch (e) { failed++; console.error('ERR',e.message); }
  }));
  return json({ ok: true, sent, failed, removed, next: list.list_complete ? null : list.cursor });
}
