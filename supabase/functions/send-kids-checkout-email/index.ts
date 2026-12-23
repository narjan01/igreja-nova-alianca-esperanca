// Edge Function: e-mail de check-out do Kids para os responsáveis.
// Chamada pelo painel (equipe Kids) ao finalizar a retirada.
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

const BEHAVIOR: Record<number, { emoji: string; label: string }> = {
  0: { emoji: '😢', label: 'Muito difícil hoje' },
  1: { emoji: '😕', label: 'Difícil hoje' },
  2: { emoji: '😐', label: 'Mais ou menos' },
  3: { emoji: '🙂', label: 'Bom comportamento' },
  4: { emoji: '😄', label: 'Muito bom comportamento' },
  5: { emoji: '🤩', label: 'Excelente comportamento' },
};

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors });
  try {
    const authHeader = req.headers.get('Authorization') ?? '';
    const supabase = createClient(
      Deno.env.get('SUPABASE_URL')!,
      Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!,
    );
    const { data: userData } = await supabase.auth.getUser(authHeader.replace('Bearer ', ''));
    if (!userData?.user?.email) {
      return Response.json({ error: 'Não autenticado' }, { status: 401, headers: cors });
    }
    const { data: profile } = await supabase
      .from('app_profiles').select('role, is_kids_team_member').eq('email', userData.user.email).maybeSingle();
    const isTeam = profile && (['admin', 'pastor', 'kids'].includes(profile.role) || profile.is_kids_team_member);
    if (!isTeam) return Response.json({ error: 'Sem permissão' }, { status: 403, headers: cors });

    const { checkin_id } = await req.json();
    const { data: checkin } = await supabase
      .from('kids_checkins').select('*').eq('id', checkin_id).maybeSingle();
    if (!checkin) return Response.json({ error: 'Check-in não encontrado' }, { status: 404, headers: cors });
    const { data: child } = await supabase
      .from('kids_children').select('full_name').eq('id', checkin.child_id).maybeSingle();
    const { data: guardians } = await supabase
      .from('kids_guardians').select('name, email').eq('child_id', checkin.child_id);
    const recipients = (guardians ?? []).filter((g) => g.email);
    if (recipients.length === 0) {
      return Response.json({ ok: true, sent: 0, note: 'Sem e-mail de responsável cadastrado' }, { headers: cors });
    }

    const smtpHost = Deno.env.get('SMTP_HOST');
    const smtpUser = Deno.env.get('SMTP_USER');
    const smtpPass = Deno.env.get('SMTP_PASS');
    const smtpPort = Number(Deno.env.get('SMTP_PORT') ?? '587');
    if (!smtpHost || !smtpUser || !smtpPass) {
      return Response.json({ error: 'SMTP não configurado' }, { status: 500, headers: cors });
    }

    const childName = child?.full_name || 'Sua criança';
    const firstName = childName.split(' ')[0];
    const outTime = checkin.checked_out_at
      ? new Date(checkin.checked_out_at).toLocaleString('pt-BR', {
          timeZone: 'America/Sao_Paulo', day: '2-digit', month: '2-digit', year: 'numeric',
          hour: '2-digit', minute: '2-digit',
        })
      : '';
    const behavior = checkin.behavior_score != null ? BEHAVIOR[checkin.behavior_score] : null;
    const stars = checkin.behavior_score != null
      ? '⭐'.repeat(checkin.behavior_score) + '☆'.repeat(5 - checkin.behavior_score)
      : '';

    let sent = 0;
    for (const g of recipients) {
      const guardianFirst = (g.name || '').split(' ')[0] || 'responsável';
      const html = `<!doctype html>
<html lang="pt-BR"><body style="margin:0;background:#09090b;font-family:Arial,Helvetica,sans-serif;color:#e4e4e7">
  <div style="max-width:600px;margin:0 auto;padding:24px 16px">
    <img src="${SITE_URL}/banner.png" alt="Igreja Nova Aliança Esperança" style="width:100%;border-radius:16px;display:block" />
    <div style="background:#18181b;border:1px solid #27272a;border-radius:16px;padding:28px 24px;margin-top:16px">
      <p style="margin:0 0 6px;color:#f59e0b;font-size:12px;font-weight:bold;letter-spacing:1px;text-transform:uppercase">Kids · Check-out</p>
      <h1 style="margin:0 0 14px;font-size:24px;color:#ffffff">Olá, ${escapeHtml(guardianFirst)}! 🙏</h1>
      <p style="margin:0 0 18px;line-height:1.6">
        <strong style="color:#fbbf24">${escapeHtml(childName)}</strong> fez check-out do Kids
        ${outTime ? `às <strong>${escapeHtml(outTime)}</strong>` : ''}
        ${checkin.picked_up_by ? `, retirado(a) por <strong>${escapeHtml(checkin.picked_up_by)}</strong>` : ''}.
      </p>
      ${behavior ? `
      <div style="background:#09090b;border:1px solid #27272a;border-radius:12px;padding:18px;text-align:center">
        <p style="margin:0 0 8px;color:#a1a1aa;font-size:12px;font-weight:bold;letter-spacing:1px;text-transform:uppercase">Comportamento de ${escapeHtml(firstName)} hoje</p>
        <p style="margin:0;font-size:44px;line-height:1.2">${behavior.emoji}</p>
        <p style="margin:6px 0 0;font-size:18px">${stars}</p>
        <p style="margin:6px 0 0;color:#fbbf24;font-weight:bold">${escapeHtml(behavior.label)} (${checkin.behavior_score} de 5)</p>
        ${checkin.checkout_notes ? `<p style="margin:12px 0 0;line-height:1.6;color:#d4d4d8">“${escapeHtml(checkin.checkout_notes)}”</p>` : ''}
      </div>` : ''}
      <p style="margin:18px 0 0;line-height:1.6;color:#a1a1aa">
        Obrigado por confiar suas crianças à nossa equipe. Que Deus abençoe sua família!
      </p>
    </div>
    <div style="text-align:center;padding:20px 8px;color:#71717a;font-size:13px;line-height:2">
      Mensagem automática enviada pelo site da Nova Aliança Esperança.<br/>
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
        to: g.email,
        subject: `Kids: ${firstName} fez check-out ${behavior ? behavior.emoji : ''}`,
        html,
      });
      sent++;
    }
    return Response.json({ ok: true, sent }, { headers: cors });
  } catch (err) {
    return Response.json(
      { error: err instanceof Error ? err.message : 'Erro inesperado' },
      { status: 500, headers: cors },
    );
  }
});
