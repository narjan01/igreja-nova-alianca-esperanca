// Virada de mês do Louvor + e-mail da taxa ministerial (dia 1º).
// Chamada: cron (header x-cron-secret = segredo CRON_SECRET) ou admin logado.
import { createClient } from 'jsr:@supabase/supabase-js@2';
const cors = { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type, x-cron-secret' };
const json = (b: unknown, s = 200) => new Response(JSON.stringify(b), { status: s, headers: { ...cors, 'Content-Type': 'application/json' } });
const MONTHS = ['Janeiro','Fevereiro','Março','Abril','Maio','Junho','Julho','Agosto','Setembro','Outubro','Novembro','Dezembro'];
const escapeHtml = (t: string) => t.replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;');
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

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors });
  try {
    const supabase = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!);
    const body = await req.json().catch(() => ({}));
    const cronOk = Deno.env.get('CRON_SECRET') && req.headers.get('x-cron-secret') === Deno.env.get('CRON_SECRET');
    if (!cronOk) {
      const { data: u } = await supabase.auth.getUser((req.headers.get('Authorization') || '').replace('Bearer ', ''));
      if (!u?.user) return json({ error: 'Faça login.' }, 401);
      const { data: p } = await supabase.from('app_profiles').select('role,is_louvor_admin').ilike('email', u.user.email || '').maybeSingle();
      if (!p || !(['admin','pastor'].includes(p.role) || p.is_louvor_admin)) return json({ error: 'Só administrador do Louvor.' }, 403);
    }
    const now = new Date(new Date().toLocaleString('en-US', { timeZone: 'America/Sao_Paulo' }));
    const year = body.year || now.getFullYear();
    const month = body.month || now.getMonth() + 1;
    const reminder = body.mode === 'reminder';
    if (reminder && !body.force) {
      // 1º dia útil do mês; lembrete a cada 5 dias depois dele, até o fim do mês
      let firstBd = 1;
      while ([0, 6].includes(new Date(year, month - 1, firstBd).getDay())) firstBd++;
      const today = now.getDate();
      const lastDay = new Date(year, month, 0).getDate();
      if (today <= firstBd || today > lastDay || (today - firstBd) % 5 !== 0) {
        return json({ ok: true, skipped: true, reason: 'Hoje não é dia de lembrete.', firstBd, today });
      }
    }
    // Virada: todos os membros ativos entram no mês como pendente (sem apagar quem já pagou)
    const { data: members } = await supabase.from('louvor_members').select('id,name,email,active').eq('active', true);
    const rows = (members || []).map((m: any) => ({ member_id: m.id, year, month, status: 'pendente' }));
    if (rows.length) await supabase.from('louvor_monthly').upsert(rows, { onConflict: 'member_id,year,month', ignoreDuplicates: true });
    let sent = 0; const failed: string[] = [];
    if (body.send_email !== false) {
      const { data: cfg } = await supabase.from('louvor_settings').select('value').eq('key', 'config').maybeSingle();
      const { data: tpl } = await supabase.from('louvor_settings').select('value').eq('key', reminder ? 'reminder_template' : 'email_template').maybeSingle();
      let recipients = members || [];
      if (reminder) {
        const { data: monthly } = await supabase.from('louvor_monthly').select('member_id,status').eq('year', year).eq('month', month);
        const confirmed = new Set((monthly || []).filter((r: any) => ['pago', 'adiantamento'].includes(r.status)).map((r: any) => r.member_id));
        recipients = recipients.filter((m: any) => !confirmed.has(m.id));
      }
      const fee = Number(cfg?.value?.monthlyFee || 10);
      const valor = fee.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
      const fill = (t: string, name: string) => t.replaceAll('{nome}', name).replaceAll('{mes}', MONTHS[month - 1]).replaceAll('{ano}', String(year)).replaceAll('{valor}', valor);
      for (const m of recipients) {
        if (!m.email) continue;
        const subject = fill(tpl?.value?.subject || 'Taxa Ministerial - {mes}/{ano}', m.name);
        const text = fill(tpl?.value?.body || 'Olá {nome}, taxa ministerial de {mes}/{ano}: {valor}.', m.name);
        const html = `<div style="font-family:Arial,sans-serif;max-width:560px;margin:auto;color:#222">
          <img src="https://novaliancaesperancajp.com.br/banner.png" style="width:100%;border-radius:12px" alt="Nova Aliança Esperança" />
          <div style="padding:20px 4px">${text.split('\n').map((l: string) => l.trim() ? `<p style="line-height:1.6;margin:0 0 10px">${escapeHtml(l)}</p>` : '').join('')}
          <p style="text-align:center;margin:24px 0"><a href="https://novaliancaesperancajp.com.br/" style="background:#db2777;color:#fff;padding:12px 28px;border-radius:12px;text-decoration:none;font-weight:bold">Abrir o painel e pagar</a></p>
          <p style="font-size:12px;color:#888;text-align:center">Ministério de Louvor — Igreja Nova Aliança Esperança<br>
          <a href="https://novaliancaesperancajp.com.br/">Site</a> · <a href="https://www.youtube.com/@NVAEsperan%C3%A7aJPPB">YouTube</a> · <a href="https://www.instagram.com/novaaliancaesperancajp/">Instagram</a></p></div></div>`;
        try {
          await sendMailStartTls({ host: Deno.env.get('SMTP_HOST')!, port: Number(Deno.env.get('SMTP_PORT') || 587),
            user: Deno.env.get('SMTP_USER')!, pass: Deno.env.get('SMTP_PASS')!,
            from: Deno.env.get('SMTP_USER')!, to: m.email, subject, html });
          sent++;
        } catch { failed.push(m.name); }
      }
    }
    return json({ ok: true, year, month, membros: rows.length, emails: sent, falhas: failed });
  } catch (e) { return json({ error: e instanceof Error ? e.message : 'Erro interno.' }, 500); }
});
