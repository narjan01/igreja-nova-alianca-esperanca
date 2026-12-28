// Botão "Sincronizar agora" (admin): dispara o workflow Sync inChurch no GitHub.
// Requer segredo GITHUB_TOKEN (fine-grained, Actions: write, só neste repo).
import { createClient } from 'jsr:@supabase/supabase-js@2';

const cors = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
};
const json = (b: unknown, s = 200) =>
  new Response(JSON.stringify(b), { status: s, headers: { ...cors, 'Content-Type': 'application/json' } });

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors });
  try {
    const auth = req.headers.get('Authorization') || '';
    const supabase = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!);
    const { data: { user } } = await supabase.auth.getUser(auth.replace('Bearer ', ''));
    if (!user?.email) return json({ error: 'Faça login para sincronizar.' }, 401);
    const { data: profile } = await supabase.from('app_profiles').select('role').eq('email', user.email).maybeSingle();
    if (!profile || !['admin', 'pastor'].includes(profile.role)) {
      return json({ error: 'Só administrador ou pastor pode sincronizar.' }, 403);
    }
    const token = Deno.env.get('GITHUB_TOKEN');
    if (!token) return json({ error: 'Falta configurar o GITHUB_TOKEN nos segredos das Edge Functions.' }, 500);
    const res = await fetch(
      'https://api.github.com/repos/narjan01/igreja-nova-alianca-esperanca/actions/workflows/sync-inchurch.yml/dispatches',
      {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${token}`,
          Accept: 'application/vnd.github+json',
          'Content-Type': 'application/json',
          'User-Agent': 'novaliancaesperancajp-site',
        },
        body: JSON.stringify({ ref: 'main' }),
      },
    );
    if (res.status !== 204) {
      const detail = await res.text();
      return json({ error: `GitHub recusou (${res.status}): ${detail.slice(0, 200)}` }, 502);
    }
    return json({ ok: true, message: 'Sincronização iniciada. Em 1 a 3 minutos os dados novos aparecem.' });
  } catch (e) {
    return json({ error: e instanceof Error ? e.message : 'Erro ao sincronizar.' }, 500);
  }
});
