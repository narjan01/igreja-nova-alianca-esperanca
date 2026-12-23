import { getSupabase } from './supabase';

export interface FinEntry {
  id: string;
  inchurch_id: number | null;
  source: 'inchurch' | 'local';
  description: string;
  transaction_type: 'credit' | 'debit';
  amount: number;
  paid_amount: number | null;
  due_date: string | null;
  accrual_date: string | null;
  payment_date: string | null;
  is_paid: boolean;
  payment_method: string | null;
  account_id: number | null;
  account_name: string | null;
  category_id: number | null;
  category_name: string | null;
  cost_center_name: string | null;
  supplier_name: string | null;
  status: string | null;
  notes: string | null;
  created_by: string | null;
}

export interface FinAccount {
  id: number;
  name: string;
  account_type: string | null;
  is_active: boolean;
  initial_balance: number;
  current_balance: number | null;
}

export interface FinCategory {
  id: number;
  name: string;
  transaction_type: string | null;
}

export async function getFinEntries(): Promise<FinEntry[]> {
  const supabase = getSupabase();
  if (!supabase) return [];
  const { data, error } = await supabase
    .from('fin_entries')
    .select('*')
    .order('accrual_date', { ascending: false, nullsFirst: false })
    .limit(2000);
  if (error || !data) return [];
  return (data as FinEntry[]).map((e) => ({ ...e, amount: Number(e.amount) || 0, paid_amount: e.paid_amount == null ? null : Number(e.paid_amount) }));
}

export async function getFinAccounts(): Promise<FinAccount[]> {
  const supabase = getSupabase();
  if (!supabase) return [];
  const { data, error } = await supabase.from('fin_accounts').select('*').order('name');
  if (error || !data) return [];
  return data as FinAccount[];
}

export async function getFinCategories(): Promise<{ inchurch: FinCategory[]; local: { name: string; transaction_type: string }[] }> {
  const supabase = getSupabase();
  if (!supabase) return { inchurch: [], local: [] };
  const [a, b] = await Promise.all([
    supabase.from('fin_categories').select('id, name, transaction_type').order('name'),
    supabase.from('fin_local_categories').select('name, transaction_type').order('name'),
  ]);
  return { inchurch: (a.data as FinCategory[]) || [], local: b.data || [] };
}

export interface LocalEntryInput {
  description: string;
  transaction_type: 'credit' | 'debit';
  amount: number;
  accrual_date: string;
  due_date: string | null;
  payment_date: string | null;
  is_paid: boolean;
  payment_method: string | null;
  account_name: string | null;
  category_name: string | null;
  supplier_name: string | null;
  notes: string | null;
  created_by: string;
}

export async function createLocalEntry(input: LocalEntryInput): Promise<void> {
  const supabase = getSupabase();
  if (!supabase) throw new Error('Supabase não configurado');
  const { error } = await supabase.from('fin_entries').insert({ ...input, source: 'local', paid_amount: input.is_paid ? input.amount : null });
  if (error) throw new Error(error.message);
}

export async function setEntryPaid(id: string, paid: boolean, amount: number): Promise<void> {
  const supabase = getSupabase();
  if (!supabase) return;
  const { error } = await supabase.from('fin_entries').update({
    is_paid: paid,
    payment_date: paid ? new Date().toISOString().slice(0, 10) : null,
    paid_amount: paid ? amount : null,
    updated_at: new Date().toISOString(),
  }).eq('id', id).eq('source', 'local');
  if (error) throw new Error(error.message);
}

export async function deleteLocalEntry(id: string): Promise<void> {
  const supabase = getSupabase();
  if (!supabase) return;
  const { error } = await supabase.from('fin_entries').delete().eq('id', id).eq('source', 'local');
  if (error) throw new Error(error.message);
}

export const PAYMENT_METHODS = ['Dinheiro', 'Pix', 'Transferência', 'Boleto', 'Cartão de Crédito', 'Cartão de Débito', 'Depósito', 'Cheque', 'Maquininha', 'Débito Automático'];

export interface FinLocalAccount {
  id: string;
  name: string;
  initial_balance: number;
  is_active: boolean;
}

export async function getLocalAccounts(): Promise<FinLocalAccount[]> {
  const supabase = getSupabase();
  if (!supabase) return [];
  const { data, error } = await supabase.from('fin_local_accounts').select('*').order('name');
  if (error || !data) return [];
  return (data as FinLocalAccount[]).map((a) => ({ ...a, initial_balance: Number(a.initial_balance) || 0 }));
}

export async function createLocalAccount(name: string, initialBalance: number): Promise<void> {
  const supabase = getSupabase();
  if (!supabase) throw new Error('Supabase não configurado');
  const { error } = await supabase.from('fin_local_accounts').insert({ name, initial_balance: initialBalance });
  if (error) throw new Error(error.message.includes('duplicate') ? 'Já existe uma conta com esse nome.' : error.message);
}

export async function updateLocalAccount(id: string, patch: { name?: string; initial_balance?: number; is_active?: boolean }): Promise<void> {
  const supabase = getSupabase();
  if (!supabase) return;
  const { error } = await supabase.from('fin_local_accounts').update(patch).eq('id', id);
  if (error) throw new Error(error.message);
}

export async function deleteLocalAccount(id: string): Promise<void> {
  const supabase = getSupabase();
  if (!supabase) return;
  const { error } = await supabase.from('fin_local_accounts').delete().eq('id', id);
  if (error) throw new Error(error.message);
}
