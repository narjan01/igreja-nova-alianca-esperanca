import { getSupabase } from './supabase';

// Módulo Kids nativo do site — equivalente próprio ao módulo pago da
// inChurch. A RLS decide o alcance: admin/pastor e equipe Kids gerenciam;
// responsável só enxerga as próprias crianças. Dados de menores nunca
// são públicos (supabase/kids_2026-12-22.sql).

export interface KidsClass {
  id: string;
  name: string;
  age_min: number;
  age_max: number;
  room: string | null;
  capacity: number | null;
  is_active: boolean;
}

export interface KidsChild {
  id: string;
  name: string;
  birth_date: string | null;
  guardian_name: string | null;
  guardian_phone: string | null;
  guardian_email: string | null;
  allergies: string | null;
  notes: string | null;
  is_active: boolean;
}

export interface KidsCheckin {
  id: string;
  child_id: string;
  class_id: string | null;
  service_date: string;
  security_code: string;
  checked_in_at: string;
  checked_out_at: string | null;
  checked_in_by: string | null;
  checked_out_by: string | null;
}

export interface KidsTeamMember {
  email: string;
  name: string | null;
}

export interface KidsData {
  classes: KidsClass[];
  children: KidsChild[];
  checkins: KidsCheckin[];
  team: KidsTeamMember[];
}

const empty: KidsData = { classes: [], children: [], checkins: [], team: [] };

export const ageOf = (birthDate: string | null): number | null => {
  if (!birthDate) return null;
  const birth = new Date(birthDate + 'T12:00:00');
  const now = new Date();
  let age = now.getFullYear() - birth.getFullYear();
  const m = now.getMonth() - birth.getMonth();
  if (m < 0 || (m === 0 && now.getDate() < birth.getDate())) age--;
  return age;
};

export const newSecurityCode = (): string => {
  const chars = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
  let code = '';
  for (let i = 0; i < 4; i++) code += chars[Math.floor(Math.random() * chars.length)];
  return code;
};

export class KidsService {
  static async loadAll(): Promise<{ data: KidsData; error?: string }> {
    const supabase = getSupabase();
    if (!supabase) return { data: empty, error: 'Supabase não configurado.' };

    const since = new Date(Date.now() - 60 * 24 * 3600 * 1000).toISOString().slice(0, 10);
    const [classes, children, checkins, team] = await Promise.all([
      supabase.from('kids_classes').select('*').order('age_min'),
      supabase.from('kids_children').select('*').order('name'),
      supabase.from('kids_checkins').select('*').gte('service_date', since).order('checked_in_at', { ascending: false }),
      supabase.from('kids_team').select('*').order('email'),
    ]);

    const firstError = [classes, children, checkins, team].find((r) => r.error);
    if (firstError?.error) return { data: empty, error: firstError.error.message };

    return {
      data: {
        classes: (classes.data || []) as KidsClass[],
        children: (children.data || []) as KidsChild[],
        checkins: (checkins.data || []) as KidsCheckin[],
        team: (team.data || []) as KidsTeamMember[],
      },
    };
  }

  static async saveChild(input: Partial<KidsChild>): Promise<string | null> {
    const supabase = getSupabase();
    if (!supabase) return 'Supabase não configurado.';
    const payload = {
      name: input.name,
      birth_date: input.birth_date || null,
      guardian_name: input.guardian_name || null,
      guardian_phone: input.guardian_phone || null,
      guardian_email: input.guardian_email ? input.guardian_email.trim().toLowerCase() : null,
      allergies: input.allergies || null,
      notes: input.notes || null,
      is_active: input.is_active ?? true,
      updated_at: new Date().toISOString(),
    };
    const { error } = input.id
      ? await supabase.from('kids_children').update(payload).eq('id', input.id)
      : await supabase.from('kids_children').insert(payload);
    return error ? error.message : null;
  }

  static async deleteChild(id: string): Promise<string | null> {
    const supabase = getSupabase();
    if (!supabase) return 'Supabase não configurado.';
    const { error } = await supabase.from('kids_children').delete().eq('id', id);
    return error ? error.message : null;
  }

  static async saveClass(input: Partial<KidsClass>): Promise<string | null> {
    const supabase = getSupabase();
    if (!supabase) return 'Supabase não configurado.';
    const payload = {
      name: input.name,
      age_min: input.age_min ?? 0,
      age_max: input.age_max ?? 11,
      room: input.room || null,
      capacity: input.capacity || null,
      is_active: input.is_active ?? true,
    };
    const { error } = input.id
      ? await supabase.from('kids_classes').update(payload).eq('id', input.id)
      : await supabase.from('kids_classes').insert(payload);
    return error ? error.message : null;
  }

  static async deleteClass(id: string): Promise<string | null> {
    const supabase = getSupabase();
    if (!supabase) return 'Supabase não configurado.';
    const { error } = await supabase.from('kids_classes').delete().eq('id', id);
    return error ? error.message : null;
  }

  static async checkIn(
    childId: string,
    classId: string | null,
    code: string,
    byEmail: string
  ): Promise<string | null> {
    const supabase = getSupabase();
    if (!supabase) return 'Supabase não configurado.';
    const { error } = await supabase.from('kids_checkins').insert({
      child_id: childId,
      class_id: classId,
      security_code: code,
      checked_in_by: byEmail,
    });
    return error ? error.message : null;
  }

  static async checkOut(checkinId: string, byEmail: string): Promise<string | null> {
    const supabase = getSupabase();
    if (!supabase) return 'Supabase não configurado.';
    const { error } = await supabase
      .from('kids_checkins')
      .update({ checked_out_at: new Date().toISOString(), checked_out_by: byEmail })
      .eq('id', checkinId);
    return error ? error.message : null;
  }

  static async addTeamMember(email: string, name?: string): Promise<string | null> {
    const supabase = getSupabase();
    if (!supabase) return 'Supabase não configurado.';
    const { error } = await supabase
      .from('kids_team')
      .insert({ email: email.trim().toLowerCase(), name: name || null });
    return error ? error.message : null;
  }

  static async removeTeamMember(email: string): Promise<string | null> {
    const supabase = getSupabase();
    if (!supabase) return 'Supabase não configurado.';
    const { error } = await supabase.from('kids_team').delete().eq('email', email);
    return error ? error.message : null;
  }
}
