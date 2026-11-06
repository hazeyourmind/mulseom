// 물섬(MULSEOM) 실시간 접속자 수 API (메타모아 live_api 연동용)
// - 지금 함께 있는 실제 접속자 수(모든 방 합계, 봇·테스트·개인정보 제외)만 반환합니다.
export async function onRequest(context) {
  const { request } = context;
  if (request.method === 'OPTIONS') {
    return new Response(null, {
      status: 204,
      headers: {
        'Access-Control-Allow-Origin': '*',
        'Access-Control-Allow-Methods': 'GET, OPTIONS'
      }
    });
  }

  const url = new URL(request.url);
  const targetUrl = `https://mulseom-realtime.hazeyourmind.workers.dev/api/online${url.search || ''}`;
  try {
    const upstream = await fetch(targetUrl, {
      method: 'GET',
      headers: {
        Accept: request.headers.get('Accept') || 'application/json'
      }
    });
    const body = await upstream.text();
    const contentType = upstream.headers.get('Content-Type') || 'application/json; charset=utf-8';
    return new Response(body, {
      status: upstream.status,
      headers: {
        'Content-Type': contentType,
        'Access-Control-Allow-Origin': '*',
        'Cache-Control': 'no-store, max-age=0'
      }
    });
  } catch (e) {
    return new Response(JSON.stringify({ count: 0, online: 0 }), {
      status: 200,
      headers: {
        'Content-Type': 'application/json; charset=utf-8',
        'Access-Control-Allow-Origin': '*',
        'Cache-Control': 'no-store, max-age=0'
      }
    });
  }
}
