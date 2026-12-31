import { getSupabase } from './supabase';

// Trilhas (jornadas) nativas do site — equivalente próprio ao módulo pago
// da inChurch. Quem decide o que cada pessoa vê/edita é a RLS do banco
// (supabase/trilhas_2026-12-22.sql): admin/pastor tudo, equipe da trilha
// gerencia a sua, participante vê a própria e marca os próprios passos.

export type TrailContentType = 'texto' | 'video' | 'link' | 'material' | 'atividade';

export interface Trail {
  id: string;
  name: string;
  description: string | null;
  sequential: boolean;
  is_private: boolean;
  is_active: boolean;
  team_emails: string[];
  created_at: string;
}

export interface TrailStage {
  id: string;
  trail_id: string;
  name: string;
  description: string | null;
  position: number;
}

export interface TrailStep {
  id: string;
  stage_id: string;
  title: string;
  description: string | null;
  content_type: TrailContentType;
  content_url: string | null;
  position: number;
}

export interface TrailEnrollment {
  id: string;
  trail_id: string;
  member_id: number | null;
  display_name: string;
  email: string | null;
  status: 'em_andamento' | 'concluido' | 'pausado';
  enrolled_at: string;
}

export interface TrailProgress {
  id: string;
  enrollment_id: string;
  step_id: string;
  completed_at: string;
  completed_by: string | null;
}

export interface TrailsData {
  trails: Trail[];
  stages: TrailStage[];
  steps: TrailStep[];
  enrollments: TrailEnrollment[];
  progress: TrailProgress[];
}

const empty: TrailsData = { trails: [], stages: [], steps: [], enrollments: [], progress: [] };

export class TrailsService {
  static async loadScope() {
    const supabase = getSupabase(); if (!supabase) return { cells: [] as any[], roster: [] as any[], members: [] as any[] };
    const [cells, roster, members] = await Promise.all([
      supabase.from('cells').select('id,name,network,category'),
      supabase.from('cell_roster').select('cell_id,member_id,display_name'),
      supabase.from('members').select('id,full_name,email,photo'),
    ]);
    return { cells: cells.data || [], roster: roster.data || [], members: members.data || [] };
  }

  static async loadAll(): Promise<{ data: TrailsData; error?: string }> {
    const supabase = getSupabase();
    if (!supabase) return { data: empty, error: 'Supabase não configurado.' };

    const [trails, stages, steps, enrollments, progress] = await Promise.all([
      supabase.from('trails').select('*').order('created_at'),
      supabase.from('trail_stages').select('*').order('position'),
      supabase.from('trail_steps').select('*').order('position'),
      supabase.from('trail_enrollments').select('*').order('enrolled_at'),
      supabase.from('trail_progress').select('*'),
    ]);

    const firstError = [trails, stages, steps, enrollments, progress].find((r) => r.error);
    if (firstError?.error) {
      return { data: empty, error: firstError.error.message };
    }

    return {
      data: {
        trails: (trails.data || []) as Trail[],
        stages: (stages.data || []) as TrailStage[],
        steps: (steps.data || []) as TrailStep[],
        enrollments: (enrollments.data || []) as TrailEnrollment[],
        progress: (progress.data || []) as TrailProgress[],
      },
    };
  }

  static async createTrail(input: Partial<Trail>): Promise<string | null> {
    const supabase = getSupabase();
    if (!supabase) return 'Supabase não configurado.';
    const { error } = await supabase.from('trails').insert({
      name: input.name,
      description: input.description || null,
      sequential: input.sequential ?? true,
      is_private: input.is_private ?? false,
      is_active: input.is_active ?? true,
      team_emails: input.team_emails || [],
    });
    return error ? error.message : null;
  }

  static async updateTrail(id: string, input: Partial<Trail>): Promise<string | null> {
    const supabase = getSupabase();
    if (!supabase) return 'Supabase não configurado.';
    const { error } = await supabase
      .from('trails')
      .update({ ...input, updated_at: new Date().toISOString() })
      .eq('id', id);
    return error ? error.message : null;
  }

  static async deleteTrail(id: string): Promise<string | null> {
    const supabase = getSupabase();
    if (!supabase) return 'Supabase não configurado.';
    const { error } = await supabase.from('trails').delete().eq('id', id);
    return error ? error.message : null;
  }

  static async createStage(trailId: string, name: string, position: number): Promise<string | null> {
    const supabase = getSupabase();
    if (!supabase) return 'Supabase não configurado.';
    const { error } = await supabase
      .from('trail_stages')
      .insert({ trail_id: trailId, name, position });
    return error ? error.message : null;
  }

  static async deleteStage(id: string): Promise<string | null> {
    const supabase = getSupabase();
    if (!supabase) return 'Supabase não configurado.';
    const { error } = await supabase.from('trail_stages').delete().eq('id', id);
    return error ? error.message : null;
  }

  static async createStep(
    stageId: string,
    input: { title: string; description?: string; content_type: TrailContentType; content_url?: string },
    position: number
  ): Promise<string | null> {
    const supabase = getSupabase();
    if (!supabase) return 'Supabase não configurado.';
    const { error } = await supabase.from('trail_steps').insert({
      stage_id: stageId,
      title: input.title,
      description: input.description || null,
      content_type: input.content_type,
      content_url: input.content_url || null,
      position,
    });
    return error ? error.message : null;
  }

  static async deleteStep(id: string): Promise<string | null> {
    const supabase = getSupabase();
    if (!supabase) return 'Supabase não configurado.';
    const { error } = await supabase.from('trail_steps').delete().eq('id', id);
    return error ? error.message : null;
  }

  static async enroll(
    trailId: string,
    displayName: string,
    email?: string,
    memberId?: number
  ): Promise<string | null> {
    const supabase = getSupabase();
    if (!supabase) return 'Supabase não configurado.';
    const { error } = await supabase.from('trail_enrollments').insert({
      trail_id: trailId,
      display_name: displayName,
      email: email ? email.trim().toLowerCase() : null, member_id: memberId ?? null,
    });
    return error ? error.message : null;
  }

  static async removeEnrollment(id: string): Promise<string | null> {
    const supabase = getSupabase();
    if (!supabase) return 'Supabase não configurado.';
    const { error } = await supabase.from('trail_enrollments').delete().eq('id', id);
    return error ? error.message : null;
  }

  static async setStepDone(
    enrollmentId: string,
    stepId: string,
    done: boolean,
    completedBy?: string
  ): Promise<string | null> {
    const supabase = getSupabase();
    if (!supabase) return 'Supabase não configurado.';
    if (done) {
      const { error } = await supabase.from('trail_progress').insert({
        enrollment_id: enrollmentId,
        step_id: stepId,
        completed_by: completedBy || null,
      });
      return error ? error.message : null;
    }
    const { error } = await supabase
      .from('trail_progress')
      .delete()
      .eq('enrollment_id', enrollmentId)
      .eq('step_id', stepId);
    return error ? error.message : null;
  }
}
