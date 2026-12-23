import React, { useEffect, useMemo, useState } from 'react';
import { TrendingUp, TrendingDown, Wallet, AlertTriangle, Plus, Trash2, Check, Search, Download, Printer, Landmark } from 'lucide-react';
import { AuthUser } from '../types';
import {
  FinEntry, FinAccount, FinLocalAccount, getFinEntries, getFinAccounts, getFinCategories,
  createLocalEntry, setEntryPaid, deleteLocalEntry, PAYMENT_METHODS,
  getLocalAccounts, createLocalAccount, updateLocalAccount, deleteLocalAccount,
} from '../lib/financeService';

const brl = (v: number) => v.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
const entryDate = (e: FinEntry) => e.payment_date || e.accrual_date || e.due_date || '';
const monthKey = (d: string) => d.slice(0, 7);
const todayISO = () => new Date().toISOString().slice(0, 10);

type Tab = 'resumo' | 'lancamentos' | 'pagar' | 'receber' | 'contas' | 'relatorios';

export const FinanceManagement: React.FC<{ currentUser: AuthUser }> = ({ currentUser }) => {
  const [entries, setEntries] = useState<FinEntry[]>([]);
  const [accounts, setAccounts] = useState<FinAccount[]>([]);
  const [localAccounts, setLocalAccounts] = useState<FinLocalAccount[]>([]);
  const [newAccount, setNewAccount] = useState({ name: '', balance: '' });
  const [categories, setCategories] = useState<string[]>([]);
  const [loading, setLoading] = useState(true);
  const [tab, setTab] = useState<Tab>('resumo');
  const [month, setMonth] = useState(todayISO().slice(0, 7));
  const [search, setSearch] = useState('');
  const [notice, setNotice] = useState<string | null>(null);
  const [showForm, setShowForm] = useState(false);
  const [form, setForm] = useState({
    description: '', transaction_type: 'debit' as 'credit' | 'debit', amount: '',
    accrual_date: todayISO(), due_date: '', is_paid: true, payment_method: 'Pix',
    account_name: '', category_name: '', supplier_name: '', notes: '',
  });

  const load = async () => {
    const [e, a, c, la] = await Promise.all([getFinEntries(), getFinAccounts(), getFinCategories(), getLocalAccounts()]);
    setEntries(e);
    setAccounts(a);
    setLocalAccounts(la);
    const names = new Set<string>();
    c.inchurch.forEach((x) => names.add(x.name));
    c.local.forEach((x) => names.add(x.name));
    setCategories([...names].sort());
    setLoading(false);
  };
  useEffect(() => { load(); }, []);

  const monthEntries = useMemo(
    () => entries.filter((e) => monthKey(entryDate(e)) === month),
    [entries, month],
  );
  const sum = (list: FinEntry[], type: 'credit' | 'debit', paidOnly = true) =>
    list.filter((e) => e.transaction_type === type && (!paidOnly || e.is_paid))
      .reduce((acc, e) => acc + (e.paid_amount ?? e.amount), 0);

  const entradas = sum(monthEntries, 'credit');
  const saidas = sum(monthEntries, 'debit');
  const localBalance = (a: FinLocalAccount) => a.initial_balance + entries
    .filter((e) => e.is_paid && e.account_name === a.name)
    .reduce((acc, e) => acc + (e.transaction_type === 'credit' ? 1 : -1) * (e.paid_amount ?? e.amount), 0);
  const saldoContas = accounts.reduce((acc, a) => acc + Number(a.current_balance ?? a.initial_balance ?? 0), 0)
    + localAccounts.filter((a) => a.is_active).reduce((acc, a) => acc + localBalance(a), 0);
  const today = todayISO();
  const vencidos = entries.filter((e) => !e.is_paid && e.due_date && e.due_date < today);
  const aPagar = entries.filter((e) => !e.is_paid && e.transaction_type === 'debit')
    .sort((a, b) => (a.due_date || '').localeCompare(b.due_date || ''));
  const aReceber = entries.filter((e) => !e.is_paid && e.transaction_type === 'credit')
    .sort((a, b) => (a.due_date || '').localeCompare(b.due_date || ''));

  const last6 = useMemo(() => {
    const out: { key: string; label: string; credit: number; debit: number }[] = [];
    const base = new Date(`${month}-15T12:00:00`);
    for (let i = 5; i >= 0; i--) {
      const d = new Date(base.getFullYear(), base.getMonth() - i, 15);
      const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
      const list = entries.filter((e) => monthKey(entryDate(e)) === key);
      out.push({
        key,
        label: d.toLocaleDateString('pt-BR', { month: 'short' }).replace('.', ''),
        credit: sum(list, 'credit'),
        debit: sum(list, 'debit'),
      });
    }
    return out;
  }, [entries, month]);
  const maxBar = Math.max(1, ...last6.flatMap((m) => [m.credit, m.debit]));

  const byCategory = useMemo(() => {
    const map = new Map<string, { credit: number; debit: number }>();
    for (const e of monthEntries.filter((x) => x.is_paid)) {
      const name = e.category_name || 'Sem categoria';
      const cur = map.get(name) || { credit: 0, debit: 0 };
      cur[e.transaction_type] += e.paid_amount ?? e.amount;
      map.set(name, cur);
    }
    return [...map.entries()].sort((a, b) => (b[1].credit + b[1].debit) - (a[1].credit + a[1].debit));
  }, [monthEntries]);

  const filtered = monthEntries.filter((e) =>
    !search || `${e.description} ${e.category_name || ''} ${e.supplier_name || ''} ${e.account_name || ''}`
      .toLowerCase().includes(search.toLowerCase()));

  const handleCreate = async () => {
    const amount = Number(form.amount.replace(',', '.'));
    if (!form.description.trim() || !(amount > 0)) {
      setNotice('Informe descrição e um valor maior que zero.');
      return;
    }
    try {
      await createLocalEntry({
        description: form.description.trim(),
        transaction_type: form.transaction_type,
        amount,
        accrual_date: form.accrual_date,
        due_date: form.due_date || null,
        payment_date: form.is_paid ? form.accrual_date : null,
        is_paid: form.is_paid,
        payment_method: form.payment_method || null,
        account_name: form.account_name || null,
        category_name: form.category_name || null,
        supplier_name: form.supplier_name || null,
        notes: form.notes || null,
        created_by: currentUser.email,
      });
      setNotice('Lançamento salvo.');
      setShowForm(false);
      setForm({ ...form, description: '', amount: '', supplier_name: '', notes: '' });
      await load();
    } catch (err) {
      setNotice(err instanceof Error ? err.message : 'Erro ao salvar.');
    }
  };

  const exportCsv = () => {
    const rows = [['Data', 'Tipo', 'Descrição', 'Categoria', 'Conta', 'Forma', 'Status', 'Valor', 'Origem']];
    for (const e of filtered) {
      rows.push([
        entryDate(e), e.transaction_type === 'credit' ? 'Entrada' : 'Saída', e.description,
        e.category_name || '', e.account_name || '', e.payment_method || '',
        e.is_paid ? 'Baixado' : 'Aberto', String(e.paid_amount ?? e.amount).replace('.', ','), e.source,
      ]);
    }
    const csv = rows.map((r) => r.map((c) => `"${String(c).replaceAll('"', '""')}"`).join(';')).join('\n');
    const url = URL.createObjectURL(new Blob(['\ufeff' + csv], { type: 'text/csv;charset=utf-8' }));
    const a = document.createElement('a');
    a.href = url;
    a.download = `financeiro-${month}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const entryRow = (e: FinEntry) => (
    <div key={e.id} className="flex items-center gap-3 rounded-xl bg-zinc-900/70 border border-zinc-800 px-4 py-3">
      <span className={`shrink-0 w-9 h-9 rounded-full flex items-center justify-center ${e.transaction_type === 'credit' ? 'bg-emerald-500/10 text-emerald-400' : 'bg-red-500/10 text-red-400'}`}>
        {e.transaction_type === 'credit' ? <TrendingUp className="w-4 h-4" /> : <TrendingDown className="w-4 h-4" />}
      </span>
      <div className="flex-1 min-w-0">
        <p className="text-sm font-bold text-white truncate">{e.description || e.category_name || 'Lançamento'}</p>
        <p className="text-[11px] text-zinc-500 truncate">
          {entryDate(e) ? new Date(`${entryDate(e)}T12:00:00`).toLocaleDateString('pt-BR') : 'Sem data'}
          {e.category_name ? ` · ${e.category_name}` : ''}
          {e.account_name ? ` · ${e.account_name}` : ''}
          {e.payment_method ? ` · ${e.payment_method}` : ''}
          {e.source === 'inchurch' ? ' · inChurch' : ' · painel'}
          {!e.is_paid && e.due_date ? ` · vence ${new Date(`${e.due_date}T12:00:00`).toLocaleDateString('pt-BR')}` : ''}
        </p>
      </div>
      <span className={`text-sm font-black ${e.transaction_type === 'credit' ? 'text-emerald-400' : 'text-red-400'}`}>
        {e.transaction_type === 'credit' ? '+' : '−'} {brl(e.paid_amount ?? e.amount)}
      </span>
      {e.source === 'local' && (
        <span className="flex gap-1 shrink-0">
          <button
            title={e.is_paid ? 'Reabrir' : 'Dar baixa'}
            onClick={async () => { await setEntryPaid(e.id, !e.is_paid, e.amount); load(); }}
            className={`p-2 rounded-lg ${e.is_paid ? 'bg-emerald-500/15 text-emerald-400' : 'bg-zinc-800 text-zinc-400'}`}
          >
            <Check className="w-4 h-4" />
          </button>
          <button
            title="Excluir lançamento local"
            onClick={async () => { await deleteLocalEntry(e.id); load(); }}
            className="p-2 rounded-lg bg-zinc-800 text-zinc-400 hover:text-red-400"
          >
            <Trash2 className="w-4 h-4" />
          </button>
        </span>
      )}
    </div>
  );

  const inputCls = 'w-full rounded-xl bg-zinc-900 border border-zinc-800 px-3.5 py-2.5 text-sm text-white outline-none focus:border-amber-500/60';

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div className="space-y-1.5">
          <h2 className="text-2xl font-black text-white tracking-tight">Financeiro</h2>
          <p className="text-sm text-zinc-400">
            Importado da inChurch (sincroniza a cada 2h) + lançamentos feitos aqui no painel.
            Acesso restrito a administrador, pastor e tesoureiro.
          </p>
        </div>
        <div className="flex gap-2">
          <input type="month" value={month} onChange={(e) => setMonth(e.target.value)} className={inputCls} />
          <button onClick={() => setShowForm(!showForm)} className="inline-flex items-center gap-2 rounded-xl bg-amber-500 hover:bg-amber-400 text-zinc-950 text-sm font-black px-4 py-2.5">
            <Plus className="w-4 h-4" /> Lançamento
          </button>
        </div>
      </div>

      {notice && <p className="text-xs font-semibold text-emerald-400">{notice}</p>}
      {loading && <p className="text-sm text-zinc-400">Carregando financeiro…</p>}

      {showForm && (
        <div className="rounded-2xl bg-zinc-900/70 border border-zinc-800 p-4 sm:p-5 grid grid-cols-1 sm:grid-cols-3 gap-3">
          <select value={form.transaction_type} onChange={(e) => setForm({ ...form, transaction_type: e.target.value as 'credit' | 'debit' })} className={inputCls}>
            <option value="debit">Saída (despesa)</option>
            <option value="credit">Entrada (receita)</option>
          </select>
          <input placeholder="Descrição" value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} className={inputCls} />
          <input placeholder="Valor (ex.: 250,00)" inputMode="decimal" value={form.amount} onChange={(e) => setForm({ ...form, amount: e.target.value })} className={inputCls} />
          <label className="text-[11px] text-zinc-500 space-y-1">Data
            <input type="date" value={form.accrual_date} onChange={(e) => setForm({ ...form, accrual_date: e.target.value })} className={inputCls} />
          </label>
          <label className="text-[11px] text-zinc-500 space-y-1">Vencimento (se em aberto)
            <input type="date" value={form.due_date} onChange={(e) => setForm({ ...form, due_date: e.target.value })} className={inputCls} />
          </label>
          <select value={form.category_name} onChange={(e) => setForm({ ...form, category_name: e.target.value })} className={inputCls}>
            <option value="">Categoria…</option>
            {categories.map((c) => <option key={c} value={c}>{c}</option>)}
          </select>
          <select value={form.account_name} onChange={(e) => setForm({ ...form, account_name: e.target.value })} className={inputCls}>
            <option value="">Conta / caixa…</option>
            {accounts.map((a) => <option key={a.id} value={a.name}>{a.name}</option>)}
            {localAccounts.filter((a) => a.is_active).map((a) => <option key={a.id} value={a.name}>{a.name}</option>)}
          </select>
          <select value={form.payment_method} onChange={(e) => setForm({ ...form, payment_method: e.target.value })} className={inputCls}>
            {PAYMENT_METHODS.map((m) => <option key={m} value={m}>{m}</option>)}
          </select>
          <input placeholder="Fornecedor / pessoa (opcional)" value={form.supplier_name} onChange={(e) => setForm({ ...form, supplier_name: e.target.value })} className={inputCls} />
          <label className="inline-flex items-center gap-2 text-sm text-zinc-300">
            <input type="checkbox" checked={form.is_paid} onChange={(e) => setForm({ ...form, is_paid: e.target.checked })} className="accent-amber-500 w-4 h-4" />
            Já pago / recebido
          </label>
          <button onClick={handleCreate} className="rounded-xl bg-amber-500 hover:bg-amber-400 text-zinc-950 text-sm font-black px-4 py-2.5">
            Salvar lançamento
          </button>
        </div>
      )}

      <div className="flex gap-2 overflow-x-auto pb-1">
        {([['resumo', 'Resumo'], ['lancamentos', 'Lançamentos'], ['pagar', `A pagar (${aPagar.length})`], ['receber', `A receber (${aReceber.length})`], ['contas', 'Contas'], ['relatorios', 'Relatórios']] as [Tab, string][]).map(([key, label]) => (
          <button key={key} onClick={() => setTab(key)}
            className={`shrink-0 px-4 py-2 rounded-full text-xs font-bold ${tab === key ? 'bg-amber-500 text-zinc-950' : 'bg-zinc-800 text-zinc-300'}`}>
            {label}
          </button>
        ))}
      </div>

      {tab === 'resumo' && (
        <div className="space-y-4">
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
            {[
              { label: 'Entradas do mês', value: entradas, icon: TrendingUp, cls: 'text-emerald-400' },
              { label: 'Saídas do mês', value: saidas, icon: TrendingDown, cls: 'text-red-400' },
              { label: 'Resultado do mês', value: entradas - saidas, icon: Wallet, cls: entradas - saidas >= 0 ? 'text-emerald-400' : 'text-red-400' },
              { label: 'Saldo nas contas', value: saldoContas, icon: Landmark, cls: 'text-sky-400' },
            ].map((c) => (
              <div key={c.label} className="rounded-2xl bg-zinc-900/70 border border-zinc-800 p-4">
                <c.icon className={`w-5 h-5 ${c.cls}`} />
                <p className={`text-lg sm:text-xl font-black mt-2 ${c.cls}`}>{brl(c.value)}</p>
                <p className="text-[11px] text-zinc-500 font-semibold">{c.label}</p>
              </div>
            ))}
          </div>

          {vencidos.length > 0 && (
            <div className="rounded-2xl border border-red-500/40 bg-red-500/10 p-4 flex gap-3">
              <AlertTriangle className="w-5 h-5 text-red-400 shrink-0" />
              <p className="text-sm text-red-200">
                <strong>{vencidos.length} lançamento(s) vencido(s)</strong> somando {brl(vencidos.reduce((a, e) => a + e.amount, 0))}. Veja em A pagar / A receber.
              </p>
            </div>
          )}

          <div className="rounded-2xl bg-zinc-900/70 border border-zinc-800 p-4 sm:p-5">
            <h3 className="text-sm font-black text-white mb-4">Últimos 6 meses (baixados)</h3>
            <div className="flex items-end gap-2 sm:gap-4 h-36">
              {last6.map((m) => (
                <div key={m.key} className="flex-1 flex flex-col items-center gap-1">
                  <div className="flex items-end gap-1 h-28">
                    <div title={`Entradas ${brl(m.credit)}`} className="w-3 sm:w-5 rounded-t bg-emerald-500/80" style={{ height: `${Math.max(2, (m.credit / maxBar) * 100)}%` }} />
                    <div title={`Saídas ${brl(m.debit)}`} className="w-3 sm:w-5 rounded-t bg-red-500/80" style={{ height: `${Math.max(2, (m.debit / maxBar) * 100)}%` }} />
                  </div>
                  <span className="text-[10px] text-zinc-500 font-bold uppercase">{m.label}</span>
                </div>
              ))}
            </div>
            <p className="text-[11px] text-zinc-500 mt-2"><span className="text-emerald-400 font-bold">■</span> Entradas · <span className="text-red-400 font-bold">■</span> Saídas</p>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            <div className="rounded-2xl bg-zinc-900/70 border border-zinc-800 p-4 sm:p-5 space-y-2">
              <h3 className="text-sm font-black text-white">Contas</h3>
              {accounts.length === 0 && <p className="text-xs text-zinc-500">Nenhuma conta sincronizada ainda.</p>}
              {accounts.map((a) => (
                <div key={a.id} className="flex justify-between text-sm">
                  <span className="text-zinc-300">{a.name}</span>
                  <strong className="text-white">{brl(Number(a.current_balance ?? a.initial_balance ?? 0))}</strong>
                </div>
              ))}
              {localAccounts.filter((a) => a.is_active).map((a) => (
                <div key={a.id} className="flex justify-between text-sm">
                  <span className="text-zinc-300">{a.name}</span>
                  <strong className="text-white">{brl(localBalance(a))}</strong>
                </div>
              ))}
            </div>
            <div className="rounded-2xl bg-zinc-900/70 border border-zinc-800 p-4 sm:p-5 space-y-2">
              <h3 className="text-sm font-black text-white">Por categoria no mês</h3>
              {byCategory.length === 0 && <p className="text-xs text-zinc-500">Sem lançamentos baixados neste mês.</p>}
              {byCategory.slice(0, 10).map(([name, v]) => (
                <div key={name} className="flex justify-between text-sm">
                  <span className="text-zinc-300 truncate pr-2">{name}</span>
                  <span className="shrink-0">
                    {v.credit > 0 && <strong className="text-emerald-400">+{brl(v.credit)}</strong>}
                    {v.credit > 0 && v.debit > 0 && ' · '}
                    {v.debit > 0 && <strong className="text-red-400">−{brl(v.debit)}</strong>}
                  </span>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {tab === 'lancamentos' && (
        <div className="space-y-3">
          <div className="flex gap-2">
            <label className="relative flex-1">
              <Search className="w-4 h-4 text-zinc-500 absolute left-3 top-1/2 -translate-y-1/2" />
              <input placeholder="Buscar descrição, categoria, conta…" value={search} onChange={(e) => setSearch(e.target.value)} className={`${inputCls} pl-9`} />
            </label>
            <button onClick={exportCsv} className="inline-flex items-center gap-2 rounded-xl bg-zinc-800 text-white text-xs font-bold px-4">
              <Download className="w-4 h-4" /> CSV
            </button>
          </div>
          {filtered.length === 0 && <p className="text-sm text-zinc-500">Nenhum lançamento neste mês.</p>}
          {filtered.map(entryRow)}
        </div>
      )}

      {tab === 'pagar' && (
        <div className="space-y-3">
          {aPagar.length === 0 && <p className="text-sm text-zinc-500">Nada a pagar em aberto. 🎉</p>}
          {aPagar.map(entryRow)}
        </div>
      )}

      {tab === 'receber' && (
        <div className="space-y-3">
          {aReceber.length === 0 && <p className="text-sm text-zinc-500">Nada a receber em aberto.</p>}
          {aReceber.map(entryRow)}
        </div>
      )}

      {tab === 'contas' && (
        <div className="space-y-4">
          <div className="rounded-2xl bg-zinc-900/70 border border-zinc-800 p-4 sm:p-5 space-y-3">
            <h3 className="text-sm font-black text-white">Nova conta / caixa</h3>
            <div className="flex flex-col sm:flex-row gap-2">
              <input placeholder="Nome da conta (ex.: Caixa em espécie, Banco Inter, Pix da igreja…)"
                value={newAccount.name} onChange={(e) => setNewAccount({ ...newAccount, name: e.target.value })} className={inputCls} />
              <input placeholder="Saldo inicial (ex.: 500,00)" inputMode="decimal"
                value={newAccount.balance} onChange={(e) => setNewAccount({ ...newAccount, balance: e.target.value })} className={inputCls} />
              <button
                onClick={async () => {
                  if (!newAccount.name.trim()) { setNotice('Informe o nome da conta.'); return; }
                  try {
                    await createLocalAccount(newAccount.name.trim(), Number(newAccount.balance.replace(',', '.')) || 0);
                    setNewAccount({ name: '', balance: '' });
                    setNotice('Conta criada.');
                    load();
                  } catch (err) { setNotice(err instanceof Error ? err.message : 'Erro ao criar conta.'); }
                }}
                className="shrink-0 inline-flex items-center justify-center gap-2 rounded-xl bg-amber-500 hover:bg-amber-400 text-zinc-950 text-sm font-black px-4 py-2.5">
                <Plus className="w-4 h-4" /> Criar conta
              </button>
            </div>
            <p className="text-[11px] text-zinc-500">O saldo da conta do painel é o saldo inicial mais os lançamentos baixados nela. Contas da inChurch entram por sincronização e não são editáveis aqui.</p>
          </div>

          <div className="space-y-3">
            {localAccounts.map((a) => (
              <div key={a.id} className="flex items-center gap-3 rounded-xl bg-zinc-900/70 border border-zinc-800 px-4 py-3">
                <Landmark className="w-5 h-5 text-emerald-400 shrink-0" />
                <div className="flex-1 min-w-0">
                  <p className="text-sm font-bold text-white truncate">{a.name} <span className="text-[10px] text-zinc-500 font-semibold">painel{a.is_active ? '' : ' · inativa'}</span></p>
                  <p className="text-[11px] text-zinc-500">Saldo inicial {brl(a.initial_balance)}</p>
                </div>
                <strong className="text-white">{brl(localBalance(a))}</strong>
                <button title={a.is_active ? 'Desativar' : 'Reativar'}
                  onClick={async () => { await updateLocalAccount(a.id, { is_active: !a.is_active }); load(); }}
                  className="p-2 rounded-lg bg-zinc-800 text-zinc-400 text-[11px] font-bold">
                  {a.is_active ? 'Desativar' : 'Reativar'}
                </button>
                <button title="Excluir conta"
                  onClick={async () => { if (window.confirm(`Excluir a conta ${a.name}? Os lançamentos dela continuam no histórico.`)) { await deleteLocalAccount(a.id); load(); } }}
                  className="p-2 rounded-lg bg-zinc-800 text-zinc-400 hover:text-red-400">
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            ))}
            {accounts.map((a) => (
              <div key={a.id} className="flex items-center gap-3 rounded-xl bg-zinc-900/70 border border-zinc-800 px-4 py-3">
                <Landmark className="w-5 h-5 text-sky-400 shrink-0" />
                <div className="flex-1 min-w-0">
                  <p className="text-sm font-bold text-white truncate">{a.name} <span className="text-[10px] text-zinc-500 font-semibold">inChurch</span></p>
                  <p className="text-[11px] text-zinc-500">Sincronizada automaticamente</p>
                </div>
                <strong className="text-white">{brl(Number(a.current_balance ?? a.initial_balance ?? 0))}</strong>
              </div>
            ))}
            {localAccounts.length === 0 && accounts.length === 0 && (
              <p className="text-sm text-zinc-500">Nenhuma conta ainda — crie a primeira acima.</p>
            )}
          </div>
        </div>
      )}

      {tab === 'relatorios' && (
        <div className="rounded-2xl bg-zinc-900/70 border border-zinc-800 p-4 sm:p-5 space-y-3">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-black text-white">
              DRE simplificado — {new Date(`${month}-15T12:00:00`).toLocaleDateString('pt-BR', { month: 'long', year: 'numeric' })}
            </h3>
            <button onClick={() => window.print()} className="inline-flex items-center gap-2 rounded-xl bg-zinc-800 text-white text-xs font-bold px-4 py-2">
              <Printer className="w-4 h-4" /> Imprimir
            </button>
          </div>
          <div className="space-y-1.5 text-sm">
            <p className="font-bold text-emerald-400">Receitas</p>
            {byCategory.filter(([, v]) => v.credit > 0).map(([name, v]) => (
              <div key={name} className="flex justify-between pl-3"><span className="text-zinc-300">{name}</span><span className="text-white">{brl(v.credit)}</span></div>
            ))}
            <div className="flex justify-between border-t border-zinc-800 pt-1.5"><strong className="text-white">Total de receitas</strong><strong className="text-emerald-400">{brl(entradas)}</strong></div>
            <p className="font-bold text-red-400 pt-2">Despesas</p>
            {byCategory.filter(([, v]) => v.debit > 0).map(([name, v]) => (
              <div key={name} className="flex justify-between pl-3"><span className="text-zinc-300">{name}</span><span className="text-white">{brl(v.debit)}</span></div>
            ))}
            <div className="flex justify-between border-t border-zinc-800 pt-1.5"><strong className="text-white">Total de despesas</strong><strong className="text-red-400">{brl(saidas)}</strong></div>
            <div className="flex justify-between border-t border-zinc-700 pt-2 text-base">
              <strong className="text-white">Resultado do mês</strong>
              <strong className={entradas - saidas >= 0 ? 'text-emerald-400' : 'text-red-400'}>{brl(entradas - saidas)}</strong>
            </div>
            <p className="text-[11px] text-zinc-500 pt-2">
              Regime de caixa (lançamentos baixados). Em aberto no mês: a receber {brl(sum(monthEntries.filter((e) => !e.is_paid), 'credit', false))} · a pagar {brl(sum(monthEntries.filter((e) => !e.is_paid), 'debit', false))}.
            </p>
          </div>
        </div>
      )}
    </div>
  );
};
