import { getSupabase } from './supabase';

export type ManagedRole =
  | 'admin' | 'pastor' | 'supervisor' | 'leader' | 'louvor' | 'kids' | 'member' | 'visitor';

export const ROLE_OPTIONS: { value: ManagedRole; label: string; hint: string }[] = [
  { value: 'admin', label: 'Administrador', hint: 'Acesso total, incluindo usuários' },
  { value: 'pastor', label: 'Pastor', hint: 'Igreja, células e escalas' },
  { value: 'supervisor', label: 'Supervisor', hint: 'Redes e células que supervisiona' },
  { value: 'leader', label: 'Líder de célula', hint: 'Somente a própria célula' },
  { value: 'louvor', label: 'Ministério de Louvor', hint: 'Financeiro, confraternização e agenda do louvor' },
  { value: 'kids', label: 'Equipe Kids', hint: 'Módulo Kids (check-in e turmas)' },
  { value: 'member', label: 'Membro', hint: 'Minha Área: célula, trilhas e filhos no Kids' },
  { value: 'visitor', label: 'Visitante', hint: 'Só Kids e opção de se tornar membro' },
];

export interface ManagedUser {
  id: string;
  email: string;
  name: string;
  username: string;
  role: ManagedRole | null;
  is_louvor_member: boolean;
  is_tesoureiro: boolean;
  is_kids_team_member: boolean;
  is_louvor_admin: boolean;
  confirmed: boolean;
  invited_at: string | null;
  last_sign_in_at: string | null;
  created_at: string;
}

async function callManageUsers<T>(body: Record<string, unknown>): Promise<T> {
  const supabase = getSupabase();
  if (!supabase) throw new Error('Supabase não configurado');
  const { data, error } = await supabase.functions.invoke('manage-users', { body });
  if (error) {
    let message = error.message;
    try {
      const ctx = (error as { context?: Response }).context;
      if (ctx) message = (await ctx.json())?.error || message;
    } catch { /* mantém mensagem original */ }
    throw new Error(message);
  }
  if (data?.error) throw new Error(data.error);
  return data as T;
}

export const listManagedUsers = async (): Promise<ManagedUser[]> =>
  (await callManageUsers<{ users: ManagedUser[] }>({ action: 'list' })).users;

export const inviteManagedUser = (input: {
  name: string; email: string; role: ManagedRole; is_louvor_member: boolean; is_tesoureiro: boolean; is_kids_team_member: boolean; is_louvor_admin?: boolean;
}) => callManageUsers({ action: 'invite', ...input });

export const resendInvite = (user: ManagedUser) =>
  callManageUsers({
    action: 'resend', email: user.email, name: user.name,
    role: user.role ?? 'member', is_louvor_member: user.is_louvor_member, is_tesoureiro: user.is_tesoureiro, is_kids_team_member: user.is_kids_team_member, is_louvor_admin: user.is_louvor_admin,
  });

export const updateManagedUser = (
  id: string,
  patch: { role?: ManagedRole; name?: string; is_louvor_member?: boolean; is_tesoureiro?: boolean; is_kids_team_member?: boolean; is_louvor_admin?: boolean },
) => callManageUsers({ action: 'update', id, ...patch });

export const deleteManagedUser = (id: string) =>
  callManageUsers({ action: 'delete', id });

export const setManagedUserPassword = (id: string, password: string) =>
  callManageUsers({ action: 'set_password', id, password });
