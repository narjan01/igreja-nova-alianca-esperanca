import { getSupabase } from './supabase';

// Módulo Kids nativo do site — equivalente próprio ao módulo pago da
// inChurch. Esquema real em produção (supabase/kids_2026-12-22.sql):
// crianças, responsáveis (quem pode retirar), turmas por idade, check-in
// com código de segurança e escala da equipe por culto. A RLS decide o
// alcance: admin/pastor e cargo 'kids' gerenciam; responsável só enxerga
// as próprias crianças. Dados de menores nunca são públicos.

export interface KidsClass {
  id: string;
  name: string;
  age_min: number;
  age_max: number;
  description: string | null;
  is_active: boolean;
}

export interface KidsChild {
  id: string;
  full_name: string;
  birth_date: string | null;
  photo_url: string | null;
  allergies: string | null;
  restrictions: string | null;
  notes: string | null;
  class_id: string | null;
  member_id: number | null;
  is_active: boolean;
}

export interface KidsGuardian {
  id: string;
  child_id: string;
  name: string;
  relationship: string | null;
  phone: string | null;
  email: string | null;
  can_pickup: boolean;
}

export interface KidsCheckin {
  id: string;
  child_id: string;
  class_id: string | null;
  security_code: string;
  checked_in_at: string;
  checked_in_by: string | null;
  checked_out_at: string | null;
  checked_out_by: string | null;
  picked_up_by: string | null;
  behavior_score: number | null;
  checkout_notes: string | null;
  notes: string | null;
}

export type KidsFunction = 'professor' | 'auxiliar' | 'recepcao' | 'coordenacao';

export interface KidsScheduleEntry {
  id: string;
  service_date: string;
  service_name: string;
  class_id: string | null;
  person_name: string;
  person_email: string | null;
  function_name: KidsFunction;
  notes: string | null;
}

export interface KidsData {
  classes: KidsClass[];
  children: KidsChild[];
  guardians: KidsGuardian[];
  checkins: KidsCheckin[];
  schedule: KidsScheduleEntry[];
}

const empty: KidsData = { classes: [], children: [], guardians: [], checkins: [], schedule: [] };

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

    const since = new Date(Date.now() - 60 * 24 * 3600 * 1000).toISOString();
    const sinceDate = since.slice(0, 10);
    const [classes, children, guardians, checkins, schedule] = await Promise.all([
      supabase.from('kids_classes').select('*').order('age_min'),
      supabase.from('kids_children').select('*').order('full_name'),
      supabase.from('kids_guardians').select('*').order('name'),
      supabase.from('kids_checkins').select('*').gte('checked_in_at', since).order('checked_in_at', { ascending: false }),
      supabase.from('kids_schedule').select('*').gte('service_date', sinceDate).order('service_date'),
    ]);

    const firstError = [classes, children, guardians, checkins, schedule].find((r) => r.error);
    if (firstError?.error) return { data: empty, error: firstError.error.message };

    return {
      data: {
        classes: (classes.data || []) as KidsClass[],
        children: (children.data || []) as KidsChild[],
        guardians: (guardians.data || []) as KidsGuardian[],
        checkins: (checkins.data || []) as KidsCheckin[],
        schedule: (schedule.data || []) as KidsScheduleEntry[],
      },
    };
  }

  static async saveChild(input: Partial<KidsChild>): Promise<string | null> {
    const supabase = getSupabase();
    if (!supabase) return 'Supabase não configurado.';
    const payload = {
      full_name: input.full_name,
      birth_date: input.birth_date || null,
      allergies: input.allergies || null,
      restrictions: input.restrictions || null,
      notes: input.notes || null,
      class_id: input.class_id || null,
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

  static async saveGuardian(input: Partial<KidsGuardian>): Promise<string | null> {
    const supabase = getSupabase();
    if (!supabase) return 'Supabase não configurado.';
    const payload = {
      child_id: input.child_id,
      name: input.name,
      relationship: input.relationship || null,
      phone: input.phone || null,
      email: input.email ? input.email.trim().toLowerCase() : null,
      can_pickup: input.can_pickup ?? true,
    };
    const { error } = input.id
      ? await supabase.from('kids_guardians').update(payload).eq('id', input.id)
      : await supabase.from('kids_guardians').insert(payload);
    return error ? error.message : null;
  }

  static async deleteGuardian(id: string): Promise<string | null> {
    const supabase = getSupabase();
    if (!supabase) return 'Supabase não configurado.';
    const { error } = await supabase.from('kids_guardians').delete().eq('id', id);
    return error ? error.message : null;
  }

  static async saveClass(input: Partial<KidsClass>): Promise<string | null> {
    const supabase = getSupabase();
    if (!supabase) return 'Supabase não configurado.';
    const payload = {
      name: input.name,
      age_min: input.age_min ?? 0,
      age_max: input.age_max ?? 11,
      description: input.description || null,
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

  static async checkOut(
    checkinId: string,
    byEmail: string,
    pickedUpBy?: string,
    behaviorScore?: number | null,
    checkoutNotes?: string,
  ): Promise<string | null> {
    const supabase = getSupabase();
    if (!supabase) return 'Supabase não configurado.';
    const { error } = await supabase
      .from('kids_checkins')
      .update({
        checked_out_at: new Date().toISOString(),
        checked_out_by: byEmail,
        picked_up_by: pickedUpBy || null,
        behavior_score: behaviorScore ?? null,
        checkout_notes: checkoutNotes || null,
      })
      .eq('id', checkinId);
    if (error) return error.message;
    // E-mail automático ao responsável com avaliação, hora e quem retirou
    const { error: fnError } = await supabase.functions.invoke('send-kids-checkout-email', {
      body: { checkin_id: checkinId },
    });
    if (fnError) return `Retirada registrada, mas o e-mail ao responsável não saiu: ${fnError.message}`;
    return null;
  }

  static async saveSchedule(input: Partial<KidsScheduleEntry>): Promise<string | null> {
    const supabase = getSupabase();
    if (!supabase) return 'Supabase não configurado.';
    const payload = {
      service_date: input.service_date,
      service_name: input.service_name,
      class_id: input.class_id || null,
      person_name: input.person_name,
      person_email: input.person_email ? input.person_email.trim().toLowerCase() : null,
      function_name: input.function_name || 'professor',
      notes: input.notes || null,
    };
    const { error } = input.id
      ? await supabase.from('kids_schedule').update(payload).eq('id', input.id)
      : await supabase.from('kids_schedule').insert(payload);
    return error ? error.message : null;
  }

  static async deleteSchedule(id: string): Promise<string | null> {
    const supabase = getSupabase();
    if (!supabase) return 'Supabase não configurado.';
    const { error } = await supabase.from('kids_schedule').delete().eq('id', id);
    return error ? error.message : null;
  }
}
