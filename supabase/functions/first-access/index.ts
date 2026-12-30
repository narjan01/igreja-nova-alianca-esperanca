// Primeiro acesso de membro inChurch + perfil Google.
import { createClient } from 'jsr:@supabase/supabase-js@2';
const cors = { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type' };
const json = (b: unknown, s = 200) => new Response(JSON.stringify(b), { status: s, headers: { ...cors, 'Content-Type': 'application/json' } });
function escapeHtml(t: string) { return t.replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;'); }
async function sha256(t: string) {
  const h = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(t));
  return [...new Uint8Array(h)].map((b) => b.toString(16).padStart(2,'0')).join('');
}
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



async function sendCode(email: string, name: string, code: string) {
  const host = Deno.env.get('SMTP_HOST'), user = Deno.env.get('SMTP_USER'), pass = Deno.env.get('SMTP_PASS');
  const port = Number(Deno.env.get('SMTP_PORT') ?? '587');
  if (!host || !user || !pass) throw new Error('SMTP não configurado');
  const first = (name || '').split(' ')[0] || 'irmão(ã)';
  await sendMailStartTls({ host, port: port === 465 ? 587 : port, user, pass,
    from: `Nova Aliança Esperança <${user}>`, to: email,
    subject: 'Código de primeiro acesso — Nova Aliança Esperança',
    html: `<div style="font-family:Arial,sans-serif;background:#09090b;color:#e4e4e7;padding:32px;text-align:center">
      <h1 style="color:#fff">Olá, ${escapeHtml(first)}! 🙏</h1>
      <p>Seu código para configurar o primeiro acesso à Área do Membro:</p>
      <p style="font-size:40px;font-weight:900;letter-spacing:8px;color:#38bdf8">${code}</p>
      <p style="color:#a1a1aa">Válido por 15 minutos. Se não foi você, ignore este e-mail.</p></div>` });
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors });
  try {
    const supabase = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!);
    const body = await req.json().catch(() => ({}));
    const email = String(body.email || '').trim().toLowerCase();

    if (body.action === 'ensure_profile') {
      const auth = req.headers.get('Authorization') || '';
      const { data: { user }, error } = await supabase.auth.getUser(auth.replace('Bearer ', ''));
      if (error || !user?.email) return json({ error: 'Sessão inválida.' }, 401);
      const { data: existing } = await supabase.from('app_profiles').select('id').eq('id', user.id).maybeSingle();
      if (existing) return json({ ok: true, existed: true });
      const userEmail = user.email.toLowerCase();
      const { data: member } = await supabase.from('members').select('full_name,is_leader,is_pastor').ilike('email', userEmail).maybeSingle();
      const providers = (user.identities || []).map((i: any) => i.provider);
      const isGoogle = providers.includes('google');
      const name = member?.full_name || user.user_metadata?.full_name || user.user_metadata?.name || userEmail;
      const { error: insErr } = await supabase.from('app_profiles').insert({
        id: user.id, email: userEmail, name, username: userEmail.split('@')[0],
        role: member ? 'member' : 'visitor',
        auth_provider: isGoogle ? 'google' : 'email',
        has_password: !isGoogle,
      });
      if (insErr) return json({ error: insErr.message }, 400);
      return json({ ok: true, created: true, role: member ? 'member' : 'visitor' });
    }

    if (!email.includes('@')) return json({ error: 'Informe um e-mail válido.' }, 400);
    const { data: member } = await supabase.from('members').select('full_name').ilike('email', email).maybeSingle();
    const { data: profile } = await supabase.from('app_profiles').select('id,auth_provider,has_password').ilike('email', email).maybeSingle();

    if (body.action === 'check') {
      return json({ isMember: Boolean(member), hasUser: Boolean(profile),
        googleOnly: Boolean(profile && profile.auth_provider === 'google' && !profile.has_password),
        name: member?.full_name || null });
    }
    if (body.action === 'start') {
      if (!member) return json({ error: 'E-mail não encontrado no cadastro de membros.' }, 404);
      if (profile && profile.has_password) return json({ error: 'Este e-mail já tem usuário. Use Esqueci minha senha.' }, 409);
      const code = String(Math.floor(100000 + Math.random() * 900000));
      await supabase.from('first_access_codes').delete().eq('email', email);
      const { error } = await supabase.from('first_access_codes').insert({
        email, code_hash: await sha256(code), expires_at: new Date(Date.now() + 15 * 60000).toISOString(),
      });
      if (error) return json({ error: error.message }, 400);
      await sendCode(email, member.full_name, code);
      return json({ ok: true, message: 'Enviamos um código para o seu e-mail.' });
    }
    if (body.action === 'complete') {
      const code = String(body.code || '').trim();
      const password = String(body.password || '');
      if (password.length < 8) return json({ error: 'A senha precisa ter pelo menos 8 caracteres.' }, 400);
      const { data: row } = await supabase.from('first_access_codes').select('*').eq('email', email).maybeSingle();
      if (!row || new Date(row.expires_at) < new Date()) return json({ error: 'Código expirado. Solicite um novo.' }, 400);
      if (row.attempts >= 5) return json({ error: 'Muitas tentativas. Solicite um novo código.' }, 429);
      if (row.code_hash !== await sha256(code)) {
        await supabase.from('first_access_codes').update({ attempts: row.attempts + 1 }).eq('email', email);
        return json({ error: 'Código incorreto.' }, 400);
      }
      if (!member) return json({ error: 'E-mail não encontrado no cadastro de membros.' }, 404);
      let userId = profile?.id;
      if (userId) {
        const { error } = await supabase.auth.admin.updateUserById(userId, { password, email_confirm: true });
        if (error) return json({ error: error.message }, 400);
        await supabase.from('app_profiles').update({ has_password: true }).eq('id', userId);
      } else {
        const { data: created, error } = await supabase.auth.admin.createUser({ email, password, email_confirm: true });
        if (error || !created.user) return json({ error: error?.message || 'Erro ao criar usuário.' }, 400);
        userId = created.user.id;
        const { error: pErr } = await supabase.from('app_profiles').insert({
          id: userId, email, name: member.full_name, username: email.split('@')[0],
          role: 'member', auth_provider: 'email', has_password: true,
        });
        if (pErr) return json({ error: pErr.message }, 400);
      }
      await supabase.from('first_access_codes').delete().eq('email', email);
      return json({ ok: true, message: 'Usuário cadastrado! Tente logar com seu e-mail e senha.' });
    }
    return json({ error: 'Ação inválida.' }, 400);
  } catch (e) {
    return json({ error: e instanceof Error ? e.message : 'Erro interno.' }, 500);
  }
});
