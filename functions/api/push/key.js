import { json } from '../../_lib/webpush.js';
/* GET /api/push/key → সার্ভারের পাবলিক VAPID কী। সেট না থাকলে ফিচার নীরবে বন্ধ থাকে */
export async function onRequestGet({ env }) {
  if (!env.VAPID_PUBLIC || !env.VAPID_PRIVATE || !env.PUSH_KV) return json({ ok: false, error: 'not-configured' }, 200);
  return json({ ok: true, key: env.VAPID_PUBLIC });
}
