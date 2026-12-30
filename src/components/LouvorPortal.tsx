import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Receipt, PartyPopper, CalendarDays, Share2, Copy, CheckCircle2, Plus, Pencil, Trash2, X, Search } from 'lucide-react';
import { searchMembers, MemberOption } from '../lib/schedulesService';
import { MemberAvatar } from './MemberAvatar';
import { louvorService, LouvorMember, LouvorMonthly, LouvorEntry, LouvorConfra, LouvorEvent, LouvorConfig } from '../lib/louvorService';
import { AuthUser } from '../types';

const MONTHS = ['Janeiro','Fevereiro','Março','Abril','Maio','Junho','Julho','Agosto','Setembro','Outubro','Novembro','Dezembro'];
const brl = (v: number) => v.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
const inputCls = 'w-full px-3 py-2.5 rounded-xl bg-zinc-950 border border-zinc-700 text-sm text-zinc-100 outline-none focus:border-pink-500';
const CATEGORIES = ['Reunião Geral','Reunião','Ensaio','Comunhão','Culto','Confraternização','Evento'];

interface PixState { qr: string; code: string; paymentId: number; check: Record<string, unknown>; name: string }

export const LouvorPortal: React.FC<{ currentUser: AuthUser }> = ({ currentUser }) => {
  const isAdmin = currentUser.role === 'admin' || currentUser.role === 'pastor' || Boolean(currentUser.isLouvorAdmin);
  const now = new Date();
  const [tab, setTab] = useState<'recibo' | 'confra' | 'agenda'>('recibo');
  const [year, setYear] = useState(2026);
  const [month, setMonth] = useState(now.getFullYear() === 2026 ? now.getMonth() + 1 : 12);
  const [members, setMembers] = useState<LouvorMember[]>([]);
  const [monthly, setMonthly] = useState<LouvorMonthly[]>([]);
  const [entries, setEntries] = useState<LouvorEntry[]>([]);
  const [confra, setConfra] = useState<LouvorConfra[]>([]);
  const [events, setEvents] = useState<LouvorEvent[]>([]);
  const [apiEvents, setApiEvents] = useState<any[]>([]);
  const [config, setConfig] = useState<LouvorConfig>({ monthlyFee: 10, confraFee: 15, openingBalance: 0 });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [search, setSearch] = useState('');
  const [pix, setPix] = useState<PixState | null>(null);
  const [pixBusy, setPixBusy] = useState(false);
  const [copied, setCopied] = useState(false);
  const [detail, setDetail] = useState<'receitas' | 'despesas' | null>(null);
  const [selectedDay, setSelectedDay] = useState<number | null>(null);
  const [attendance, setAttendance] = useState<Record<string, string>>({});
  const [eventForm, setEventForm] = useState<Partial<LouvorEvent> | null>(null);
  const [guestForm, setGuestForm] = useState(false);
  const [adiantMember, setAdiantMember] = useState<LouvorMember | null>(null);
  const [confraSel, setConfraSel] = useState<Record<string, string[]>>({});
  const pollRef = useRef<number | null>(null);

  const load = async () => {
    setLoading(true); setError(null);
    try {
      const d = await louvorService.loadAll(year);
      setMembers(d.members); setMonthly(d.monthly); setEntries(d.entries);
      setConfra(d.confra); setEvents(d.events); setConfig(d.config);
    } catch (e) { setError(e instanceof Error ? e.message : 'Erro ao carregar.'); }
    finally { setLoading(false); }
  };
  useEffect(() => { load(); }, [year]);

  useEffect(() => {
    if (tab !== 'agenda') return;
    louvorService.pix({ action: 'escalas', mes: month, ano: year })
      .then((d) => setApiEvents(d.eventos || [])).catch(() => setApiEvents([]));
  }, [tab, month, year]);

  const statusOf = (memberId: string, m = month) =>
    monthly.find((x) => x.member_id === memberId && x.month === m)?.status || 'pendente';
  const monthMembers = useMemo(() => members.filter((m) => monthly.some((x) => x.member_id === m.id && x.month === month)), [members, monthly, month]);
  const paid = monthMembers.filter((m) => statusOf(m.id) === 'pago');
  const adiant = monthMembers.filter((m) => statusOf(m.id) === 'adiantamento');
  const receitas = paid.length * config.monthlyFee + entries.filter((e) => e.month === month && (e.kind === 'oferta' || e.kind === 'adiantamento')).reduce((s, e) => s + Number(e.amount), 0);
  const despesas = entries.filter((e) => e.month === month && e.kind === 'despesa').reduce((s, e) => s + Number(e.amount), 0);
  const saldo = useMemo(() => {
    let total = Number(config.openingBalance) || 0;
    for (let m = 1; m <= 12; m++) {
      const p = monthly.filter((x) => x.month === m && x.status === 'pago').length * config.monthlyFee;
      const o = entries.filter((e) => e.month === m && (e.kind === 'oferta' || e.kind === 'adiantamento')).reduce((s, e) => s + Number(e.amount), 0);
      const d = entries.filter((e) => e.month === m && e.kind === 'despesa').reduce((s, e) => s + Number(e.amount), 0);
      total += p + o - d;
    }
    return total;
  }, [monthly, entries, config]);
  const freq = monthMembers.length ? Math.round(((paid.length + adiant.length) / monthMembers.length) * 100) : 0;

  const openPix = async (amount: number, name: string, description: string, check: Record<string, unknown>) => {
    setPixBusy(true); setError(null);
    try {
      const d = await louvorService.pix({ action: 'create', amount, name, description });
      setPix({ qr: d.qr_code_base64, code: d.qr_code, paymentId: d.payment_id, check, name });
      localStorage.setItem('louvor_pending_pix', JSON.stringify({ payment_id: d.payment_id, ...check, name }));
      startPoll(d.payment_id, check, name);
    } catch (e) { setError(e instanceof Error ? e.message : 'Erro ao gerar Pix.'); }
    finally { setPixBusy(false); }
  };
  const startPoll = (paymentId: number, check: Record<string, unknown>, name: string) => {
    if (pollRef.current) window.clearInterval(pollRef.current);
    pollRef.current = window.setInterval(async () => {
      try {
        const d = await louvorService.pix({ action: 'check', payment_id: paymentId, ...check });
        if (d.status === 'approved') {
          if (pollRef.current) window.clearInterval(pollRef.current);
          localStorage.removeItem('louvor_pending_pix');
          setPix(null); alert(`✅ Pagamento de ${name} confirmado!`); load();
        }
      } catch { /* tenta de novo */ }
    }, 5000);
  };
  useEffect(() => {
    const pending = localStorage.getItem('louvor_pending_pix');
    if (pending) {
      const p = JSON.parse(pending);
      louvorService.pix({ action: 'check', payment_id: p.payment_id, ...p })
        .then((d) => { if (d.status === 'approved') { localStorage.removeItem('louvor_pending_pix'); alert(`✅ Pagamento de ${p.name} confirmado!`); load(); } })
        .catch(() => {});
    }
    return () => { if (pollRef.current) window.clearInterval(pollRef.current); };
  }, []);

  const shareReport = () => {
    let txt = '';
    if (tab === 'recibo') {
      const quit = monthMembers.filter((m) => statusOf(m.id) !== 'pendente');
      const pend = monthMembers.filter((m) => statusOf(m.id) === 'pendente');
      txt = `📊 *RELATÓRIO FINANCEIRO - LOUVOR*\n📅 *Mês:* ${MONTHS[month - 1]}/${year}\n\n✅ *QUITADOS (${quit.length}):*\n${quit.map((m) => `- ${m.name}${statusOf(m.id) === 'adiantamento' ? ' (Adiantamento)' : ''}`).join('\n') || '- Nenhum'}\n\n❌ *PENDENTES (${pend.length}):*\n${pend.map((m) => `- ${m.name}`).join('\n') || '- Nenhum'}\n\n*RESUMO:*\n💰 Rec: ${brl(receitas)}\n📉 Desp: ${brl(despesas)}\n🏦 Saldo: ${brl(saldo)}`;
    } else if (tab === 'confra') {
      const total = confra.reduce((s, c) => s + [c.set_status, c.out_status, c.nov_status].filter((x) => x === 'pago').length * config.confraFee, 0);
      const quit = confra.filter((c) => [c.set_status, c.out_status, c.nov_status].every((x) => x === 'pago'));
      const pend = confra.filter((c) => [c.set_status, c.out_status, c.nov_status].every((x) => x !== 'pago'));
      const parc = confra.filter((c) => !quit.includes(c) && !pend.includes(c));
      txt = `🎉 *RELATÓRIO CONFRATERNIZAÇÃO*\n\n💰 *Total Apurado:* ${brl(total)}\n\n✅ *QUITADOS (${quit.length}):*\n${quit.map((c) => `- ${c.name}`).join('\n') || '- Nenhum'}\n\n⚠️ *PARCIAIS (${parc.length}):*\n${parc.map((c) => `- ${c.name}`).join('\n') || '- Nenhum'}\n\n❌ *PENDENTES (${pend.length}):*\n${pend.map((c) => `- ${c.name}`).join('\n') || '- Nenhum'}`;
    } else {
      const evs = dayEvents;
      if (!evs.length) { alert('Selecione uma data com programação para exportar.'); return; }
      const names = Object.entries(attendance);
      const pres = names.filter(([, s]) => s === 'presente');
      const falt = names.filter(([, s]) => s === 'falta');
      txt = `📅 *RELATÓRIO DE PRESENÇA - LOUVOR*\n📅 *Data:* ${String(selectedDay).padStart(2, '0')}/${String(month).padStart(2, '0')}/${year}\n\n✅ *PRESENTES (${pres.length}):*\n${pres.map(([n]) => `- ${n}`).join('\n') || '- Nenhum'}\n\n❌ *FALTAS (${falt.length}):*\n${falt.map(([n]) => `- ${n}`).join('\n') || '- Nenhum'}`;
    }
    window.open(`https://api.whatsapp.com/send?text=${encodeURIComponent(txt)}`, '_blank');
  };

  const monthEvents = events.filter((e) => Number(e.event_date.slice(5, 7)) === month);
  const apiMonth = apiEvents.map((e: any) => {
    const d = String(e.data || e.date || '');
    const parts = d.split('-');
    return parts.length === 3 ? { day: Number(parts[2].slice(0, 2)), title: `🎸 ${e.titulo || e.title || 'Escala Louvor'}` } : null;
  }).filter(Boolean) as { day: number; title: string }[];
  const dayEvents = selectedDay ? monthEvents.filter((e) => Number(e.event_date.slice(8, 10)) === selectedDay) : [];
  const dayApi = selectedDay ? apiMonth.filter((e) => e.day === selectedDay) : [];

  const selectDay = async (day: number) => {
    setSelectedDay(day);
    const evs = monthEvents.filter((e) => Number(e.event_date.slice(8, 10)) === day);
    const target = evs.find((e) => ['Reunião Geral','Confraternização','Comunhão','Ensaio','Reunião'].includes(e.category));
    if (!target) { setAttendance({}); return; }
    const roster = (target.category === 'Ensaio' || target.category === 'Reunião') && target.escalados.length
      ? target.escalados
      : monthMembers.map((m) => m.name);
    const saved = await louvorService.attendance(target.id).catch(() => []);
    const map: Record<string, string> = {};
    roster.forEach((n) => { map[n] = saved.find((s: any) => s.member_name === n)?.status || 'pendente'; });
    setAttendance(map);
  };

  const badge = (s: string) => s === 'pago' || s === 'presente'
    ? 'bg-emerald-500/15 text-emerald-300 border-emerald-500/40'
    : s === 'adiantamento'
      ? 'bg-sky-500/15 text-sky-300 border-sky-500/40'
      : 'bg-rose-500/15 text-rose-300 border-rose-500/40';
  const label = (s: string) => ({ pago: 'Pago', pendente: 'Pendente', adiantamento: 'Adiantamento', presente: 'Presente', falta: 'Falta' } as any)[s] || s;

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-2">
        {([['recibo', '💰 Recibo'], ...(config.showConfra !== false ? [['confra', '🎉 Confra']] : []), ['agenda', '📅 Agenda']] as [string, string][]).map(([key, text]) => (
          <button key={key} onClick={() => setTab(key as typeof tab)}
            className={`px-4 py-2.5 rounded-xl text-sm font-black cursor-pointer ${tab === key ? 'bg-pink-600 text-white' : 'bg-zinc-900 border border-zinc-700 text-zinc-300'}`}>{text}</button>
        ))}
        <div className="flex-1" />
        {tab !== 'confra' && (
          <select value={month} onChange={(e) => { setMonth(Number(e.target.value)); setSelectedDay(null); }} className="px-3 py-2.5 rounded-xl bg-zinc-950 border border-zinc-700 text-sm font-bold text-zinc-100">
            {MONTHS.map((m, i) => <option key={m} value={i + 1}>{m}</option>)}
          </select>
        )}
        <select value={year} onChange={(e) => setYear(Number(e.target.value))} className="px-3 py-2.5 rounded-xl bg-zinc-950 border border-zinc-700 text-sm font-bold text-zinc-100">
          {[2026, 2027].map((y) => <option key={y} value={y}>{y}</option>)}
        </select>
        {isAdmin && (
          <label className="flex items-center gap-1.5 text-[11px] font-bold text-zinc-400 cursor-pointer" title="Administrador: ativar/desativar o submódulo Confra">
            <input type="checkbox" checked={config.showConfra !== false}
              onChange={async (e) => { const c = { ...config, showConfra: e.target.checked }; setConfig(c); if (!e.target.checked && tab === 'confra') setTab('recibo'); await louvorService.saveConfig(c); }} />
            Confra ativa
          </label>
        )}
        <button onClick={shareReport} className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-emerald-600 text-white text-sm font-black cursor-pointer">
          <Share2 className="w-4 h-4" /> Exportar WPP
        </button>
      </div>

      {error && <div className="text-sm text-rose-300 bg-rose-950/40 border border-rose-500/40 rounded-2xl p-3.5">{error}</div>}
      {loading ? <p className="text-sm text-zinc-400 py-8 text-center">Carregando dados do Louvor...</p> : (
        <>
          {tab === 'recibo' && (
            <div className="space-y-4">
              <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
                <button onClick={() => setDetail('receitas')} className="bg-zinc-900 border border-zinc-800 rounded-2xl p-4 text-center cursor-pointer">
                  <p className="text-xs text-zinc-400">Receitas</p><p className="text-xl font-black text-pink-300">{brl(receitas)}</p>
                  <p className="text-[10px] text-pink-400">🔍 Ver detalhes</p>
                </button>
                <button onClick={() => setDetail('despesas')} className="bg-zinc-900 border border-zinc-800 rounded-2xl p-4 text-center cursor-pointer">
                  <p className="text-xs text-zinc-400">Despesas</p><p className="text-xl font-black text-rose-300">{brl(despesas)}</p>
                  <p className="text-[10px] text-rose-400">🔍 Ver detalhes</p>
                </button>
                <div className="bg-zinc-900 border border-zinc-800 rounded-2xl p-4 text-center">
                  <p className="text-xs text-zinc-400">Saldo Conta</p><p className="text-xl font-black text-emerald-300">{brl(saldo)}</p>
                </div>
                <div className="bg-zinc-900 border border-zinc-800 rounded-2xl p-4 text-center">
                  <p className="text-xs text-zinc-400">Frequência Pag.</p><p className="text-xl font-black text-sky-300">{freq}%</p>
                </div>
              </div>

              {detail && (
                <div className="bg-zinc-900 border border-zinc-700 rounded-2xl p-4 space-y-2">
                  <div className="flex items-center justify-between">
                    <h4 className="font-black text-white">{detail === 'receitas' ? 'Detalhamento de Receitas' : 'Detalhamento de Despesas'} — {MONTHS[month - 1]}</h4>
                    <button onClick={() => setDetail(null)} className="text-zinc-400 cursor-pointer"><X className="w-4 h-4" /></button>
                  </div>
                  {detail === 'receitas' ? (
                    <>
                      {paid.map((m) => <div key={m.id} className="flex justify-between text-sm text-zinc-300 border-b border-zinc-800 pb-1"><span>{m.name}</span><span className="text-emerald-300">{brl(config.monthlyFee)}</span></div>)}
                      {entries.filter((e) => e.month === month && (e.kind === 'oferta' || e.kind === 'adiantamento')).map((e) => (
                        <div key={e.id} className="flex justify-between text-sm text-pink-300 font-bold">
                          <span>{e.description}</span>
                          <span className="flex items-center gap-2">{brl(Number(e.amount))}
                            {isAdmin && <button className="text-rose-400 cursor-pointer" onClick={async () => { if (confirm('Excluir este lançamento de receita?')) { await louvorService.deleteEntry(e.id); load(); } }}><Trash2 className="w-3.5 h-3.5" /></button>}
                          </span>
                        </div>
                      ))}
                      {isAdmin && <EntryForm month={month} year={year} onSaved={load} />}
                      {!paid.length && <p className="text-sm text-zinc-400">Nenhuma receita no mês.</p>}
                    </>
                  ) : (
                    <>
                      {entries.filter((e) => e.month === month && e.kind === 'despesa').map((e) => (
                        <div key={e.id} className="flex justify-between text-sm text-zinc-300 border-b border-zinc-800 pb-1">
                          <span>{e.description}</span>
                          <span className="flex items-center gap-2">{brl(Number(e.amount))}
                            {isAdmin && <button className="text-rose-400 cursor-pointer" onClick={async () => { await louvorService.deleteEntry(e.id); load(); }}><Trash2 className="w-3.5 h-3.5" /></button>}
                          </span>
                        </div>
                      ))}
                      {!entries.some((e) => e.month === month && e.kind === 'despesa') && <p className="text-sm text-zinc-400">Nenhuma despesa no mês.</p>}
                      {isAdmin && <EntryForm month={month} year={year} onSaved={load} />}
                    </>
                  )}
                </div>
              )}

              <div className="relative">
                <Search className="w-4 h-4 absolute left-3 top-3 text-zinc-500" />
                <input className={inputCls + ' pl-9'} placeholder="Filtrar membro..." value={search} onChange={(e) => setSearch(e.target.value)} />
              </div>
              <div className="bg-zinc-900 border border-zinc-800 rounded-2xl overflow-hidden divide-y divide-zinc-800">
                {monthMembers.filter((m) => m.name.toLowerCase().includes(search.toLowerCase())).map((m) => {
                  const st = statusOf(m.id);
                  return (
                    <div key={m.id} className="flex items-center gap-3 p-3.5">
                      <MemberAvatar name={m.name} photo={m.photo} size={44} />
                      <div className="flex-1 min-w-0">
                        <p className="font-bold text-zinc-100 truncate">{m.name}</p>
                        <p className="text-[11px] text-zinc-500">{m.function}</p>
                        <span className={`inline-block mt-1 text-[11px] font-bold px-2 py-0.5 rounded-full border ${badge(st)}`}>{label(st)}</span>
                      </div>
                      {st !== 'pendente' ? <span className="text-emerald-400 text-xl">✔️</span> : (
                        <div className="space-y-1.5 w-32">
                          <button disabled={pixBusy} onClick={() => openPix(config.monthlyFee, m.name, `Contribuicao Louvor - ${m.name}`, { kind: 'mensal', member_id: m.id, year, month })}
                            className="w-full px-3 py-2 rounded-lg border border-emerald-500 text-emerald-300 text-xs font-black cursor-pointer disabled:opacity-50">📎 PIX {brl(config.monthlyFee)}</button>
                          {isAdmin && (
                            <div className="flex gap-1">
                              <button onClick={async () => { if (confirm(`Dar baixa manual para ${m.name}?`)) { await louvorService.setMonthly(m.id, year, month, 'pago'); load(); } }}
                                className="flex-1 px-2 py-1.5 rounded-lg border border-zinc-600 text-zinc-300 text-[11px] font-bold cursor-pointer">Baixa</button>
                              <button onClick={() => setAdiantMember(m)}
                                className="flex-1 px-2 py-1.5 rounded-lg border border-sky-600 text-sky-300 text-[11px] font-bold cursor-pointer">Adiant.</button>
                            </div>
                          )}
                        </div>
                      )}
                      {isAdmin && st !== 'pendente' && (
                        <button onClick={async () => { await louvorService.setMonthly(m.id, year, month, 'pendente'); load(); }}
                          className="text-[11px] text-zinc-500 underline cursor-pointer">desfazer</button>
                      )}
                      {isAdmin && m.active && (
                        <button title="Remover do ministério" onClick={async () => {
                          if (!confirm(`Remover ${m.name} do ministério? Continua aparecendo em ${MONTHS[month - 1]}/${year}, mas não passa para os meses seguintes.`)) return;
                          await louvorService.removeMember(m.id, year, month); load();
                        }} className="text-rose-400 cursor-pointer"><Trash2 className="w-4 h-4" /></button>
                      )}
                    </div>
                  );
                })}
                {!monthMembers.length && <p className="p-4 text-sm text-zinc-400">Nenhum membro neste mês ainda.</p>}
              </div>
              {isAdmin && <AdminLouvor members={members} month={month} year={year} config={config} onSaved={load} />}
              {isAdmin && <MemberForm month={month} year={year} onSaved={load} />}
            </div>
          )}

          {tab === 'confra' && (
            <div className="space-y-4">
              <div className="bg-zinc-900 border border-amber-500/40 rounded-2xl p-4 text-center">
                <h3 className="font-black text-amber-300">Fundo Confraternização {year}</h3>
                <p className="text-sm text-zinc-400">{brl(config.confraFee * 3)} (3 parcelas de {brl(config.confraFee)})</p>
                {isAdmin && <p className="text-emerald-300 font-black mt-1">Total Apurado: {brl(confra.reduce((s, c) => s + [c.set_status, c.out_status, c.nov_status].filter((x) => x === 'pago').length * config.confraFee, 0))}</p>}
              </div>
              <div className="flex items-center gap-2">
                <div className="relative flex-1">
                  <Search className="w-4 h-4 absolute left-3 top-3 text-zinc-500" />
                  <input className={inputCls + ' pl-9'} placeholder="Filtrar participante..." value={search} onChange={(e) => setSearch(e.target.value)} />
                </div>
                {isAdmin && <button onClick={() => setGuestForm(!guestForm)} className="px-3 py-2.5 rounded-xl bg-amber-500 text-black text-xs font-black cursor-pointer">+ Convidado</button>}
              </div>
              {guestForm && <GuestForm confra={confra} year={year} onSaved={() => { setGuestForm(false); load(); }} />}
              <div className="bg-zinc-900 border border-zinc-800 rounded-2xl overflow-hidden divide-y divide-zinc-800">
                {confra.filter((c) => c.name.toLowerCase().includes(search.toLowerCase())).map((c) => {
                  const cols = [['set_status', 'Set'], ['out_status', 'Out'], ['nov_status', 'Nov']] as const;
                  const sel = confraSel[c.id] || [];
                  const allPaid = cols.every(([k]) => c[k] === 'pago');
                  return (
                    <div key={c.id} className="flex items-center gap-3 p-3.5">
                      <div className="flex-1 min-w-0">
                        <div className="flex items-center gap-2.5">
                          <MemberAvatar name={c.name} photo={members.find((m) => m.name.toLowerCase() === c.name.toLowerCase())?.photo} size={36} />
                          <p className="font-bold text-zinc-100 truncate">{c.name}</p>
                        </div>
                        {c.invited_by && <p className="text-[11px] text-amber-300">👤 Convidado por {c.invited_by} ({c.kinship})</p>}
                        <div className="flex gap-1.5 mt-1.5 flex-wrap">
                          {cols.map(([k, text], idx) => {
                            const isPaid = c[k] === 'pago';
                            const prevPaid = idx === 0 || c[cols[idx - 1][0]] === 'pago' || sel.includes(cols[idx - 1][0]);
                            const checked = isPaid || sel.includes(k);
                            return (
                              <label key={k} className={`flex items-center gap-1 text-[11px] font-bold px-2 py-1 rounded-lg border ${isPaid ? 'border-emerald-500 text-emerald-300 bg-emerald-500/10' : 'border-zinc-700 text-zinc-300'} ${!isAdmin && !isPaid && !prevPaid ? 'opacity-40' : ''}`}>
                                <input type="checkbox" checked={checked} disabled={isPaid && !isAdmin || (!isAdmin && !prevPaid)}
                                  onChange={(e) => {
                                    if (isAdmin) {
                                      louvorService.saveConfra({ id: c.id, [k]: e.target.checked ? 'pago' : 'pendente' }).then(load);
                                    } else {
                                      setConfraSel((prev) => ({ ...prev, [c.id]: e.target.checked ? [...sel, k] : sel.filter((x) => x !== k) }));
                                    }
                                  }} />
                                {text} {isPaid ? '✔️' : ''}
                              </label>
                            );
                          })}
                        </div>
                      </div>
                      {allPaid ? <span className="text-amber-300 text-xl">✔️</span> : !isAdmin && (
                        <button disabled={pixBusy || !sel.length}
                          onClick={() => openPix(sel.length * config.confraFee, c.name, `Confraternizacao - ${c.name}`, { kind: 'confra', confra_id: c.id, columns: sel })}
                          className="w-32 px-3 py-2 rounded-lg border border-amber-500 text-amber-300 text-xs font-black cursor-pointer disabled:opacity-40">
                          📎 PIX {brl(sel.length * config.confraFee)}
                        </button>
                      )}
                    </div>
                  );
                })}
                {!confra.length && <p className="p-4 text-sm text-zinc-400">Nenhum participante ainda.</p>}
              </div>
            </div>
          )}

          {tab === 'agenda' && (
            <div className="space-y-4">
              <Calendar year={year} month={month} events={monthEvents} apiDays={apiMonth.map((e) => e.day)}
                selected={selectedDay} onSelect={selectDay} isAdmin={isAdmin}
                onAdd={() => setEventForm({ event_date: `${year}-${String(month).padStart(2, '0')}-01`, title: '', category: 'Reunião Geral', escalados: [] })} />
              {eventForm && (
                <EventForm form={eventForm} setForm={setEventForm} members={monthMembers.length ? monthMembers : members}
                  onSaved={() => { setEventForm(null); load(); }} />
              )}
              {selectedDay && (
                <div className="space-y-3">
                  {!dayEvents.length && !dayApi.length && (
                    <div className="bg-zinc-900 border border-zinc-800 rounded-2xl p-4 text-center text-sm text-zinc-400">Nenhuma programação para esta data.</div>
                  )}
                  {dayApi.map((e, i) => (
                    <div key={i} className="bg-zinc-900 border border-sky-500/40 rounded-2xl p-4 text-center">
                      <h3 className="font-black text-sky-300">{e.title}</h3>
                      <p className="text-xs text-zinc-400">{String(selectedDay).padStart(2, '0')}/{String(month).padStart(2, '0')}/{year} • Escala LouveApp</p>
                    </div>
                  ))}
                  {dayEvents.map((ev) => {
                    const gcal = `${ev.event_date.replace(/-/g, '')}/${new Date(new Date(ev.event_date + 'T12:00:00').getTime() + 86400000).toISOString().slice(0, 10).replace(/-/g, '')}`;
                    const link = `https://calendar.google.com/calendar/render?action=TEMPLATE&text=${encodeURIComponent(ev.title + ' - Ministério de Louvor')}&dates=${gcal}`;
                    const msg = `📅 *${ev.title}* do Ministério de Louvor!\nData: ${ev.event_date.split('-').reverse().join('/')}\nAdicione ao calendário: ${link}`;
                    return (
                      <div key={ev.id} className="bg-zinc-900 border border-zinc-800 rounded-2xl p-4 text-center space-y-2">
                        <h3 className="font-black text-pink-300">{ev.title}</h3>
                        <p className="text-xs text-zinc-400">{ev.event_date.split('-').reverse().join('/')} • {ev.category}</p>
                        <button onClick={() => window.open(`https://api.whatsapp.com/send?text=${encodeURIComponent(msg)}`, '_blank')}
                          className="w-full px-4 py-2.5 rounded-xl bg-emerald-600 text-white text-sm font-black cursor-pointer">🟢 Compartilhar WhatsApp</button>
                        {isAdmin && (
                          <div className="flex gap-2">
                            <button onClick={() => setEventForm(ev)} className="flex-1 px-3 py-2 rounded-lg border border-sky-500 text-sky-300 text-xs font-bold cursor-pointer">✏️ Editar</button>
                            <button onClick={async () => { if (confirm('Apagar evento?')) { await louvorService.deleteEvent(ev.id); setSelectedDay(null); load(); } }}
                              className="flex-1 px-3 py-2 rounded-lg border border-rose-500 text-rose-300 text-xs font-bold cursor-pointer">🗑️ Excluir</button>
                          </div>
                        )}
                      </div>
                    );
                  })}
                  {Object.keys(attendance).length > 0 && (
                    <div className="space-y-2">
                      <h3 className="font-black text-white">Chamada — {String(selectedDay).padStart(2, '0')}/{String(month).padStart(2, '0')}/{year}</h3>
                      <div className="bg-zinc-900 border border-zinc-800 rounded-2xl overflow-hidden divide-y divide-zinc-800">
                        {Object.entries(attendance).map(([name, st]) => (
                          <div key={name} className="flex items-center gap-3 p-3">
                            <div className="flex-1">
                              <p className="font-bold text-zinc-100 text-sm">{name}</p>
                              <span className={`inline-block mt-0.5 text-[11px] font-bold px-2 py-0.5 rounded-full border ${badge(st)}`}>{label(st)}</span>
                            </div>
                            {isAdmin ? (
                              <div className="flex gap-1.5">
                                <button onClick={() => setAttendance({ ...attendance, [name]: 'presente' })} className="px-3 py-1.5 rounded-lg border border-emerald-500 text-emerald-300 text-xs font-black cursor-pointer">✔️ P</button>
                                <button onClick={() => setAttendance({ ...attendance, [name]: 'falta' })} className="px-3 py-1.5 rounded-lg border border-rose-500 text-rose-300 text-xs font-black cursor-pointer">❌ F</button>
                              </div>
                            ) : <span className="text-sm">{st === 'presente' ? '🟢 Presente' : st === 'falta' ? '🔴 Falta' : '⚪ -'}</span>}
                          </div>
                        ))}
                      </div>
                      {isAdmin && (
                        <button onClick={async () => {
                          const target = dayEvents.find((e) => ['Reunião Geral','Confraternização','Comunhão','Ensaio','Reunião'].includes(e.category));
                          if (!target) return;
                          await louvorService.saveAttendance(target.id, Object.entries(attendance).map(([member_name, status]) => ({ member_name, status })));
                          alert('✅ Chamada salva!');
                        }} className="w-full px-4 py-3 rounded-xl bg-pink-600 text-white text-sm font-black cursor-pointer">💾 Salvar Chamada</button>
                      )}
                    </div>
                  )}
                </div>
              )}
            </div>
          )}
        </>
      )}

      {adiantMember && (
        <AdiantamentoModal member={adiantMember} year={year} month={month} fee={config.monthlyFee}
          onClose={() => setAdiantMember(null)} onSaved={() => { setAdiantMember(null); load(); }} />
      )}
      {pix && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4">
          <div className="w-full max-w-sm bg-zinc-900 border border-emerald-500/40 rounded-3xl p-6 text-center space-y-3">
            <h3 className="font-black text-emerald-300 text-lg">Pagamento PIX</h3>
            <p className="text-xs text-zinc-400">{pix.name} — a baixa é automática ao aprovar.</p>
            <img src={`data:image/jpeg;base64,${pix.qr}`} alt="QR Code Pix" className="w-52 h-52 mx-auto rounded-2xl bg-white p-2" />
            <input readOnly value={pix.code} className={inputCls + ' text-center text-[11px]'} onFocus={(e) => e.target.select()} />
            <button onClick={async () => { await navigator.clipboard.writeText(pix.code); setCopied(true); setTimeout(() => setCopied(false), 2000); }}
              className="w-full inline-flex items-center justify-center gap-2 px-4 py-3 rounded-xl bg-emerald-600 text-white text-sm font-black cursor-pointer">
              {copied ? <CheckCircle2 className="w-4 h-4" /> : <Copy className="w-4 h-4" />} {copied ? 'PIX copiado!' : 'Copiar PIX'}
            </button>
            <button onClick={() => setPix(null)} className="text-zinc-400 text-sm cursor-pointer">Cancelar / Voltar</button>
          </div>
        </div>
      )}
    </div>
  );
};

const EntryForm: React.FC<{ month: number; year: number; onSaved: () => void }> = ({ month, year, onSaved }) => {
  const [desc, setDesc] = useState(''); const [amount, setAmount] = useState(''); const [kind, setKind] = useState<'despesa' | 'oferta'>('despesa');
  const [recurring, setRecurring] = useState(false); const [until, setUntil] = useState(12);
  return (
    <div className="flex flex-wrap gap-2 pt-2 border-t border-zinc-800">
      <select value={kind} onChange={(e) => setKind(e.target.value as any)} className="px-2 py-2 rounded-lg bg-zinc-950 border border-zinc-700 text-xs text-zinc-100">
        <option value="despesa">Despesa</option><option value="oferta">Oferta</option>
      </select>
      <input className={inputCls + ' flex-1 min-w-40'} placeholder="Descrição" value={desc} onChange={(e) => setDesc(e.target.value)} />
      <input className={inputCls + ' w-28'} placeholder="Valor" inputMode="decimal" value={amount} onChange={(e) => setAmount(e.target.value.replace(/[^0-9.,]/g, ''))} />
      <label className="flex items-center gap-1.5 text-[11px] font-bold text-zinc-300 cursor-pointer">
        <input type="checkbox" checked={recurring} onChange={(e) => setRecurring(e.target.checked)} /> Recorrente
      </label>
      {recurring && (
        <label className="text-[11px] text-zinc-400">até
          <select value={until} onChange={(e) => setUntil(Number(e.target.value))} className="ml-1 px-2 py-2 rounded-lg bg-zinc-950 border border-zinc-700 text-xs text-zinc-100">
            {MONTHS.map((m, i) => i + 1 >= month && <option key={m} value={i + 1}>{m}/{year}</option>)}
          </select>
        </label>
      )}
      <button onClick={async () => {
        if (!desc || !amount) return;
        const value = parseFloat(amount.replace(',', '.'));
        const months = recurring ? Array.from({ length: until - month + 1 }, (_, i) => month + i) : [month];
        for (const m of months) await louvorService.saveEntry({ year, month: m, kind, description: desc, amount: value });
        setDesc(''); setAmount(''); setRecurring(false); onSaved();
      }} className="px-3 py-2 rounded-lg bg-pink-600 text-white text-xs font-black cursor-pointer">Adicionar</button>
    </div>
  );
};

const MemberForm: React.FC<{ month: number; year: number; onSaved: () => void }> = ({ month, year, onSaved }) => {
  const [open, setOpen] = useState(false); const [name, setName] = useState(''); const [func, setFunc] = useState('');
  if (!open) return <button onClick={() => setOpen(true)} className="text-xs font-bold text-pink-300 cursor-pointer">+ Adicionar membro ao mês</button>;
  return (
    <div className="flex flex-wrap gap-2">
      <input className={inputCls + ' flex-1 min-w-40'} placeholder="Nome" value={name} onChange={(e) => setName(e.target.value)} />
      <input className={inputCls + ' flex-1 min-w-32'} placeholder="Função" value={func} onChange={(e) => setFunc(e.target.value)} />
      <button onClick={async () => {
        if (!name) return;
        await louvorService.saveMember({ name, function: func, sort: 999 });
        const d = await louvorService.loadAll(year);
        const created = d.members.find((m) => m.name === name);
        if (created) await louvorService.setMonthly(created.id, year, month, 'pendente');
        setName(''); setFunc(''); setOpen(false); onSaved();
      }} className="px-3 py-2 rounded-lg bg-pink-600 text-white text-xs font-black cursor-pointer">Salvar</button>
    </div>
  );
};

const GuestForm: React.FC<{ confra: LouvorConfra[]; year: number; onSaved: () => void }> = ({ confra, year, onSaved }) => {
  const [name, setName] = useState(''); const [by, setBy] = useState(''); const [kin, setKin] = useState('');
  return (
    <div className="bg-zinc-900 border border-amber-500/40 rounded-2xl p-4 space-y-2">
      <h4 className="font-black text-amber-300 text-sm">Novo Convidado</h4>
      <input className={inputCls} placeholder="Nome completo do convidado" value={name} onChange={(e) => setName(e.target.value)} />
      <select className={inputCls} value={by} onChange={(e) => setBy(e.target.value)}>
        <option value="">Convidado por...</option>
        {confra.filter((c) => !c.invited_by).map((c) => <option key={c.id} value={c.name}>{c.name}</option>)}
      </select>
      <input className={inputCls} placeholder="Parentesco (ex.: Esposa, Amigo)" value={kin} onChange={(e) => setKin(e.target.value)} />
      <button onClick={async () => {
        if (!name || !by || !kin) { alert('Preencha todos os campos do convidado!'); return; }
        await louvorService.saveConfra({ year, name, invited_by: by, kinship: kin, sort: 999 });
        onSaved();
      }} className="w-full px-4 py-2.5 rounded-xl bg-amber-500 text-black text-sm font-black cursor-pointer">➕ Cadastrar</button>
    </div>
  );
};

const Calendar: React.FC<{ year: number; month: number; events: LouvorEvent[]; apiDays: number[]; selected: number | null; onSelect: (d: number) => void; isAdmin: boolean; onAdd: () => void }> =
({ year, month, events, apiDays, selected, onSelect, isAdmin, onAdd }) => {
  const first = new Date(year, month - 1, 1).getDay();
  const days = new Date(year, month, 0).getDate();
  const cells: (number | null)[] = [...Array(first).fill(null), ...Array.from({ length: days }, (_, i) => i + 1)];
  return (
    <div className="bg-zinc-900 border border-zinc-800 rounded-2xl p-4">
      <div className="flex items-center justify-between mb-3">
        <h3 className="font-black text-pink-300 uppercase">{MONTHS[month - 1]} {year}</h3>
        {isAdmin && <button onClick={onAdd} className="px-3 py-1.5 rounded-lg bg-pink-600 text-white text-xs font-black cursor-pointer">+ Evento</button>}
      </div>
      <div className="grid grid-cols-7 gap-1 text-center">
        {['Dom','Seg','Ter','Qua','Qui','Sex','Sáb'].map((d) => <div key={d} className="text-[11px] text-zinc-500 py-1">{d}</div>)}
        {cells.map((day, i) => {
          if (!day) return <div key={i} />;
          const evs = events.filter((e) => Number(e.event_date.slice(8, 10)) === day);
          const special = evs.some((e) => ['Confraternização','Comunhão'].includes(e.category));
          const api = apiDays.includes(day);
          return (
            <button key={i} onClick={() => onSelect(day)}
              className={`py-2.5 rounded-lg text-sm cursor-pointer ${selected === day ? 'ring-2 ring-white' : ''} ${
                special ? 'bg-amber-500 text-black font-black' : evs.length ? 'bg-pink-500 text-black font-black' : api ? 'bg-sky-500 text-black font-black' : 'bg-zinc-800 text-zinc-200'}`}>
              {day}
            </button>
          );
        })}
      </div>
    </div>
  );
};

const EventForm: React.FC<{ form: Partial<LouvorEvent>; setForm: (f: Partial<LouvorEvent> | null) => void; members: LouvorMember[]; onSaved: () => void }> =
({ form, setForm, members, onSaved }) => {
  const needsEscalados = form.category === 'Ensaio' || form.category === 'Reunião';
  return (
    <div className="bg-zinc-900 border border-pink-500/40 rounded-2xl p-4 space-y-2">
      <h4 className="font-black text-pink-300 text-sm">{form.id ? 'Editar Evento' : 'Novo Evento'}</h4>
      <input type="date" className={inputCls} value={form.event_date || ''} onChange={(e) => setForm({ ...form, event_date: e.target.value })} />
      <input className={inputCls} placeholder="Ex.: Ensaio de Vozes" value={form.title || ''} onChange={(e) => setForm({ ...form, title: e.target.value })} />
      <select className={inputCls} value={form.category} onChange={(e) => setForm({ ...form, category: e.target.value })}>
        {CATEGORIES.map((c) => <option key={c} value={c}>{c}</option>)}
      </select>
      {needsEscalados && (
        <div className="max-h-48 overflow-y-auto border border-zinc-700 rounded-xl p-2 space-y-1 bg-zinc-950">
          <p className="text-[11px] text-zinc-400 px-1">Selecione os escalados:</p>
          {members.map((m) => {
            const checked = (form.escalados || []).includes(m.name);
            return (
              <label key={m.id} className={`flex items-center gap-2 text-sm px-2 py-1.5 rounded-lg cursor-pointer ${checked ? 'bg-emerald-500/10 text-emerald-300' : 'text-zinc-200'}`}>
                <input type="checkbox" checked={checked} onChange={(e) => setForm({
                  ...form,
                  escalados: e.target.checked ? [...(form.escalados || []), m.name] : (form.escalados || []).filter((n) => n !== m.name),
                })} />
                <MemberAvatar name={m.name} photo={m.photo} size={26} /> {m.name}
              </label>
            );
          })}
        </div>
      )}
      <div className="flex gap-2">
        <button onClick={async () => {
          if (!form.event_date || !form.title) { alert('Preencha a data e o título.'); return; }
          if (needsEscalados && !(form.escalados || []).length) { alert('Selecione pelo menos um membro na escala.'); return; }
          await louvorService.saveEvent({ ...form, escalados: needsEscalados ? form.escalados : [] });
          onSaved();
        }} className="flex-1 px-4 py-2.5 rounded-xl bg-pink-600 text-white text-sm font-black cursor-pointer">💾 Salvar Evento</button>
        <button onClick={() => setForm(null)} className="px-4 py-2.5 rounded-xl bg-zinc-800 text-zinc-300 text-sm font-bold cursor-pointer">Cancelar</button>
      </div>
    </div>
  );
};


const AdminLouvor: React.FC<{ members: LouvorMember[]; month: number; year: number; config: LouvorConfig; onSaved: () => void }> = ({ members, month, year, config, onSaved }) => {
  const [fee, setFee] = useState(String(config.monthlyFee));
  const [confraFee, setConfraFee] = useState(String(config.confraFee));
  const [open, setOpen] = useState(false);
  const [tpl, setTpl] = useState<{ subject: string; body: string } | null>(null);
  const [rtpl, setRtpl] = useState<{ subject: string; body: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const unlinked = members.filter((m) => !m.member_id);
  useEffect(() => { if (open && !tpl) louvorService.template().then(setTpl).catch(() => setTpl({ subject: '', body: '' })); if (open && !rtpl) louvorService.template('reminder_template').then(setRtpl).catch(() => setRtpl({ subject: '', body: '' })); }, [open]);
  if (!open) return (
    <button onClick={() => setOpen(true)} className="text-xs font-bold text-pink-300 cursor-pointer">
      ⚙️ Administração do Louvor{unlinked.length ? ` (${unlinked.length} sem vínculo)` : ''}
    </button>
  );
  const next = month === 12 ? { m: 1, y: year + 1 } : { m: month + 1, y: year };
  return (
    <div className="bg-zinc-900 border border-pink-500/40 rounded-2xl p-4 space-y-4">
      <div className="flex items-center justify-between">
        <h4 className="font-black text-pink-300 text-sm">Administração do Louvor</h4>
        <button onClick={() => setOpen(false)} className="text-zinc-400 cursor-pointer"><X className="w-4 h-4" /></button>
      </div>
      <div className="space-y-2">
        <p className="text-xs font-bold text-zinc-300">Valores</p>
        <p className="text-[11px] text-zinc-500">A baixa (Pago) soma o valor da mensalidade nas Receitas e no Saldo. Adiantamento não soma.</p>
        <div className="flex flex-wrap items-end gap-2">
          <label className="text-[11px] text-zinc-400">Mensalidade (R$)
            <input className={inputCls + ' w-28'} inputMode="decimal" value={fee} onChange={(e) => setFee(e.target.value.replace(/[^0-9.,]/g, ''))} />
          </label>
          <label className="text-[11px] text-zinc-400">Parcela Confra (R$)
            <input className={inputCls + ' w-28'} inputMode="decimal" value={confraFee} onChange={(e) => setConfraFee(e.target.value.replace(/[^0-9.,]/g, ''))} />
          </label>
          <button onClick={async () => {
            await louvorService.saveConfig({ ...config, monthlyFee: parseFloat(fee.replace(',', '.')) || config.monthlyFee, confraFee: parseFloat(confraFee.replace(',', '.')) || config.confraFee });
            alert('✅ Valores salvos.'); onSaved();
          }} className="px-3 py-2.5 rounded-lg bg-pink-600 text-white text-xs font-black cursor-pointer">Salvar valores</button>
        </div>
      </div>
      <div className="space-y-2">
        <p className="text-xs font-bold text-zinc-300">Virada de mês</p>
        <p className="text-[11px] text-zinc-500">Todos os membros ativos passam para o mês seguinte como pendentes. No dia 1º isso acontece sozinho, com o e-mail da taxa.</p>
        <div className="flex flex-wrap gap-2">
          <button disabled={busy} onClick={async () => {
            setBusy(true);
            try { const d = await louvorService.rollover(next.y, next.m, false); alert(`✅ ${d.membros} membros passaram para ${MONTHS[next.m - 1]}/${next.y}.`); onSaved(); }
            catch (e) { alert(e instanceof Error ? e.message : 'Erro.'); } finally { setBusy(false); }
          }} className="px-3 py-2 rounded-lg bg-pink-600 text-white text-xs font-black cursor-pointer disabled:opacity-50">
            Virar para {MONTHS[next.m - 1]}/{next.y} (sem e-mail)
          </button>
          <button disabled={busy} onClick={async () => {
            if (!confirm(`Enviar agora o e-mail da taxa de ${MONTHS[month - 1]}/${year} para todos com e-mail?`)) return;
            setBusy(true);
            try { const d = await louvorService.rollover(year, month, true); alert(`✅ E-mails enviados: ${d.emails}${d.falhas?.length ? ` · falhas: ${d.falhas.join(', ')}` : ''}`); onSaved(); }
            catch (e) { alert(e instanceof Error ? e.message : 'Erro.'); } finally { setBusy(false); }
          }} className="px-3 py-2 rounded-lg border border-pink-500 text-pink-300 text-xs font-black cursor-pointer disabled:opacity-50">
            📧 Enviar e-mail da taxa ({MONTHS[month - 1]})
          </button>
          <button disabled={busy} onClick={async () => {
            if (!confirm(`Enviar lembrete agora só para quem não pagou ${MONTHS[month - 1]}/${year}?`)) return;
            setBusy(true);
            try { const d = await louvorService.rollover(year, month, true, 'reminder'); alert(`✅ Lembretes enviados: ${d.emails}${d.falhas?.length ? ` · falhas: ${d.falhas.join(', ')}` : ''}`); }
            catch (e) { alert(e instanceof Error ? e.message : 'Erro.'); } finally { setBusy(false); }
          }} className="px-3 py-2 rounded-lg border border-amber-500 text-amber-300 text-xs font-black cursor-pointer disabled:opacity-50">
            🔔 Enviar lembrete aos pendentes
          </button>
        </div>
      </div>
      <div className="space-y-2">
        <p className="text-xs font-bold text-zinc-300">E-mail da taxa ministerial (dia 1º) — personalize</p>
        <p className="text-[11px] text-zinc-500">Use {'{nome}'}, {'{mes}'}, {'{ano}'} e {'{valor}'} — são trocados para cada pessoa.</p>
        {tpl && (
          <>
            <input className={inputCls} placeholder="Assunto" value={tpl.subject} onChange={(e) => setTpl({ ...tpl, subject: e.target.value })} />
            <textarea className={inputCls + ' min-h-36'} placeholder="Texto do e-mail" value={tpl.body} onChange={(e) => setTpl({ ...tpl, body: e.target.value })} />
            <button onClick={async () => { await louvorService.saveTemplate(tpl); alert('✅ E-mail salvo.'); }}
              className="px-3 py-2 rounded-lg bg-pink-600 text-white text-xs font-black cursor-pointer">Salvar e-mail</button>
          </>
        )}
      </div>
      <div className="space-y-2">
        <p className="text-xs font-bold text-zinc-300">Lembrete da taxa (após o 1º dia útil, de 5 em 5 dias, só pendentes)</p>
        {rtpl && (
          <>
            <input className={inputCls} placeholder="Assunto do lembrete" value={rtpl.subject} onChange={(e) => setRtpl({ ...rtpl, subject: e.target.value })} />
            <textarea className={inputCls + ' min-h-32'} placeholder="Texto do lembrete" value={rtpl.body} onChange={(e) => setRtpl({ ...rtpl, body: e.target.value })} />
            <button onClick={async () => { await louvorService.saveTemplate(rtpl, 'reminder_template'); alert('✅ Lembrete salvo.'); }}
              className="px-3 py-2 rounded-lg bg-amber-500 text-black text-xs font-black cursor-pointer">Salvar lembrete</button>
          </>
        )}
      </div>
      <div className="space-y-2">
        <p className="text-xs font-bold text-zinc-300">Removidos do ministério ({members.filter((m) => !m.active).length})</p>
        {members.filter((m) => !m.active).map((m) => (
          <div key={m.id} className="flex items-center gap-2 text-sm text-zinc-300">
            <span className="flex-1">{m.name} <span className="text-[11px] text-zinc-500">removido em {m.removed_month ? `${MONTHS[m.removed_month - 1]}/${m.removed_year}` : ''}</span></span>
            <button onClick={async () => { await louvorService.reactivateMember(m.id); onSaved(); }}
              className="px-2.5 py-1.5 rounded-lg border border-emerald-500 text-emerald-300 text-[11px] font-bold cursor-pointer">Reativar</button>
          </div>
        ))}
        {!members.some((m) => !m.active) && <p className="text-[11px] text-zinc-500">Ninguém removido.</p>}
      </div>
      <div className="space-y-2">
        <p className="text-xs font-bold text-zinc-300">Sem vínculo com cadastro ({unlinked.length})</p>
        {unlinked.map((m) => <LinkMember key={m.id} member={m} onSaved={onSaved} />)}
        {!unlinked.length && <p className="text-[11px] text-emerald-300">Todos vinculados. ✔️</p>}
      </div>
    </div>
  );
};

const LinkMember: React.FC<{ member: LouvorMember; onSaved: () => void }> = ({ member, onSaved }) => {
  const [term, setTerm] = useState(member.name);
  const [opts, setOpts] = useState<MemberOption[]>([]);
  return (
    <div className="border border-zinc-800 rounded-xl p-2.5 space-y-1.5">
      <p className="text-sm font-bold text-zinc-100">{member.name} <span className="text-[11px] text-zinc-500">{member.function}</span></p>
      <input className={inputCls} placeholder="Buscar no cadastro geral..." value={term}
        onChange={async (e) => { setTerm(e.target.value); setOpts(await searchMembers(e.target.value)); }} />
      {opts.map((o) => (
        <button key={o.id} onClick={async () => {
          await louvorService.saveMember({ id: member.id, member_id: o.id, email: o.email || null });
          alert(`✅ ${member.name} vinculado a ${o.full_name}.`); onSaved();
        }} className="flex items-center gap-2.5 w-full text-left text-xs text-zinc-200 bg-zinc-950 border border-zinc-800 rounded-lg px-2.5 py-2 cursor-pointer">
          <MemberAvatar name={o.full_name} photo={o.photo} size={28} />
          <span>{o.full_name} <span className="text-zinc-500">{o.email || 'sem e-mail'}</span></span>
        </button>
      ))}
    </div>
  );
};


const AdiantamentoModal: React.FC<{ member: LouvorMember; year: number; month: number; fee: number; onClose: () => void; onSaved: () => void }> =
({ member, year, month, fee, onClose, onSaved }) => {
  const options = Array.from({ length: 12 - month + 1 }, (_, i) => month + i);
  const [selected, setSelected] = useState<number[]>([]);
  const [amount, setAmount] = useState('');
  const [busy, setBusy] = useState(false);
  const suggested = selected.length * fee;
  return (
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/80 p-3">
      <div className="w-full max-w-md bg-zinc-900 border border-sky-500/40 rounded-3xl p-5 space-y-3 max-h-[92dvh] overflow-y-auto">
        <div className="flex items-center justify-between">
          <h3 className="font-black text-sky-300">Adiantamento — {member.name}</h3>
          <button onClick={onClose} className="text-zinc-400 cursor-pointer"><X className="w-5 h-5" /></button>
        </div>
        <p className="text-xs text-zinc-400">Quantos meses? Selecione de {MONTHS[month - 1]} até Dezembro/{year}. Nos meses escolhidos fica marcado Adiantamento.</p>
        <div className="grid grid-cols-3 sm:grid-cols-4 gap-2">
          {options.map((m) => {
            const on = selected.includes(m);
            return (
              <button key={m} onClick={() => setSelected(on ? selected.filter((x) => x !== m) : [...selected, m].sort((a, b) => a - b))}
                className={`px-2 py-2.5 rounded-xl text-xs font-black cursor-pointer ${on ? 'bg-sky-500 text-black' : 'bg-zinc-800 text-zinc-200 border border-zinc-700'}`}>
                {MONTHS[m - 1].slice(0, 3)}/{String(year).slice(2)}
              </button>
            );
          })}
        </div>
        <label className="block text-xs font-bold text-zinc-300">Valor que entra na receita de {MONTHS[month - 1]} (R$)
          <input className={inputCls + ' mt-1'} inputMode="decimal" placeholder={suggested ? suggested.toFixed(2).replace('.', ',') : '0,00'}
            value={amount} onChange={(e) => setAmount(e.target.value.replace(/[^0-9.,]/g, ''))} />
        </label>
        <p className="text-[11px] text-zinc-500">Entra como Mensalidade adiantada na receita deste mês. Nos outros meses não aparece como receita.</p>
        <button disabled={busy || !selected.length} onClick={async () => {
          const value = amount !== '' ? parseFloat(amount.replace(',', '.')) : suggested;
          if (Number.isNaN(value) || value < 0) { alert('Informe um valor válido (pode ser 0).'); return; }
          setBusy(true);
          try { await louvorService.adiantamento(member.id, member.name, year, month, selected, value); onSaved(); }
          catch (e) { alert(e instanceof Error ? e.message : 'Erro.'); } finally { setBusy(false); }
        }} className="w-full px-4 py-3 rounded-xl bg-sky-500 text-black text-sm font-black cursor-pointer disabled:opacity-40">
          Confirmar adiantamento{selected.length ? ` (${selected.length} ${selected.length === 1 ? 'mês' : 'meses'})` : ''}
        </button>
      </div>
    </div>
  );
};
