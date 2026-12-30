import { getSupabase } from './supabase';

export interface LouvorMember { id: string; name: string; function: string; active: boolean; sort: number; member_id?: number | null; email?: string | null; removed_year?: number | null; removed_month?: number | null; photo?: string | null }
export interface LouvorMonthly { member_id: string; year: number; month: number; status: 'pago' | 'pendente' | 'adiantamento' }
export interface LouvorEntry { id: string; year: number; month: number; kind: 'despesa' | 'oferta' | 'adiantamento'; description: string; amount: number }
export interface LouvorConfra { id: string; year: number; name: string; invited_by: string; kinship: string; set_status: string; out_status: string; nov_status: string; sort: number }
export interface LouvorEvent { id: string; event_date: string; title: string; category: string; escalados: string[] }
export interface LouvorConfig { monthlyFee: number; confraFee: number; openingBalance: number; showConfra?: boolean }

const sb = () => { const s = getSupabase(); if (!s) throw new Error('Supabase não configurado.'); return s; };

export const louvorService = {
  async loadAll(year: number) {
    const s = sb();
    const [members, monthly, entries, confra, events, settings] = await Promise.all([
      s.from('louvor_members').select('*').order('sort'),
      s.from('louvor_monthly').select('*').eq('year', year),
      s.from('louvor_entries').select('*').eq('year', year),
      s.from('louvor_confra').select('*').eq('year', year).order('sort'),
      s.from('louvor_events').select('*').gte('event_date', `${year}-01-01`).lte('event_date', `${year}-12-31`).order('event_date'),
      s.from('louvor_settings').select('*').eq('key', 'config').maybeSingle(),
    ]);
    for (const r of [members, monthly, entries, confra, events]) if (r.error) throw new Error(r.error.message);
    const linkedIds = [...new Set((members.data || []).map((m: any) => m.member_id).filter(Boolean))];
    if (linkedIds.length) {
      const { data: photos } = await s.from('members').select('id,photo').in('id', linkedIds);
      const map = new Map((photos || []).map((x: any) => [x.id, x.photo || null]));
      (members.data || []).forEach((m: any) => { m.photo = m.member_id ? map.get(m.member_id) || null : null; });
    }
    return {
      members: (members.data || []) as LouvorMember[],
      monthly: (monthly.data || []) as LouvorMonthly[],
      entries: (entries.data || []) as LouvorEntry[],
      confra: (confra.data || []) as LouvorConfra[],
      events: (events.data || []) as LouvorEvent[],
      config: (settings.data?.value || { monthlyFee: 10, confraFee: 15, openingBalance: 0 }) as LouvorConfig,
    };
  },
  async setMonthly(memberId: string, year: number, month: number, status: string) {
    const { error } = await sb().from('louvor_monthly').upsert(
      { member_id: memberId, year, month, status, paid_at: status === 'pago' ? new Date().toISOString() : null },
      { onConflict: 'member_id,year,month' });
    if (error) throw new Error(error.message);
  },
  async saveMember(m: Partial<LouvorMember>) {
    const s = sb();
    const { error } = m.id ? await s.from('louvor_members').update(m).eq('id', m.id) : await s.from('louvor_members').insert(m);
    if (error) throw new Error(error.message);
  },
  async removeMember(id: string, year: number, month: number) {
    const s = sb();
    const { error } = await s.from('louvor_members').update({ active: false, removed_year: year, removed_month: month }).eq('id', id);
    if (error) throw new Error(error.message);
    // Apaga só os meses seguintes ao da remoção (o mês atual continua aparecendo)
    await s.from('louvor_monthly').delete().eq('member_id', id).or(`year.gt.${year},and(year.eq.${year},month.gt.${month})`);
  },
  async reactivateMember(id: string) {
    const { error } = await sb().from('louvor_members').update({ active: true, removed_year: null, removed_month: null }).eq('id', id);
    if (error) throw new Error(error.message);
  },
  async adiantamento(memberId: string, name: string, year: number, currentMonth: number, months: number[], amount: number) {
    const s = sb();
    for (const m of months) {
      const { error } = await s.from('louvor_monthly').upsert(
        { member_id: memberId, year, month: m, status: 'adiantamento' }, { onConflict: 'member_id,year,month' });
      if (error) throw new Error(error.message);
    }
    const label = months.map((m) => String(m).padStart(2, '0')).join(', ');
    const { error } = await s.from('louvor_entries').insert({
      year, month: currentMonth, kind: 'adiantamento',
      description: `Mensalidade adiantada - ${name} (${label}/${year})`, amount,
    });
    if (error) throw new Error(error.message);
  },
  async saveEntry(e: Partial<LouvorEntry>) {
    const s = sb();
    const { error } = e.id ? await s.from('louvor_entries').update(e).eq('id', e.id) : await s.from('louvor_entries').insert(e);
    if (error) throw new Error(error.message);
  },
  async deleteEntry(id: string) {
    const { error } = await sb().from('louvor_entries').delete().eq('id', id);
    if (error) throw new Error(error.message);
  },
  async saveConfra(c: Partial<LouvorConfra>) {
    const s = sb();
    const { error } = c.id ? await s.from('louvor_confra').update(c).eq('id', c.id) : await s.from('louvor_confra').insert(c);
    if (error) throw new Error(error.message);
  },
  async saveEvent(e: Partial<LouvorEvent>) {
    const s = sb();
    const { error } = e.id ? await s.from('louvor_events').update(e).eq('id', e.id) : await s.from('louvor_events').insert(e);
    if (error) throw new Error(error.message);
  },
  async deleteEvent(id: string) {
    const { error } = await sb().from('louvor_events').delete().eq('id', id);
    if (error) throw new Error(error.message);
  },
  async attendance(eventId: string) {
    const { data, error } = await sb().from('louvor_attendance').select('*').eq('event_id', eventId);
    if (error) throw new Error(error.message);
    return data || [];
  },
  async saveAttendance(eventId: string, rows: { member_name: string; status: string }[]) {
    const { error } = await sb().from('louvor_attendance').upsert(
      rows.map((r) => ({ event_id: eventId, ...r })), { onConflict: 'event_id,member_name' });
    if (error) throw new Error(error.message);
  },
  async saveConfig(config: LouvorConfig) {
    const { error } = await sb().from('louvor_settings').upsert({ key: 'config', value: config });
    if (error) throw new Error(error.message);
  },
  async template(key = 'email_template') {
    const { data } = await sb().from('louvor_settings').select('value').eq('key', key).maybeSingle();
    return (data?.value || { subject: '', body: '' }) as { subject: string; body: string };
  },
  async saveTemplate(t: { subject: string; body: string }, key = 'email_template') {
    const { error } = await sb().from('louvor_settings').upsert({ key, value: t });
    if (error) throw new Error(error.message);
  },
  async rollover(year: number, month: number, sendEmail: boolean, mode?: string) {
    const { data, error } = await sb().functions.invoke('louvor-monthly', { body: { year, month, send_email: sendEmail, mode, force: mode === 'reminder' } });
    if (error) throw new Error(error.message);
    if (data?.error) throw new Error(data.error);
    return data;
  },
  async pix(body: Record<string, unknown>) {
    const { data, error } = await sb().functions.invoke('louvor-pix', { body });
    if (error) throw new Error(error.message);
    if (data?.error) throw new Error(data.error);
    return data;
  },
};
