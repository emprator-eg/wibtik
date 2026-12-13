import webpush from 'web-push';

const subs = JSON.parse(process.env.SUBS || '[]');
const title = process.env.TITLE || 'ويب تك';
const body = process.env.BODY || '';
const url = process.env.URL || '';

if (!subs.length) {
  console.log('no subscriptions');
  process.exit(0);
}

webpush.setVapidDetails(process.env.VAPID_SUBJECT, process.env.VAPID_PUBLIC_KEY, process.env.VAPID_PRIVATE_KEY);

const dead = [];
for (const s of subs) {
  if (!s || !s.endpoint || !s.p256dh || !s.auth) continue;
  const payload = JSON.stringify({ title, body, url, orderId: s.orderId || '' });
  try {
    await webpush.sendNotification(
      { endpoint: s.endpoint, keys: { p256dh: s.p256dh, auth: s.auth } },
      payload,
      { TTL: 3600, urgency: 'high' }
    );
    console.log('ok', String(s.endpoint).slice(0, 70));
  } catch (e) {
    console.log('fail', e.statusCode || e.message, String(s.endpoint).slice(0, 70));
    if (e.statusCode === 404 || e.statusCode === 410) dead.push(s.endpoint);
  }
}

if (dead.length && process.env.PRUNE_URL) {
  try {
    const r = await fetch(process.env.PRUNE_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'text/plain;charset=utf-8' },
      body: JSON.stringify({ action: 'push_prune', secret: process.env.PRUNE_SECRET, endpoints: dead })
    });
    console.log('prune', r.status, (await r.text()).slice(0, 120));
  } catch (e) {
    console.log('prune failed', e.message);
  }
}
