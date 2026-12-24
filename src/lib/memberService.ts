import { getSupabase } from './supabase';

export interface MyCell {
  id: number;
  name: string;
  category: string | null;
  address: string | null;
  meeting_day: string | null;
  meeting_time: string | null;
  leaders: { name: string }[];
  roster: { display_name: string; role: string }[];
  isLeader: boolean;
  weekdays: string[];
}

export async function getMyCells(email: string): Promise<MyCell[]> {
  const supabase = getSupabase();
  if (!supabase) return [];
  const { data: memberRows } = await supabase.from('members').select('id').ilike('email', email);
  const memberIds = (memberRows || []).map((m: { id: number }) => m.id);
  const { data: myRoster } = memberIds.length
    ? await supabase.from('cell_roster').select('cell_id').in('member_id', memberIds)
    : { data: [] as { cell_id: number }[] };
  const rosterCellIds = new Set((myRoster || []).map((r: { cell_id: number }) => r.cell_id));
  // Células visíveis para mim (RLS): lideradas/supervisionadas + a minha da lista.
  // Filtramos pelo meu e-mail na liderança para o admin não ver todas aqui.
  const { data: visibleCells } = await supabase.from('cells').select('*');
  const emailLc = email.toLowerCase();
  const hasMe = (people: unknown) =>
    Array.isArray(people) && (people as { email?: string }[]).some((x) => (x?.email || '').toLowerCase() === emailLc);
  const myCells = (visibleCells || []).filter(
    (c: Record<string, unknown>) => rosterCellIds.has(c.id as number) || hasMe(c.leaders) || hasMe(c.supervisors),
  );
  const cellIds = myCells.map((c: Record<string, unknown>) => c.id as number);
  if (cellIds.length === 0) return [];
  const { data: roster } = await supabase
    .from('cell_roster').select('cell_id, display_name, role').in('cell_id', cellIds).order('display_name');
  const cells = myCells;
  return (cells || []).map((c: Record<string, unknown>) => ({
    id: c.id as number,
    name: String(c.name || 'Célula'),
    category: (c.category as string) || null,
    address: (c.address as string) || null,
    meeting_day: Array.isArray(c.weekdays) ? (c.weekdays as string[]).join(', ') : ((c.meeting_day as string) || null),
    meeting_time: (c.meeting_time as string) || (c.time as string) || null,
    leaders: Array.isArray(c.leaders)
      ? (c.leaders as { name?: string }[]).filter((l) => l?.name).map((l) => ({ name: String(l.name) }))
      : [],
    roster: (roster || [])
      .filter((r: { cell_id: number }) => r.cell_id === c.id)
      .map((r: { display_name: string; role: string }) => ({ display_name: r.display_name, role: r.role })),
    isLeader: Array.isArray(c.leaders)
      ? (c.leaders as { email?: string }[]).some((l) => (l?.email || '').toLowerCase() === emailLc)
      : false,
    weekdays: Array.isArray(c.weekdays) ? (c.weekdays as string[]) : [],
  }));
}

export interface MyChild {
  id: string;
  full_name: string;
  birth_date: string | null;
  allergies: string | null;
  restrictions: string | null;
  class_id: string | null;
}

export async function getMyChildren(email: string): Promise<MyChild[]> {
  const supabase = getSupabase();
  if (!supabase) return [];
  const { data: guardians } = await supabase
    .from('kids_guardians').select('child_id').ilike('email', email);
  const ids = [...new Set((guardians || []).map((g: { child_id: string }) => g.child_id))];
  if (ids.length === 0) return [];
  const { data } = await supabase.from('kids_children').select('*').in('id', ids).order('full_name');
  return (data as MyChild[]) || [];
}

export async function registerMyChild(input: {
  childName: string;
  birthDate: string | null;
  allergies: string | null;
  restrictions: string | null;
  notes: string | null;
  guardianName: string;
  guardianEmail: string;
  guardianPhone: string | null;
  relationship: string;
}): Promise<void> {
  const supabase = getSupabase();
  if (!supabase) throw new Error('Supabase não configurado');
  const childId = crypto.randomUUID();
  const { error: childError } = await supabase.from('kids_children').insert({
    id: childId,
    full_name: input.childName,
    birth_date: input.birthDate,
    allergies: input.allergies,
    restrictions: input.restrictions,
    notes: input.notes,
    is_active: true,
  });
  if (childError) throw new Error(childError.message);
  const { error: guardianError } = await supabase.from('kids_guardians').insert({
    child_id: childId,
    name: input.guardianName,
    relationship: input.relationship,
    phone: input.guardianPhone,
    email: input.guardianEmail,
    can_pickup: true,
  });
  if (guardianError) throw new Error(guardianError.message);
}

export async function getMyTrailsSummary(email: string): Promise<{ trailName: string; done: number; total: number }[]> {
  const supabase = getSupabase();
  if (!supabase) return [];
  const { data: enrollments } = await supabase
    .from('trail_enrollments').select('id, trail_id').ilike('email', email);
  if (!enrollments || enrollments.length === 0) return [];
  const out: { trailName: string; done: number; total: number }[] = [];
  for (const enr of enrollments as { id: string; trail_id: string }[]) {
    const [{ data: trail }, { data: stages }, { data: progress }] = await Promise.all([
      supabase.from('trails').select('name').eq('id', enr.trail_id).maybeSingle(),
      supabase.from('trail_stages').select('id').eq('trail_id', enr.trail_id),
      supabase.from('trail_progress').select('step_id').eq('enrollment_id', enr.id),
    ]);
    const stageIds = (stages || []).map((s: { id: string }) => s.id);
    const { count } = stageIds.length
      ? await supabase.from('trail_steps').select('id', { count: 'exact', head: true }).in('stage_id', stageIds)
      : { count: 0 };
    out.push({ trailName: trail?.name || 'Trilha', done: progress?.length || 0, total: count || 0 });
  }
  return out;
}

export interface CellReport {
  id: string;
  cell_id: number;
  report_date: string;
  present_names: string[];
  visitors_count: number;
  visitors_names: string | null;
  amount: number | null;
  notes: string | null;
  created_by: string | null;
  status?: string;
  source?: string;
  present_count?: number | null;
}

export async function getCellReports(cellId: number): Promise<CellReport[]> {
  const supabase = getSupabase();
  if (!supabase) return [];
  const { data } = await supabase
    .from('cell_reports').select('*').eq('cell_id', cellId).order('report_date', { ascending: false });
  return (data as CellReport[]) || [];
}

export async function saveCellReport(input: {
  cellId: number;
  reportDate: string;
  presentNames: string[];
  visitorsCount: number;
  visitorsNames: string | null;
  amount: number | null;
  notes: string | null;
  createdBy: string;
  status?: string;
}): Promise<void> {
  const supabase = getSupabase();
  if (!supabase) throw new Error('Supabase não configurado');
  const { error } = await supabase.from('cell_reports').upsert(
    {
      cell_id: input.cellId,
      report_date: input.reportDate,
      present_names: input.presentNames,
      visitors_count: input.visitorsCount,
      visitors_names: input.visitorsNames,
      amount: input.amount,
      notes: input.notes,
      created_by: input.createdBy,
      status: input.status || 'preenchido',
      source: 'app',
      present_count: input.presentNames.length,
    },
    { onConflict: 'cell_id,report_date' },
  );
  if (error) throw new Error(error.message);
}
