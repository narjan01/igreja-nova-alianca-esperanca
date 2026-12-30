// Edge Function: gestão de usuários do painel (somente admin).
// Ações: list | invite | update | delete | resend
// Usa service role internamente; o front nunca vê a chave.
import { createClient } from 'jsr:@supabase/supabase-js@2';

const cors = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
};
const ROLES = ['admin', 'pastor', 'supervisor', 'leader', 'louvor', 'kids', 'member', 'visitor'];
const SITE_URL = 'https://novaliancaesperancajp.com.br';

const slug = (name: string) =>
  name.normalize('NFD').replace(/[\u0300-\u036f]/g, '')
    .toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'usuario';

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors });
  try {
    const url = Deno.env.get('SUPABASE_URL')!;
    const anon = createClient(url, Deno.env.get('SUPABASE_ANON_KEY')!, {
      global: { headers: { Authorization: req.headers.get('Authorization') ?? '' } },
    });
    const { data: { user } } = await anon.auth.getUser();
    if (!user?.email) return Response.json({ error: 'Não autenticado' }, { status: 401, headers: cors });

    const admin = createClient(url, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!);
    const { data: myProfile } = await admin
      .from('app_profiles').select('role').eq('id', user.id).maybeSingle();
    if (myProfile?.role !== 'admin') {
      return Response.json({ error: 'Somente administradores gerenciam usuários' }, { status: 403, headers: cors });
    }

    const body = await req.json().catch(() => ({}));
    const action = body.action as string;

    if (action === 'list') {
      const [{ data: authList, error: authErr }, { data: profiles }] = await Promise.all([
        admin.auth.admin.listUsers({ page: 1, perPage: 200 }),
        admin.from('app_profiles').select('*'),
      ]);
      if (authErr) throw authErr;
      const byId = new Map((profiles ?? []).map((p) => [p.id, p]));
      const users = authList.users.map((u) => {
        const p = byId.get(u.id);
        return {
          id: u.id,
          email: u.email,
          name: p?.name ?? u.user_metadata?.name ?? '',
          username: p?.username ?? '',
          role: p?.role ?? null,
          is_louvor_member: Boolean(p?.is_louvor_member),
          is_tesoureiro: Boolean(p?.is_tesoureiro),
          is_kids_team_member: Boolean(p?.is_kids_team_member),
          is_louvor_admin: Boolean(p?.is_louvor_admin),
          confirmed: Boolean(u.email_confirmed_at),
          invited_at: u.invited_at ?? null,
          last_sign_in_at: u.last_sign_in_at ?? null,
          created_at: u.created_at,
        };
      }).sort((a, b) => (a.name || a.email).localeCompare(b.name || b.email, 'pt-BR'));
      return Response.json({ users }, { headers: cors });
    }

    if (action === 'invite' || action === 'resend') {
      const email = String(body.email ?? '').trim().toLowerCase();
      const name = String(body.name ?? '').trim();
      const role = ROLES.includes(body.role) ? body.role : 'member';
      if (!email.includes('@')) return Response.json({ error: 'E-mail inválido' }, { status: 400, headers: cors });
      const { data, error } = await admin.auth.admin.inviteUserByEmail(email, {
        redirectTo: SITE_URL,
        data: name ? { name } : undefined,
      });
      if (error) return Response.json({ error: error.message }, { status: 400, headers: cors });
      if (data.user) {
        await admin.from('app_profiles').upsert({
          id: data.user.id,
          email,
          name: name || email.split('@')[0],
          username: slug(name || email.split('@')[0]),
          role,
          is_louvor_member: Boolean(body.is_louvor_member),
          is_tesoureiro: Boolean(body.is_tesoureiro),
          is_kids_team_member: Boolean(body.is_kids_team_member),
          is_louvor_admin: Boolean(body.is_louvor_admin),
        }, { onConflict: 'id' });
      }
      return Response.json({ ok: true }, { headers: cors });
    }

    if (action === 'update') {
      const { id } = body;
      if (!id) return Response.json({ error: 'Usuário não informado' }, { status: 400, headers: cors });
      const patch: Record<string, unknown> = {};
      if (body.role !== undefined) {
        if (!ROLES.includes(body.role)) return Response.json({ error: 'Cargo inválido' }, { status: 400, headers: cors });
        // Não deixar a igreja sem admin
        if (body.role !== 'admin') {
          const { data: target } = await admin.from('app_profiles').select('role').eq('id', id).maybeSingle();
          if (target?.role === 'admin') {
            const { count } = await admin.from('app_profiles')
              .select('id', { count: 'exact', head: true }).eq('role', 'admin');
            if ((count ?? 0) <= 1) {
              return Response.json({ error: 'Precisa existir pelo menos um administrador' }, { status: 400, headers: cors });
            }
          }
        }
        patch.role = body.role;
      }
      if (body.name !== undefined && String(body.name).trim()) patch.name = String(body.name).trim();
      if (body.is_louvor_member !== undefined) patch.is_louvor_member = Boolean(body.is_louvor_member);
      if (body.is_tesoureiro !== undefined) patch.is_tesoureiro = Boolean(body.is_tesoureiro);
      if (body.is_kids_team_member !== undefined) patch.is_kids_team_member = Boolean(body.is_kids_team_member);
      if (body.is_louvor_admin !== undefined) patch.is_louvor_admin = Boolean(body.is_louvor_admin);
      const { error } = await admin.from('app_profiles').update(patch).eq('id', id);
      if (error) return Response.json({ error: error.message }, { status: 400, headers: cors });
      return Response.json({ ok: true }, { headers: cors });
    }

    if (action === 'set_password') {
      const { id, password } = body;
      if (!id) return Response.json({ error: 'Usuário não informado' }, { status: 400, headers: cors });
      if (!password || String(password).length < 8) {
        return Response.json({ error: 'A senha precisa ter pelo menos 8 caracteres' }, { status: 400, headers: cors });
      }
      const { error } = await admin.auth.admin.updateUserById(id, {
        password: String(password),
        email_confirm: true,
      });
      if (error) return Response.json({ error: error.message }, { status: 400, headers: cors });
      return Response.json({ ok: true }, { headers: cors });
    }

    if (action === 'delete') {
      const { id } = body;
      if (!id) return Response.json({ error: 'Usuário não informado' }, { status: 400, headers: cors });
      if (id === user.id) return Response.json({ error: 'Você não pode excluir o próprio acesso' }, { status: 400, headers: cors });
      const { data: target } = await admin.from('app_profiles').select('role').eq('id', id).maybeSingle();
      if (target?.role === 'admin') {
        const { count } = await admin.from('app_profiles')
          .select('id', { count: 'exact', head: true }).eq('role', 'admin');
        if ((count ?? 0) <= 1) {
          return Response.json({ error: 'Precisa existir pelo menos um administrador' }, { status: 400, headers: cors });
        }
      }
      const { error } = await admin.auth.admin.deleteUser(id);
      if (error) return Response.json({ error: error.message }, { status: 400, headers: cors });
      return Response.json({ ok: true }, { headers: cors });
    }

    return Response.json({ error: 'Ação desconhecida' }, { status: 400, headers: cors });
  } catch (err) {
    return Response.json({ error: String(err?.message ?? err) }, { status: 500, headers: cors });
  }
});
