import { authConfiguration } from '@/lib/auth-server';

export async function POST(request: Request) {
  const headers = {'Cache-Control':'no-store'};
  try {
    if (Number(request.headers.get('content-length') || 0) > 16384)
      return Response.json({error:'Invalid request'}, {status:400,headers});
    const {refresh_token} = await request.json();
    if (typeof refresh_token !== 'string' || !refresh_token || refresh_token.length > 8192)
      return Response.json({error:'Invalid request'}, {status:400,headers});
    const {url,key} = authConfiguration();
    const response = await fetch(url+'/auth/v1/token?grant_type=refresh_token', {
      method:'POST',headers:{apikey:key,'Content-Type':'application/json'},
      body:JSON.stringify({refresh_token}),signal:AbortSignal.timeout(25000),cache:'no-store'
    });
    if (!response.ok) return Response.json({error:'Session renewal failed'}, {status:response.status,headers});
    return new Response(await response.text(), {headers:{...headers,'Content-Type':'application/json'}});
  } catch { return Response.json({error:'Session renewal unavailable'}, {status:503,headers}); }
}
