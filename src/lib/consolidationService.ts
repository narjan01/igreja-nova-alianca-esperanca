import { getSupabase } from './supabase';

export interface Consolidation {
  id: string; cell_id: number; cell_name: string; kind: string;
  consolidator: string; integrated: string; step: number; record_date: string | null;
  consolidator_member_ids?: number[]; integrated_member_ids?: number[]; photo_url?: string | null; satisfaction?: number | null; satisfaction_comment?: string | null;
}
export interface ConsolidationAgenda {
  id: string; consolidation_id: string | null; cell_id: number; cell_name: string;
  integrated: string; consolidator: string; step: number; meeting_date: string | null;
}
export interface ConsolidationHistory {
  id: string; consolidation_id: string | null; action: string; cell_name: string;
  kind: string; consolidator: string; integrated: string; step: string; event_date: string; created_at: string;
}
const sb = () => { const s = getSupabase(); if (!s) throw new Error('Supabase não configurado.'); return s; };

async function log(c: Partial<Consolidation>, action: string) {
  await sb().from('consolidation_history').insert({
    consolidation_id: c.id || null, action, cell_id: c.cell_id, cell_name: c.cell_name,
    kind: c.kind, consolidator: c.consolidator, integrated: c.integrated,
    step: String(c.step ?? 0), event_date: c.record_date || '',
  });
}

export const consolidationService = {
  async load() {
    const s = sb();
    const [main, agenda, cells] = await Promise.all([
      s.from('consolidations').select('*').order('integrated'),
      s.from('consolidation_agenda').select('*').order('meeting_date'),
      s.from('cells').select('id,name,category').order('name'),
    ]);
    if (main.error) throw new Error(main.error.message);
    if (agenda.error) throw new Error(agenda.error.message);
    return {
      items: (main.data || []) as Consolidation[],
      agenda: (agenda.data || []) as ConsolidationAgenda[],
      cells: (cells.data || []) as { id: number; name: string; category: string }[],
    };
  },
  async save(c: Partial<Consolidation>) {
    const s = sb();
    if (c.id) {
      const { error } = await s.from('consolidations').update({ ...c, updated_at: new Date().toISOString() }).eq('id', c.id);
      if (error) throw new Error(error.message.includes('unique') ? `O Integrado '${c.integrated}' já está cadastrado.` : error.message);
      await log(c, 'EDIÇÃO');
    } else {
      const { data, error } = await s.from('consolidations').insert(c).select().single();
      if (error) throw new Error(error.message.includes('unique') ? `O Integrado '${c.integrated}' já está cadastrado.` : error.message);
      await s.from('consolidation_agenda').insert({
        consolidation_id: data.id, cell_id: c.cell_id, cell_name: c.cell_name,
        integrated: c.integrated, consolidator: c.consolidator, step: c.step, meeting_date: c.record_date,
      });
      await log({ ...c, id: data.id }, 'INSERÇÃO');
      s.functions.invoke('consolidation-email', { body: { id: data.id } }).catch(() => {});
    }
  },
  async remove(c: Consolidation) {
    const { error } = await sb().from('consolidations').delete().eq('id', c.id);
    if (error) throw new Error(error.message);
    await log({ ...c, id: undefined }, 'EXCLUSÃO');
  },
  async saveAgenda(a: Partial<ConsolidationAgenda>) {
    const s = sb();
    const { error } = a.id
      ? await s.from('consolidation_agenda').update(a).eq('id', a.id)
      : await s.from('consolidation_agenda').insert(a);
    if (error) throw new Error(error.message);
  },
  async removeAgenda(id: string) {
    const { error } = await sb().from('consolidation_agenda').delete().eq('id', id);
    if (error) throw new Error(error.message);
  },
  async cellMembers(cellId: number) {
    const s = sb();
    const { data: roster } = await s.from('cell_roster').select('member_id,display_name').eq('cell_id', cellId);
    const ids = [...new Set((roster || []).map((r: any) => r.member_id).filter(Boolean))];
    const { data: members } = ids.length
      ? await s.from('members').select('id,full_name,email,photo').in('id', ids).order('full_name')
      : { data: [] as any[] };
    return (members || []).map((m: any) => ({ id: m.id, full_name: m.full_name, email: m.email, photo: m.photo || null }));
  },
  async myMember(email: string) {
    const { data } = await sb().from('members').select('id,full_name,photo').ilike('email', email).maybeSingle();
    return data as { id: number; full_name: string; photo: string | null } | null;
  },
  async memberPhotos(ids: number[]) {
    if (!ids.length) return {} as Record<number, { name: string; photo: string | null }>;
    const { data } = await sb().from('members').select('id,full_name,photo').in('id', ids);
    const map: Record<number, { name: string; photo: string | null }> = {};
    (data || []).forEach((m: any) => { map[m.id] = { name: m.full_name, photo: m.photo || null }; });
    return map;
  },
  async history(consolidationId: string) {
    const { data, error } = await sb().from('consolidation_history')
      .select('*').eq('consolidation_id', consolidationId).order('created_at', { ascending: false });
    if (error) throw new Error(error.message);
    return (data || []) as ConsolidationHistory[];
  },
  async removeHistory(id: string) {
    const { error } = await sb().from('consolidation_history').delete().eq('id', id);
    if (error) throw new Error(error.message);
  },
};
