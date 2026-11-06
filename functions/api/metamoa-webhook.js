// 메타모아(metamoa.com) 웹훅 수신 프록시 (mulseom.pages.dev/api/metamoa-webhook -> mulseom-realtime)
export async function onRequestPost(context) {
  const { request } = context;
  const rawBody = await request.text();
  const headers = new Headers();
  headers.set('Content-Type', request.headers.get('Content-Type') || 'application/json');
  for (const h of [
    'X-Metamoa-Event',
    'X-Metamoa-Delivery',
    'X-Metamoa-Timestamp',
    'X-Metamoa-Signature'
  ]) {
    const val = request.headers.get(h);
    if (val) headers.set(h, val);
  }
  const upstream = await fetch('https://mulseom-realtime.hazeyourmind.workers.dev/api/metamoa-webhook', {
    method: 'POST',
    headers,
    body: rawBody
  });
  const text = await upstream.text();
  return new Response(text, {
    status: upstream.status,
    headers: {
      'Content-Type': 'application/json; charset=utf-8'
    }
  });
}
