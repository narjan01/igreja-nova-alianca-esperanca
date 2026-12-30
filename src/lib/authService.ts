import { AuthUser, UserRole } from '../types';
import { getSupabase } from './supabase';

// Autenticação real via Supabase Auth.
// - A senha é conferida no servidor do Supabase, nunca no navegador.
// - O cargo (role) vem da tabela public.app_profiles, protegida por RLS:
//   cada usuário só lê o próprio perfil; só admin lê/altera os demais.
// - Não existe login "offline", senha padrão nem hash no código-fonte.
// - A sessão é o token do Supabase Auth, não um JSON editável no
//   localStorage. Editar dados locais não concede acesso a nada, porque
//   quem decide o que pode ser lido/escrito é a RLS do banco.

// Chaves do login antigo (client-side). São apagadas na inicialização
// para não deixar sessão falsa nem dados pessoais em cache no aparelho.
const LEGACY_STORAGE_KEYS = [
  'ina_auth_user_session',
  'cached_church_members',
  'cached_church_cells',
  'SUPABASE_CUSTOM_URL',
  'SUPABASE_CUSTOM_KEY',
];

export const purgeLegacyLocalData = (): void => {
  try {
    LEGACY_STORAGE_KEYS.forEach((key) => localStorage.removeItem(key));
  } catch {
    // localStorage indisponível: nada a limpar.
  }
};

interface AppProfileRow {
  id: string;
  username: string | null;
  name: string;
  email: string;
  role: UserRole;
  network: string | null;
  supervisor_name: string | null;
  is_louvor_member: boolean | null;
  is_tesoureiro: boolean | null;
  is_kids_team_member: boolean | null;
  is_louvor_admin: boolean | null;
}

const profileToAuthUser = (row: AppProfileRow): AuthUser => ({
  id: row.id,
  username: row.username || row.email,
  name: row.name,
  email: row.email,
  role: row.role,
  network: row.network || undefined,
  supervisorName: row.supervisor_name || undefined,
  isLouvorMember: Boolean(row.is_louvor_member),
  isTesoureiro: Boolean(row.is_tesoureiro),
  isKidsTeam: Boolean(row.is_kids_team_member),
  isLouvorAdmin: Boolean(row.is_louvor_admin),
});

export class AuthService {
  private static async fetchProfile(userId: string): Promise<AuthUser | null> {
    const supabase = getSupabase();
    if (!supabase) return null;

    const { data, error } = await supabase
      .from('app_profiles')
      .select('id, username, name, email, role, network, supervisor_name, is_louvor_member, is_tesoureiro, is_kids_team_member, is_louvor_admin')
      .eq('id', userId)
      .single();

    if (error || !data) return null;
    return profileToAuthUser(data as AppProfileRow);
  }

  /** Envia e-mail de recuperação de senha (Supabase Auth). */
  static async requestPasswordReset(email: string): Promise<{ success: boolean; message: string }> {
    const cleanEmail = email.trim().toLowerCase();
    if (!cleanEmail.includes('@')) {
      return { success: false, message: 'Informe o e-mail cadastrado para receber o link de recuperação.' };
    }
    const supabase = getSupabase();
    if (!supabase) return { success: false, message: 'Serviço de autenticação não configurado.' };
    const { error } = await supabase.auth.resetPasswordForEmail(cleanEmail, {
      redirectTo: window.location.origin,
    });
    if (error) return { success: false, message: 'Não foi possível enviar agora. Tente novamente em alguns minutos.' };
    return { success: true, message: 'Se o e-mail estiver cadastrado, você receberá um link para criar uma nova senha.' };
  }

  static async firstAccess(action: string, payload: Record<string, string> = {}) {
    const supabase = getSupabase();
    if (!supabase) return { error: 'Serviço não configurado.' };
    const { data, error } = await supabase.functions.invoke('first-access', { body: { action, ...payload } });
    if (error) {
      try { const ctx = await (error as any).context?.json(); if (ctx?.error) return ctx; } catch { /* */ }
      return { error: 'Não foi possível agora. Tente novamente.' };
    }
    return data;
  }

  static async sendEmailCode(email: string) {
    const supabase = getSupabase();
    if (!supabase) return { success: false, message: 'Serviço não configurado.' };
    const { error } = await supabase.auth.signInWithOtp({ email: email.trim().toLowerCase(), options: { shouldCreateUser: true } });
    return error
      ? { success: false, message: 'Não foi possível enviar o código. Tente novamente em alguns minutos.' }
      : { success: true, message: 'Enviamos um código para o seu e-mail.' };
  }

  static async verifyEmailCode(email: string, code: string): Promise<{ success: boolean; user?: AuthUser; message?: string }> {
    const supabase = getSupabase();
    if (!supabase) return { success: false, message: 'Serviço não configurado.' };
    const { data, error } = await supabase.auth.verifyOtp({ email: email.trim().toLowerCase(), token: code.trim(), type: 'email' });
    if (error || !data.user) return { success: false, message: 'Código incorreto ou expirado.' };
    let user = await this.fetchProfile(data.user.id);
    if (!user) { await this.firstAccess('ensure_profile'); user = await this.fetchProfile(data.user.id); }
    if (!user) return { success: false, message: 'Não foi possível liberar seu acesso. Fale com o administrador.' };
    purgeLegacyLocalData();
    return { success: true, user };
  }

  static async loginWithGoogle(): Promise<{ success: boolean; message?: string }> {
    const supabase = getSupabase();
    if (!supabase) return { success: false, message: 'Serviço não configurado.' };
    const { error } = await supabase.auth.signInWithOAuth({
      provider: 'google',
      options: { redirectTo: window.location.origin },
    });
    return error ? { success: false, message: 'Login com Google indisponível no momento.' } : { success: true };
  }

  static async login(
    email: string,
    password: string
  ): Promise<{ success: boolean; user?: AuthUser; message?: string }> {
    const cleanEmail = email.trim().toLowerCase();

    if (!cleanEmail || !password) {
      return { success: false, message: 'Informe o e-mail e a senha.' };
    }
    if (!cleanEmail.includes('@')) {
      return {
        success: false,
        message: 'Use o e-mail cadastrado na liderança (não há mais usuário/senha padrão).',
      };
    }

    const supabase = getSupabase();
    if (!supabase) {
      return { success: false, message: 'Serviço de autenticação não configurado.' };
    }

    try {
      const { data, error } = await supabase.auth.signInWithPassword({
        email: cleanEmail,
        password,
      });

      if (error || !data.user) {
        return { success: false, message: 'E-mail ou senha incorretos.' };
      }

      const user = await this.fetchProfile(data.user.id);
      if (!user) {
        // Conta existe no Auth, mas sem perfil/cargo liberado: sem acesso.
        await supabase.auth.signOut();
        return {
          success: false,
          message: 'Sua conta ainda não tem cargo liberado no painel. Fale com o administrador.',
        };
      }

      purgeLegacyLocalData();
      return { success: true, user };
    } catch (err) {
      console.error('Erro na autenticação:', err);
      return { success: false, message: 'Falha ao autenticar. Tente novamente.' };
    }
  }

  /** Restaura a sessão real do Supabase Auth, se houver. */
  static async getCurrentUser(): Promise<AuthUser | null> {
    purgeLegacyLocalData();
    const supabase = getSupabase();
    if (!supabase) return null;

    try {
      const { data, error } = await supabase.auth.getSession();
      if (error || !data.session?.user) return null;
      let profile = await this.fetchProfile(data.session.user.id);
      if (!profile) {
        await this.firstAccess('ensure_profile');
        profile = await this.fetchProfile(data.session.user.id);
      }
      return profile;
    } catch {
      return null;
    }
  }

  static async logout(): Promise<void> {
    purgeLegacyLocalData();
    const supabase = getSupabase();
    if (supabase) {
      try {
        await supabase.auth.signOut();
      } catch {
        // Sessão local já foi limpa acima.
      }
    }
  }

  static hasAccess(user: AuthUser | null, module: 'igreja' | 'redes' | 'celulas' | 'louvor' | 'trilhas' | 'kids' | 'escalas' | 'financeiro'): boolean {
    if (!user) return false;
    if (user.role === 'admin') return true;

    switch (module) {
      case 'igreja':
        return user.role === 'pastor';
      case 'redes':
        return user.role === 'supervisor';
      case 'celulas':
        return user.role === 'pastor' || user.role === 'supervisor' || user.role === 'leader';
      case 'louvor':
        return user.role === 'louvor' || Boolean(user.isLouvorMember);
      case 'escalas':
        return user.role === 'pastor';
      case 'financeiro':
        return user.role === 'pastor' || Boolean(user.isTesoureiro);
      case 'kids':
        return true; // toda pessoa com perfil acessa (RLS filtra o alcance; equipe pela flag)
      case 'trilhas':
        return user.role !== 'visitor'; // visitante: só Kids + Minha Área
      default:
        return false;
    }
  }

  static getRoleLabel(role: UserRole): string {
    switch (role) {
      case 'admin':
        return 'Administrador';
      case 'pastor':
        return 'Pastor';
      case 'supervisor':
        return 'Supervisor de Rede';
      case 'leader':
        return 'Líder de Célula';
      case 'louvor':
        return 'Ministério de Louvor';
      case 'member':
        return 'Membro';
      case 'kids':
        return 'Equipe Kids';
      case 'visitor':
        return 'Visitante';
      default:
        return role;
    }
  }
}
