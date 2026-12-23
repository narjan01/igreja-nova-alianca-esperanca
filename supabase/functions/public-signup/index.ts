// Edge Function: cadastro público de visitante/membro + exportação inChurch.
// Ações: cells, signup (cria conta + e-mail de confirmação), complete (exporta após confirmar).
// Envia via SMTP da Umbler (segredos SMTP_HOST/SMTP_PORT/SMTP_USER/SMTP_PASS
// nas Edge Functions do Supabase, caixa contato@novaliancaesperancajp.com.br).
import { createClient } from 'jsr:@supabase/supabase-js@2';

const cors = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
};

const SITE_URL = 'https://novaliancaesperancajp.com.br';
const YOUTUBE_URL = 'https://www.youtube.com/@NVAEsperan%C3%A7aJPPB';
const INSTAGRAM_URL = 'https://www.instagram.com/novaaliancaesperancajp/';

function escapeHtml(text: string): string {
  return text
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;');
}

function instructionsHtml(instructions: string): string {
  return instructions
    .split('\n')
    .map((line) => line.trim())
    .filter(Boolean)
    .map((line) => `<p style="margin:0 0 10px;line-height:1.6">${escapeHtml(line)}</p>`)
    .join('');
}

/**
 * Envio SMTP com STARTTLS (porta 587) implementado direto no Deno:
 * a Umbler recusa 465 e exige STARTTLS no 587, que o denomailer não faz.
 */
async function sendMailStartTls(opts: {
  host: string; port: number; user: string; pass: string;
  from: string; to: string; subject: string; html: string;
}) {
  const encoder = new TextEncoder();
  const decoder = new TextDecoder();
  let conn: Deno.Conn = await Deno.connect({ hostname: opts.host, port: opts.port });
  let buffer = '';

  const readReply = async (): Promise<string> => {
    const chunk = new Uint8Array(4096);
    while (true) {
      const lines = buffer.split('\r\n').filter(Boolean);
      const last = lines[lines.length - 1];
      if (last && /^\d{3} /.test(last)) {
        const reply = buffer;
        buffer = '';
        return reply;
      }
      const n = await conn.read(chunk);
      if (n === null) throw new Error('Conexão SMTP encerrada pelo servidor');
      buffer += decoder.decode(chunk.subarray(0, n));
    }
  };
  const cmd = async (line: string, expect: string) => {
    await conn.write(encoder.encode(line + '\r\n'));
    const reply = await readReply();
    if (!reply.startsWith(expect)) {
      throw new Error(`SMTP respondeu: ${reply.trim().split('\r\n').pop()}`);
    }
    return reply;
  };

  try {
    await readReply(); // saudação 220
    await cmd('EHLO novaliancaesperancajp.com.br', '250');
    await cmd('STARTTLS', '220');
    conn = await Deno.startTls(conn as Deno.TcpConn, { hostname: opts.host });
    buffer = '';
    await cmd('EHLO novaliancaesperancajp.com.br', '250');
    await cmd('AUTH LOGIN', '334');
    await cmd(btoa(opts.user), '334');
    await cmd(btoa(opts.pass), '235');
    await cmd(`MAIL FROM:<${opts.user}>`, '250');
    await cmd(`RCPT TO:<${opts.to}>`, '250');
    await cmd('DATA', '354');
    const subject64 = btoa(String.fromCharCode(...encoder.encode(opts.subject)));
    const html64 = btoa(String.fromCharCode(...encoder.encode(opts.html)));
    const message = [
      `From: ${opts.from}`,
      `To: ${opts.to}`,
      `Subject: =?UTF-8?B?${subject64}?=`,
      'MIME-Version: 1.0',
      'Content-Type: text/html; charset=UTF-8',
      'Content-Transfer-Encoding: base64',
      '',
      html64.replace(/(.{76})/g, '$1\r\n'),
      '.',
    ].join('\r\n');
    await cmd(message, '250');
    await cmd('QUIT', '221').catch(() => {});
  } finally {
    try { conn.close(); } catch { /* já fechada */ }
  }
}


async function sendConfirmationEmail(email: string, name: string, link: string, kind: string) {
  const smtpHost = Deno.env.get('SMTP_HOST');
  const smtpUser = Deno.env.get('SMTP_USER');
  const smtpPass = Deno.env.get('SMTP_PASS');
  const smtpPort = Number(Deno.env.get('SMTP_PORT') ?? '587');
  if (!smtpHost || !smtpUser || !smtpPass) throw new Error('SMTP não configurado');
  const first = (name || '').split(' ')[0] || 'irmão(ã)';
  const html = `<!doctype html>
<html lang="pt-BR"><body style="margin:0;background:#09090b;font-family:Arial,Helvetica,sans-serif;color:#e4e4e7">
  <div style="max-width:600px;margin:0 auto;padding:24px 16px">
    <img src="${SITE_URL}/banner.png" alt="Igreja Nova Aliança Esperança" style="width:100%;border-radius:16px;display:block" />
    <div style="background:#18181b;border:1px solid #27272a;border-radius:16px;padding:28px 24px;margin-top:16px;text-align:center">
      <h1 style="margin:0 0 12px;font-size:24px;color:#ffffff">Olá, ${escapeHtml(first)}! 🙏</h1>
      <p style="margin:0 0 20px;line-height:1.6">
        ${kind === 'member'
          ? 'Que alegria receber você como membro da Nova Aliança Esperança! Confirme seu e-mail para concluir o cadastro.'
          : 'Seja muito bem-vindo(a) à Nova Aliança Esperança! Confirme seu e-mail para ativar seu acesso de visitante.'}
      </p>
      <a href="${link}" style="display:inline-block;background:#2563eb;color:#ffffff;font-weight:bold;text-decoration:none;border-radius:12px;padding:14px 28px">Confirmar meu cadastro</a>
      <p style="margin:20px 0 0;color:#a1a1aa;font-size:13px;line-height:1.6">
        Se você não fez esse cadastro, ignore este e-mail.
      </p>
    </div>
    <div style="text-align:center;padding:20px 8px;color:#71717a;font-size:13px;line-height:2">
      <a href="${SITE_URL}" style="color:#38bdf8;text-decoration:none;font-weight:bold">Site oficial</a> ·
      <a href="${YOUTUBE_URL}" style="color:#f87171;text-decoration:none">YouTube</a> ·
      <a href="${INSTAGRAM_URL}" style="color:#f472b6;text-decoration:none">Instagram @novaaliancaesperancajp</a><br/>
      Igreja Nova Aliança Esperança · João Pessoa/PB
    </div>
  </div>
</body></html>`;
  await sendMailStartTls({
    host: smtpHost, port: smtpPort === 465 ? 587 : smtpPort,
    user: smtpUser, pass: smtpPass,
    from: `Nova Aliança Esperança <${smtpUser}>`,
    to: email,
    subject: 'Confirme seu cadastro — Nova Aliança Esperança',
    html,
  });
}

async function exportToInchurch(supabase: any, request: any): Promise<{ ok: boolean; personId?: number; error?: string }> {
  const key = Deno.env.get('INCHURCH_API_KEY');
  const secret = Deno.env.get('INCHURCH_API_SECRET');
  if (!key || !secret) return { ok: false, error: 'Credenciais inChurch não configuradas no servidor' };
  const d = request.data || {};
  const auth = 'Basic ' + btoa(`${key}:${secret}`);
  const payload: Record<string, unknown> = {
    name: request.full_name,
    email: request.email,
    mobile_phone: request.phone || undefined,
    gender: d.gender || undefined,
    birthday: d.birthday || undefined,
    cpf: d.cpf || undefined,
    rg: d.rg || undefined,
    marital_status: d.marital_status || undefined,
    marriage_date: d.marriage_date || undefined,
    baptized: d.baptized ?? undefined,
    baptism_date: d.baptism_date || undefined,
    occupation: d.occupation || undefined,
    church_profile: 'member',
    is_active: true,
    location: {
      street_address: d.street_address || undefined,
      address_number: d.address_number || undefined,
      address_complement: d.address_complement || undefined,
      neighborhood: d.neighborhood || undefined,
      city: d.city || 'João Pessoa',
      state: d.state || 'PB',
      zip_code: d.zip_code || undefined,
      country: 'Brasil',
    },
  };
  const res = await fetch('https://api.inchurch.com.br/public/v1/people/', {
    method: 'POST',
    headers: { Authorization: auth, 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  const text = await res.text();
  if (!res.ok) return { ok: false, error: `inChurch people HTTP ${res.status}: ${text.slice(0, 300)}` };
  let personId: number | undefined;
  try { personId = JSON.parse(text)?.id; } catch { /* ignore */ }
  // Vínculo com a célula (se a API aceitar escrita de participantes)
  if (personId && request.cell_id) {
    const cellRes = await fetch(`https://api.inchurch.com.br/public/v1/cell/${request.cell_id}/memberships/`, {
      method: 'POST',
      headers: { Authorization: auth, 'Content-Type': 'application/json' },
      body: JSON.stringify({ person: personId }),
    });
    if (!cellRes.ok) {
      const cellText = await cellRes.text();
      return { ok: true, personId, error: `Pessoa criada; vínculo de célula recusado (HTTP ${cellRes.status}): ${cellText.slice(0, 200)}` };
    }
  }
  return { ok: true, personId };
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors });
  try {
    const supabase = createClient(
      Deno.env.get('SUPABASE_URL')!,
      Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!,
    );
    const body = await req.json();
    const action = body.action;

    if (action === 'cells') {
      const { data } = await supabase.from('cells').select('id, name, category').order('name');
      return Response.json({ cells: data ?? [] }, { headers: cors });
    }

    if (action === 'complete') {
      // Chamado após login: se o e-mail foi confirmado, finaliza e exporta
      const authHeader = req.headers.get('Authorization') ?? '';
      const { data: userData } = await supabase.auth.getUser(authHeader.replace('Bearer ', ''));
      if (!userData?.user?.email) return Response.json({ error: 'Não autenticado' }, { status: 401, headers: cors });
      if (!userData.user.email_confirmed_at) return Response.json({ ok: true, pending: 'email' }, { headers: cors });
      const { data: requests } = await supabase
        .from('signup_requests').select('*')
        .eq('email', userData.user.email.toLowerCase())
        .in('status', ['aguardando_confirmacao', 'confirmado', 'erro_exportacao']);
      const results: unknown[] = [];
      for (const request of requests ?? []) {
        if (request.kind === 'visitor') {
          await supabase.from('signup_requests')
            .update({ status: 'confirmado', confirmed_at: new Date().toISOString() }).eq('id', request.id);
          results.push({ id: request.id, status: 'confirmado' });
          continue;
        }
        const exp = await exportToInchurch(supabase, request);
        await supabase.from('signup_requests').update({
          status: exp.ok ? 'exportado' : 'erro_exportacao',
          inchurch_person_id: exp.personId ?? null,
          export_error: exp.error ?? null,
          confirmed_at: request.confirmed_at ?? new Date().toISOString(),
          exported_at: exp.ok ? new Date().toISOString() : null,
        }).eq('id', request.id);
        results.push({ id: request.id, status: exp.ok ? 'exportado' : 'erro_exportacao', error: exp.error });
      }
      return Response.json({ ok: true, results }, { headers: cors });
    }

    if (action === 'signup') {
      const kind = body.kind === 'member' ? 'member' : 'visitor';
      const email = String(body.email || '').trim().toLowerCase();
      const password = String(body.password || '');
      const fullName = String(body.full_name || '').trim();
      const phone = String(body.phone || '').trim() || null;
      if (!email.includes('@') || password.length < 8 || !fullName) {
        return Response.json({ error: 'Informe nome, e-mail válido e senha com mínimo 8 caracteres.' }, { status: 400, headers: cors });
      }
      // Cria (ou reaproveita) o usuário sem confirmar; link de confirmação vai por e-mail
      const { data: created, error: createError } = await supabase.auth.admin.createUser({
        email, password, email_confirm: false,
        user_metadata: { name: fullName, phone, signup_kind: kind },
      });
      let userId = created?.user?.id;
      if (createError) {
        const { data: list } = await supabase.auth.admin.listUsers({ perPage: 1000 });
        const existing = list?.users?.find((u: any) => u.email?.toLowerCase() === email);
        if (!existing) return Response.json({ error: createError.message }, { status: 400, headers: cors });
        userId = existing.id;
        // Visitante virando membro: mantém a senha atual
        if (kind === 'visitor') {
          return Response.json({ error: 'Este e-mail já tem cadastro. Faça login ou use "Esqueci minha senha".' }, { status: 400, headers: cors });
        }
      }
      const role = kind === 'member' ? 'member' : 'visitor';
      const { data: existingProfile } = await supabase
        .from('app_profiles').select('role').eq('email', email).maybeSingle();
      if (!existingProfile || existingProfile.role === 'visitor') {
        await supabase.from('app_profiles').upsert({
          id: userId, email, name: fullName, role, phone,
          username: email.split('@')[0],
        }, { onConflict: 'id' });
      }
      const { error: reqError } = await supabase.from('signup_requests').insert({
        email, full_name: fullName, phone, kind,
        cell_id: body.cell_id || null,
        cell_name: body.cell_name || null,
        data: body.data || {},
      });
      if (reqError) return Response.json({ error: reqError.message }, { status: 400, headers: cors });
      if (kind === 'member' && body.cell_id) {
        await supabase.from('cell_roster').insert({
          cell_id: body.cell_id, display_name: fullName, role: 'member',
        }).then(() => {}, () => {});
      }
      const { data: linkData, error: linkError } = await supabase.auth.admin.generateLink({
        type: 'signup', email, password,
        options: { redirectTo: SITE_URL },
      });
      if (linkError || !linkData?.properties?.action_link) {
        return Response.json({ error: linkError?.message || 'Não foi possível gerar o link de confirmação.' }, { status: 400, headers: cors });
      }
      await sendConfirmationEmail(email, fullName, linkData.properties.action_link, kind);
      return Response.json({ ok: true }, { headers: cors });
    }

    return Response.json({ error: 'Ação desconhecida' }, { status: 400, headers: cors });
  } catch (err) {
    return Response.json(
      { error: err instanceof Error ? err.message : 'Erro inesperado' },
      { status: 500, headers: cors },
    );
  }
});
