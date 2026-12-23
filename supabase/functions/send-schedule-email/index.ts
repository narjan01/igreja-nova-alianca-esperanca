// Edge Function: e-mail personalizado de escala.
// Chamada pelo painel (usuário logado admin/pastor) ao salvar uma escala.
// Envia via SMTP da Umbler (segredos SMTP_HOST/SMTP_PORT/SMTP_USER/SMTP_PASS
// nas Edge Functions do Supabase, caixa contato@novaliancaesperancajp.com.br).
import { createClient } from 'jsr:@supabase/supabase-js@2';
import { SMTPClient } from 'https://deno.land/x/denomailer@1.6.0/mod.ts';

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

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors });

  try {
    const supabase = createClient(
      Deno.env.get('SUPABASE_URL')!,
      Deno.env.get('SUPABASE_ANON_KEY')!,
      { global: { headers: { Authorization: req.headers.get('Authorization') ?? '' } } },
    );
    const { data: { user } } = await supabase.auth.getUser();
    if (!user?.email) {
      return Response.json({ error: 'Não autenticado' }, { status: 401, headers: cors });
    }
    const { data: profile } = await supabase
      .from('app_profiles')
      .select('role')
      .eq('email', user.email)
      .maybeSingle();
    if (!profile || !['admin', 'pastor'].includes(profile.role)) {
      return Response.json({ error: 'Sem permissão para disparar escalas' }, { status: 403, headers: cors });
    }

    const { scheduleId } = await req.json();
    const { data: schedule, error } = await supabase
      .from('service_schedules')
      .select('*')
      .eq('id', scheduleId)
      .maybeSingle();
    if (error || !schedule) {
      return Response.json({ error: 'Escala não encontrada' }, { status: 404, headers: cors });
    }
    if (!schedule.person_email) {
      return Response.json({ error: 'Pessoa escalada sem e-mail cadastrado' }, { status: 400, headers: cors });
    }

    const smtpHost = Deno.env.get('SMTP_HOST');
    const smtpUser = Deno.env.get('SMTP_USER');
    const smtpPass = Deno.env.get('SMTP_PASS');
    const smtpPort = Number(Deno.env.get('SMTP_PORT') ?? '465');
    if (!smtpHost || !smtpUser || !smtpPass) {
      return Response.json(
        { error: 'SMTP da Umbler não configurado nas Edge Functions (SMTP_HOST/SMTP_USER/SMTP_PASS)' },
        { status: 500, headers: cors },
      );
    }

    const firstName = schedule.person_name.split(' ')[0];
    const dateLabel = new Date(`${schedule.service_date}T12:00:00`).toLocaleDateString('pt-BR', {
      weekday: 'long', day: '2-digit', month: 'long', year: 'numeric',
    });

    const html = `<!doctype html>
<html lang="pt-BR"><body style="margin:0;background:#09090b;font-family:Arial,Helvetica,sans-serif;color:#e4e4e7">
  <div style="max-width:600px;margin:0 auto;padding:24px 16px">
    <img src="${SITE_URL}/banner.png" alt="Igreja Nova Aliança Esperança" style="width:100%;border-radius:16px;display:block" />
    <div style="background:#18181b;border:1px solid #27272a;border-radius:16px;padding:28px 24px;margin-top:16px">
      <p style="margin:0 0 6px;color:#f59e0b;font-size:12px;font-weight:bold;letter-spacing:1px;text-transform:uppercase">Você foi escalado(a)</p>
      <h1 style="margin:0 0 14px;font-size:24px;color:#ffffff">Olá, ${escapeHtml(firstName)}! 🙏</h1>
      <p style="margin:0 0 18px;line-height:1.6">
        Você foi escalado(a) para a função de <strong style="color:#fbbf24">${escapeHtml(schedule.function_label)}</strong>
        no <strong>${escapeHtml(schedule.service_name)}</strong>, ${escapeHtml(dateLabel)}.
        <strong>Contamos com a sua presença!</strong>
      </p>
      <div style="background:#09090b;border:1px solid #27272a;border-radius:12px;padding:18px">
        <p style="margin:0 0 12px;color:#a1a1aa;font-size:12px;font-weight:bold;letter-spacing:1px;text-transform:uppercase">Suas instruções</p>
        ${instructionsHtml(schedule.instructions)}
      </div>
      <p style="margin:18px 0 0;line-height:1.6;color:#a1a1aa">
        Se não puder comparecer, avise a liderança com antecedência para providenciarmos a substituição.
        Que Deus abençoe o seu serviço!
      </p>
    </div>
    <div style="text-align:center;padding:20px 8px;color:#71717a;font-size:13px;line-height:2">
      <a href="${SITE_URL}" style="color:#38bdf8;text-decoration:none;font-weight:bold">Site oficial da Nova Aliança</a><br/>
      <a href="${YOUTUBE_URL}" style="color:#f87171;text-decoration:none">YouTube — NVA Esperança JP PB</a>
      &nbsp;·&nbsp;
      <a href="${INSTAGRAM_URL}" style="color:#f472b6;text-decoration:none">Instagram — @novaaliancaesperancajp</a><br/>
      Igreja Nova Aliança Esperança · João Pessoa/PB
    </div>
  </div>
</body></html>`;

    try {
      const client = new SMTPClient({
        connection: {
          hostname: smtpHost,
          port: smtpPort,
          tls: smtpPort === 465,
          auth: { username: smtpUser, password: smtpPass },
        },
      });
      await client.send({
        from: `Nova Aliança Esperança <${smtpUser}>`,
        to: schedule.person_email,
        subject: `Você foi escalado(a): ${schedule.function_label} — ${schedule.service_name}`,
        html,
      });
      await client.close();
    } catch (sendErr) {
      await supabase.from('service_schedules')
        .update({ email_status: 'falhou', updated_at: new Date().toISOString() })
        .eq('id', schedule.id);
      return Response.json(
        { error: `SMTP recusou o envio: ${sendErr instanceof Error ? sendErr.message : String(sendErr)}` },
        { status: 502, headers: cors },
      );
    }

    await supabase.from('service_schedules')
      .update({
        email_status: 'enviado',
        email_sent_at: new Date().toISOString(),
        updated_at: new Date().toISOString(),
      })
      .eq('id', schedule.id);

    return Response.json({ ok: true }, { headers: cors });
  } catch (err) {
    return Response.json({ error: String(err) }, { status: 500, headers: cors });
  }
});
