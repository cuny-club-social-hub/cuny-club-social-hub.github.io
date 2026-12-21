import { authenticate } from './verify.ts';

const origins = new Set([
  'https://cuny-club-social-hub.github.io',
  'http://127.0.0.1:3102',
  'http://localhost:3102',
]);

export function sessionHandler(provider: Parameters<typeof authenticate>[1]) {
  return async (req: Request) => {
    const origin = req.headers.get('origin');
    const headers = new Headers({'Cache-Control':'private, no-store', Vary:'Origin'});
    const reject = (status:number) => Response.json({error:'Session unavailable'}, {status,headers});
    if (origin && !origins.has(origin)) return reject(403);
    if (origin) headers.set('Access-Control-Allow-Origin',origin);
    headers.set('Access-Control-Allow-Headers','authorization, apikey, content-type, x-client-info');
    headers.set('Access-Control-Allow-Methods','GET, OPTIONS');
    if (req.method === 'OPTIONS') return new Response(null,{status:204,headers});
    if (req.method !== 'GET') return reject(405);
    const result = await authenticate(req.headers.get('Authorization') ?? undefined,provider);
    if (result.status !== 200) return reject(result.status);
    const {user,memberships} = result;
    return Response.json({user,memberships,
      effectiveAdminRole:user.systemRole === 'STANDARD_USER' ? null : user.systemRole
    },{headers});
  };
}
