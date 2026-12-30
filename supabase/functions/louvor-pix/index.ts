// Pix Mercado Pago + escalas LouveApp do Portal do Louvor.
// Segredos: MP_ACCESS_TOKEN, LOUVEAPP_TOKEN (Edge Functions > Secrets).
import { createClient } from 'jsr:@supabase/supabase-js@2';

const cors = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
};
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...cors, 'Content-Type': 'application/json' } });

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors });
  try {
    const supabase = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!);
    const auth = req.headers.get('Authorization') || '';
    const { data: userData } = await supabase.auth.getUser(auth.replace('Bearer ', ''));
    if (!userData?.user) return json({ error: 'Faça login para continuar.' }, 401);
    const { data: profile } = await supabase.from('app_profiles').select('role,is_louvor_member')
      .ilike('email', userData.user.email || '').maybeSingle();
    const allowed = profile && (['admin', 'pastor', 'louvor'].includes(profile.role) || profile.is_louvor_member);
    if (!allowed) return json({ error: 'Sem acesso ao módulo Louvor.' }, 403);

    const body = await req.json();
    const mpToken = Deno.env.get('MP_ACCESS_TOKEN');

    if (body.action === 'escalas') {
      const token = Deno.env.get('LOUVEAPP_TOKEN');
      if (!token) return json({ eventos: [], aviso: 'LOUVEAPP_TOKEN não configurado.' });
      const res = await fetch(`https://louveapp.com.br/api/v1/escalas?mes=${body.mes}&ano=${body.ano}`, {
        headers: { Authorization: `Bearer ${token}`, Accept: 'application/json' },
      });
      if (!res.ok) return json({ eventos: [], aviso: `LouveApp respondeu ${res.status}.` });
      const data = await res.json();
      return json({ eventos: Array.isArray(data) ? data : (data.data || []) });
    }

    if (!mpToken) return json({ error: 'MP_ACCESS_TOKEN não configurado nos segredos.' }, 500);

    if (body.action === 'create') {
      const amount = Number(body.amount);
      if (!amount || amount <= 0) return json({ error: 'Valor inválido.' }, 400);
      const res = await fetch('https://api.mercadopago.com/v1/payments', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${mpToken}`,
          'Content-Type': 'application/json',
          'X-Idempotency-Key': crypto.randomUUID(),
        },
        body: JSON.stringify({
          transaction_amount: amount,
          payment_method_id: 'pix',
          description: body.description || 'Contribuicao Louvor',
          payer: { email: 'ministerio@louvor.com', first_name: body.name || 'Membro' },
        }),
      });
      const data = await res.json();
      if (data.id && data.point_of_interaction) {
        return json({
          payment_id: data.id,
          qr_code: data.point_of_interaction.transaction_data.qr_code,
          qr_code_base64: data.point_of_interaction.transaction_data.qr_code_base64,
        });
      }
      return json({ error: data.message || 'Erro ao gerar Pix.' }, 502);
    }

    if (body.action === 'check') {
      const res = await fetch(`https://api.mercadopago.com/v1/payments/${body.payment_id}`, {
        headers: { Authorization: `Bearer ${mpToken}` },
      });
      const data = await res.json();
      if (data.status === 'approved') {
        // Baixa automática
        if (body.kind === 'mensal' && body.member_id) {
          await supabase.from('louvor_monthly').upsert(
            { member_id: body.member_id, year: body.year, month: body.month, status: 'pago', paid_at: new Date().toISOString() },
            { onConflict: 'member_id,year,month' },
          );
        } else if (body.kind === 'confra' && body.confra_id) {
          const patch: Record<string, string> = {};
          for (const col of body.columns || []) patch[col] = 'pago';
          if (Object.keys(patch).length) await supabase.from('louvor_confra').update(patch).eq('id', body.confra_id);
        }
      }
      return json({ status: data.status || 'pending' });
    }

    return json({ error: 'Ação desconhecida.' }, 400);
  } catch (e) {
    return json({ error: e instanceof Error ? e.message : 'Erro interno.' }, 500);
  }
});
