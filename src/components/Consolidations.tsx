import React, { useEffect, useMemo, useState } from 'react';
import { ChartColumn, CalendarDays, Users, Plus, Search, Share2, Copy, X, Pencil, Trash2, History } from 'lucide-react';
import { consolidationService, Consolidation, ConsolidationAgenda, ConsolidationHistory } from '../lib/consolidationService';
import { getSupabase } from '../lib/supabase';
import { MemberAvatar } from './MemberAvatar';

const MONTHS = ['Janeiro','Fevereiro','Março','Abril','Maio','Junho','Julho','Agosto','Setembro','Outubro','Novembro','Dezembro'];
const inputCls = 'w-full px-3 py-2.5 rounded-xl bg-zinc-950 border border-zinc-700 text-sm text-zinc-100 outline-none focus:border-amber-500';
const fmt = (d: string | null) => d ? d.split('-').reverse().join('/') : '-';
const networkLabel = (c: any) => (typeof c === 'object' ? c.network || c.category : c) || '';

export const Consolidations: React.FC<{ currentUser: { role: string; email: string; name: string } }> = ({ currentUser }) => {
  const isMemberOnly = !['admin','pastor','supervisor','leader'].includes(currentUser.role);
  const [tab, setTab] = useState<'geral' | 'agenda' | 'cadastros'>('geral');
  const [items, setItems] = useState<Consolidation[]>([]);
  const [agenda, setAgenda] = useState<ConsolidationAgenda[]>([]);
  const [cells, setCells] = useState<{ id: number; name: string; category: string }[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [cellFilter, setCellFilter] = useState('ALL');
  const [typeFilter, setTypeFilter] = useState('ALL');
  const [search, setSearch] = useState('');
  const [form, setForm] = useState<Partial<Consolidation> | null>(null);
  const [agendaForm, setAgendaForm] = useState<Partial<ConsolidationAgenda> | null>(null);
  const [hist, setHist] = useState<{ item: Consolidation; rows: ConsolidationHistory[] } | null>(null);
  const [report, setReport] = useState<string | null>(null);
  const [cal, setCal] = useState(() => { const n = new Date(); return { y: n.getFullYear(), m: n.getMonth() + 1 }; });
  const [selectedDay, setSelectedDay] = useState<number | null>(null);
  const [photos, setPhotos] = useState<Record<number, { name: string; photo: string | null }>>({});
  const [me, setMe] = useState<{ id: number; full_name: string; photo: string | null } | null>(null);
  const [cellMembers, setCellMembers] = useState<{ id: number; full_name: string; email: string | null; photo: string | null }[]>([]);

  const load = async () => {
    setLoading(true); setError(null);
    try {
      const d = await consolidationService.load();
      setItems(d.items); setAgenda(d.agenda); setCells(d.cells);
      const ids = [...new Set(d.items.flatMap((i) => [...(i.consolidator_member_ids || []), ...(i.integrated_member_ids || [])]))];
      setPhotos(await consolidationService.memberPhotos(ids));
    } catch (e) { setError(e instanceof Error ? e.message : 'Erro ao carregar.'); }
    finally { setLoading(false); }
  };
  useEffect(() => { load(); consolidationService.myMember(currentUser.email).then(setMe).catch(() => {}); }, []);
  useEffect(() => { if (form?.cell_id) consolidationService.cellMembers(form.cell_id).then(setCellMembers).catch(() => setCellMembers([])); }, [form?.cell_id]);

  const isLapidacao = cells.some((c: any) => (c.network || '').toLowerCase().match(/lapida|remanescent/)) && !cells.some((c: any) => (c.network || '').toLowerCase().includes('ekballo'));
  const integratedLabel = isLapidacao ? 'Princesa' : 'Integrado';
  const visibleCells = useMemo(() => {
    const ids = new Set(items.map((i) => i.cell_id));
    const list = cells.filter((c) => ids.has(c.id));
    return list.length ? list : cells;
  }, [cells, items]);
  const filtered = items.filter((i) =>
    (cellFilter === 'ALL' || i.cell_id === Number(cellFilter)) &&
    (typeFilter === 'ALL' || i.kind === typeFilter));
  const searched = filtered.filter((i) =>
    `${i.integrated} ${i.consolidator} ${i.cell_name}`.toLowerCase().includes(search.toLowerCase()));
  const consol = filtered.filter((i) => i.kind === 'Consolidação');
  const avg = consol.length ? Math.round(consol.reduce((s, i) => s + i.step, 0) / (consol.length * 12) * 100) : 0;
  const byCell = visibleCells.map((c) => ({ name: c.name, n: filtered.filter((i) => i.cell_id === c.id).length })).filter((x) => x.n > 0);
  const maxCell = Math.max(1, ...byCell.map((x) => x.n));

  const openNew = () => setForm({
    cell_id: visibleCells[0]?.id, cell_name: visibleCells[0]?.name || '',
    kind: 'Consolidação', step: 1,
    consolidator: isMemberOnly && me ? me.full_name : '',
    consolidator_member_ids: isMemberOnly && me ? [me.id] : [],
    integrated: '', integrated_member_ids: [],
    record_date: new Date().toISOString().slice(0, 10),
  });

  const reportText = () => {
    const list = items.filter((i) => i.kind === 'Consolidação' && (cellFilter === 'ALL' || i.cell_id === Number(cellFilter)));
    const grouped = new Map<string, Consolidation[]>();
    list.forEach((i) => grouped.set(i.cell_name, [...(grouped.get(i.cell_name) || []), i]));
    let txt = `🔥 *Relatório de Consolidação* 🔥\n🗓️ Data: ${new Date().toLocaleDateString('pt-BR')}\n\n`;
    [...grouped.keys()].sort().forEach((cell) => {
      txt += `*📍 Célula ${cell}*\n`;
      grouped.get(cell)!.sort((a, b) => a.integrated.localeCompare(b.integrated)).forEach((i) => {
        txt += `👤 ${integratedLabel}: ${i.integrated}\n🤝 ${i.kind === 'Acolhimento' ? 'Acolhedor' : 'Consolidador'}: ${i.consolidator}\n📈 Etapa: ${i.step}/12\n\n`;
      });
    });
    return list.length ? txt : 'Nenhum processo de consolidação encontrado.';
  };

  const dayEvents = selectedDay
    ? agenda.filter((a) => a.meeting_date === `${cal.y}-${String(cal.m).padStart(2, '0')}-${String(selectedDay).padStart(2, '0')}`)
    : [];

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap gap-2">
        {([['geral', 'Visão Geral', ChartColumn], ['agenda', 'Calendário', CalendarDays], ['cadastros', 'Cadastros', Users]] as const).map(([key, text, Icon]) => (
          <button key={key} onClick={() => setTab(key)}
            className={`inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl text-sm font-black cursor-pointer ${tab === key ? 'bg-amber-500 text-black' : 'bg-zinc-900 border border-zinc-700 text-zinc-300'}`}>
            <Icon className="w-4 h-4" /> {text}
          </button>
        ))}
        <div className="flex-1" />
        <button onClick={openNew} className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-sky-600 text-white text-sm font-black cursor-pointer">
          <Plus className="w-4 h-4" /> Novo Cadastro
        </button>
      </div>
      <p className="text-[11px] text-zinc-500">Cada líder vê só a sua célula; supervisor, as células da sua rede; pastor e admin, todas.</p>
      {error && <div className="text-sm text-rose-300 bg-rose-950/40 border border-rose-500/40 rounded-2xl p-3.5">{error}</div>}
      {loading ? <p className="text-sm text-zinc-400 py-8 text-center">Carregando consolidações...</p> : (
        <>
          {tab === 'geral' && (
            <div className="space-y-4">
              <div className="grid grid-cols-2 gap-3">
                <select className={inputCls} value={cellFilter} onChange={(e) => setCellFilter(e.target.value)}>
                  <option value="ALL">Todas as Células</option>
                  {visibleCells.map((c) => <option key={c.id} value={c.id}>{c.name} ({networkLabel(c)})</option>)}
                </select>
                <select className={inputCls} value={typeFilter} onChange={(e) => setTypeFilter(e.target.value)}>
                  <option value="ALL">Todos os Tipos</option>
                  <option value="Consolidação">Consolidação</option>
                  <option value="Acolhimento">Acolhimento</option>
                </select>
              </div>
              <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
                {[[isLapidacao ? 'Princesas' : 'Total Integrados', filtered.length, 'text-sky-300'], ['Em Consolidação', consol.length, 'text-indigo-300'],
                  ['Acolhimentos', filtered.filter((i) => i.kind === 'Acolhimento').length, 'text-emerald-300'],
                  ['Média Evolução', `${avg}%`, 'text-amber-300']].map(([label, value, cls]) => (
                  <div key={label as string} className="bg-zinc-900 border border-zinc-800 rounded-2xl p-4">
                    <p className="text-[10px] font-bold text-zinc-500 uppercase">{label}</p>
                    <p className={`text-3xl font-black mt-1 ${cls}`}>{value}</p>
                  </div>
                ))}
              </div>
              <div className="grid lg:grid-cols-2 gap-4">
                <div className="bg-zinc-900 border border-zinc-800 rounded-2xl p-5 space-y-2">
                  <h3 className="text-sm font-black text-white">Volume por Célula</h3>
                  {byCell.map((x) => (
                    <div key={x.name} className="flex items-center gap-2 text-xs">
                      <span className="w-28 truncate text-zinc-300">{x.name}</span>
                      <div className="flex-1 h-5 bg-zinc-800 rounded-lg overflow-hidden">
                        <div className="h-full bg-sky-700 rounded-lg" style={{ width: `${x.n / maxCell * 100}%` }} />
                      </div>
                      <span className="font-black text-zinc-100 w-6 text-right">{x.n}</span>
                    </div>
                  ))}
                  {!byCell.length && <p className="text-sm text-zinc-500">Sem registros.</p>}
                </div>
                <div className="bg-zinc-900 border border-zinc-800 rounded-2xl p-5 space-y-3">
                  <h3 className="text-sm font-black text-white">Tipos de Acompanhamento</h3>
                  {[['Consolidação', consol.length, 'bg-indigo-500'], ['Acolhimento', filtered.length - consol.length, 'bg-emerald-500']].map(([label, n, cls]) => (
                    <div key={label as string}>
                      <div className="flex justify-between text-xs text-zinc-300"><span>{label}</span><span className="font-black">{n}</span></div>
                      <div className="h-3 bg-zinc-800 rounded-full overflow-hidden mt-1">
                        <div className={`h-full ${cls}`} style={{ width: `${filtered.length ? Number(n) / filtered.length * 100 : 0}%` }} />
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}

          {tab === 'agenda' && (
            <div className="space-y-4">
              <div className="bg-zinc-900 border border-zinc-800 rounded-2xl p-4">
                <div className="flex items-center justify-between mb-3">
                  <button onClick={() => setCal(cal.m === 1 ? { y: cal.y - 1, m: 12 } : { ...cal, m: cal.m - 1 })} className="px-3 py-2 rounded-lg bg-zinc-800 text-zinc-200 cursor-pointer">‹</button>
                  <h3 className="font-black text-white">{MONTHS[cal.m - 1]} {cal.y}</h3>
                  <button onClick={() => setCal(cal.m === 12 ? { y: cal.y + 1, m: 1 } : { ...cal, m: cal.m + 1 })} className="px-3 py-2 rounded-lg bg-zinc-800 text-zinc-200 cursor-pointer">›</button>
                </div>
                <div className="grid grid-cols-7 gap-1 text-center">
                  {['Dom','Seg','Ter','Qua','Qui','Sex','Sáb'].map((d) => <div key={d} className="text-[11px] text-zinc-500 py-1">{d}</div>)}
                  {Array.from({ length: new Date(cal.y, cal.m - 1, 1).getDay() }).map((_, i) => <div key={`e${i}`} />)}
                  {Array.from({ length: new Date(cal.y, cal.m, 0).getDate() }, (_, i) => i + 1).map((day) => {
                    const has = agenda.some((a) => a.meeting_date === `${cal.y}-${String(cal.m).padStart(2, '0')}-${String(day).padStart(2, '0')}`);
                    return (
                      <button key={day} onClick={() => setSelectedDay(day)}
                        className={`py-2.5 rounded-lg text-sm cursor-pointer ${selectedDay === day ? 'ring-2 ring-white' : ''} ${has ? 'bg-indigo-500 text-black font-black' : 'bg-zinc-800 text-zinc-200'}`}>
                        {day}
                      </button>
                    );
                  })}
                </div>
              </div>
              {selectedDay && (
                <div className="space-y-2">
                  <h3 className="font-black text-white text-sm">Encontros em {String(selectedDay).padStart(2, '0')}/{String(cal.m).padStart(2, '0')}/{cal.y}</h3>
                  {dayEvents.map((a) => (
                    <div key={a.id} className="bg-zinc-900 border border-zinc-800 rounded-2xl p-4 flex items-center gap-3">
                      <div className="flex-1">
                        <p className="font-bold text-zinc-100">{a.integrated}</p>
                        <p className="text-[11px] text-zinc-500">Acolhedor/Consolidador: {a.consolidator} · {a.cell_name} · Etapa {a.step}</p>
                      </div>
                      <button onClick={() => setAgendaForm(a)} className="text-sky-300 cursor-pointer"><Pencil className="w-4 h-4" /></button>
                      <button onClick={async () => { if (confirm('Excluir este encontro da agenda?')) { await consolidationService.removeAgenda(a.id); load(); } }} className="text-rose-400 cursor-pointer"><Trash2 className="w-4 h-4" /></button>
                    </div>
                  ))}
                  {!dayEvents.length && <p className="text-sm text-zinc-500">Nenhum encontro nesta data.</p>}
                </div>
              )}
            </div>
          )}

          {tab === 'cadastros' && (
            <div className="space-y-4">
              <div className="relative">
                <Search className="w-4 h-4 absolute left-3 top-3 text-zinc-500" />
                <input className={inputCls + ' pl-9'} placeholder="Buscar integrado ou acolhedor..." value={search} onChange={(e) => setSearch(e.target.value)} />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <select className={inputCls} value={cellFilter} onChange={(e) => setCellFilter(e.target.value)}>
                  <option value="ALL">Todas as Células</option>
                  {visibleCells.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
                </select>
                <select className={inputCls} value={typeFilter} onChange={(e) => setTypeFilter(e.target.value)}>
                  <option value="ALL">Todos os Tipos</option>
                  <option value="Consolidação">Consolidação</option>
                  <option value="Acolhimento">Acolhimento</option>
                </select>
              </div>
              <button onClick={() => setReport(reportText())} className="w-full inline-flex items-center justify-center gap-2 px-4 py-3 rounded-xl bg-emerald-600 text-white text-sm font-black cursor-pointer">
                <Share2 className="w-4 h-4" /> Relatório WPP
              </button>
              <div className="grid md:grid-cols-2 xl:grid-cols-3 gap-4">
                {searched.map((i) => (
                  <div key={i.id} className="bg-zinc-900 border border-zinc-800 rounded-2xl p-4 space-y-2">
                    <div className="flex items-start justify-between gap-2">
                      <span className={`text-[9px] font-black uppercase px-2 py-1 rounded-md border ${i.kind === 'Consolidação' ? 'bg-indigo-500/10 text-indigo-300 border-indigo-500/40' : 'bg-emerald-500/10 text-emerald-300 border-emerald-500/40'}`}>{i.kind}</span>
                      <span className="text-[10px] font-bold text-zinc-400 bg-zinc-800 px-2 py-1 rounded">{i.cell_name}</span>
                    </div>
                    {i.photo_url && <img src={i.photo_url} alt="Foto da consolidação" className="w-full h-40 object-cover rounded-xl" />}
                    <h3 className="font-extrabold text-zinc-100 text-lg leading-tight">{i.integrated}</h3>
                    <p className="text-[11px] text-zinc-500">{i.kind === 'Acolhimento' ? 'Acolhedor' : 'Consolidador'}: <span className="text-zinc-200 font-bold">{i.consolidator}</span></p>
                    {!![...(i.integrated_member_ids || []), ...(i.consolidator_member_ids || [])].length && (
                      <div className="flex -space-x-2">
                        {[...(i.integrated_member_ids || []), ...(i.consolidator_member_ids || [])].map((id) => photos[id] && (
                          <MemberAvatar key={id} name={photos[id].name} photo={photos[id].photo} size={34} />
                        ))}
                      </div>
                    )}
                    {i.kind === 'Consolidação' && (
                      <div>
                        <div className="flex justify-between text-[10px] text-zinc-500"><span>Etapa {i.step}/12{i.satisfaction ? ` · Satisfação ${['','😠','😕','😐','😊','🤩'][i.satisfaction]} ${i.satisfaction}/5` : ''}</span><span>{Math.round(i.step / 12 * 100)}%</span></div>
                        <div className="h-2 bg-zinc-800 rounded-full overflow-hidden mt-1"><div className="h-full bg-indigo-500" style={{ width: `${i.step / 12 * 100}%` }} /></div>
                      </div>
                    )}
                    <div className="flex items-center justify-between pt-2 border-t border-zinc-800">
                      <span className="text-[10px] font-bold text-zinc-500">{fmt(i.record_date)}</span>
                      <div className="flex gap-1.5">
                        <button title="Histórico" onClick={async () => setHist({ item: i, rows: await consolidationService.history(i.id) })} className="w-9 h-9 rounded-lg border border-zinc-700 text-indigo-300 flex items-center justify-center cursor-pointer"><History className="w-4 h-4" /></button>
                        <button title="Editar" onClick={() => setForm(i)} className="w-9 h-9 rounded-lg border border-zinc-700 text-sky-300 flex items-center justify-center cursor-pointer"><Pencil className="w-4 h-4" /></button>
                        <button title="Excluir" onClick={async () => { if (confirm(`Remover ${i.integrated} permanentemente?`)) { await consolidationService.remove(i); load(); } }} className="w-9 h-9 rounded-lg border border-zinc-700 text-rose-400 flex items-center justify-center cursor-pointer"><Trash2 className="w-4 h-4" /></button>
                      </div>
                    </div>
                  </div>
                ))}
                {!searched.length && <p className="text-sm text-zinc-500 py-8 text-center md:col-span-2">Nenhum registro encontrado.</p>}
              </div>
            </div>
          )}
        </>
      )}

      {form && (
        <Modal title={form.id ? 'Editar Cadastro' : 'Novo Registro'} onClose={() => setForm(null)}>
          <label className="block text-[11px] font-bold text-zinc-400 uppercase">Célula
            <select className={inputCls + ' mt-1'} value={form.cell_id || ''}
              onChange={(e) => { const c = cells.find((x) => x.id === Number(e.target.value)); setForm({ ...form, cell_id: c?.id, cell_name: c?.name || '' }); }}>
              {cells.map((c) => <option key={c.id} value={c.id}>{c.name} ({networkLabel(c)})</option>)}
            </select>
          </label>
          <div className="grid grid-cols-2 gap-3">
            <label className="block text-[11px] font-bold text-zinc-400 uppercase">Acompanhamento
              <select className={inputCls + ' mt-1'} value={form.kind} onChange={(e) => setForm({ ...form, kind: e.target.value })}>
                <option value="Consolidação">Consolidação</option>
                <option value="Acolhimento">Acolhimento</option>
              </select>
            </label>
            <label className="block text-[11px] font-bold text-zinc-400 uppercase">Etapa (0-12)
              <input type="number" min={0} max={12} className={inputCls + ' mt-1 text-center'} value={form.step ?? 0}
                onChange={(e) => setForm({ ...form, step: Math.max(0, Math.min(12, Number(e.target.value))) })} />
            </label>
          </div>
          <MemberPicker label={form.kind === 'Acolhimento' ? 'Acolhedor(es) / Responsável' : 'Consolidador(es) / Responsável'} names={form.consolidator || ''} ids={form.consolidator_member_ids || []}
            options={cellMembers} lockedId={isMemberOnly ? me?.id : undefined} onChange={(names, ids) => setForm({ ...form, consolidator: names, consolidator_member_ids: ids })} />
          <MemberPicker label={isLapidacao ? "Princesa(s)" : "Consolidado(s) / Integrado(s)"} names={form.integrated || ''} ids={form.integrated_member_ids || []}
            options={cellMembers} onChange={(names, ids) => setForm({ ...form, integrated: names, integrated_member_ids: ids })} />
          <div>
            <span className="block text-[11px] font-bold text-zinc-400 uppercase mb-1">Foto da consolidação</span>
            {form.photo_url && <img src={form.photo_url} alt="Foto" className="w-full h-36 object-cover rounded-xl mb-2" />}
            <input type="file" accept="image/*" className="text-xs text-zinc-300"
              onChange={async (e) => {
                const file = e.target.files?.[0]; if (!file) return;
                if (file.size > 5 * 1024 * 1024) { alert('Foto até 5MB.'); return; }
                const supabase = getSupabase(); if (!supabase) return;
                const path = `consolidacao-${Date.now()}.${file.name.split('.').pop() || 'jpg'}`;
                const { error } = await supabase.storage.from('site-media').upload(path, file);
                if (error) { alert(error.message); return; }
                const { data } = supabase.storage.from('site-media').getPublicUrl(path);
                setForm({ ...form, photo_url: data.publicUrl });
              }} />
          </div>
          <label className="block text-[11px] font-bold text-zinc-400 uppercase">Data do Acompanhamento
            <input type="date" className={inputCls + ' mt-1'} value={form.record_date || ''} onChange={(e) => setForm({ ...form, record_date: e.target.value })} />
          </label>
          <button onClick={async () => {
            if (!form.integrated?.trim() || !form.cell_id) { alert('Preencha célula e integrado.'); return; }
            if (isMemberOnly && (!me || !(form.consolidator_member_ids || []).includes(me.id))) { alert(form.kind === 'Acolhimento' ? 'Você precisa ser um dos acolhedores.' : 'Você precisa ser um dos consolidadores.'); return; }
            try { await consolidationService.save(form); setForm(null); load(); }
            catch (e) { alert(e instanceof Error ? e.message : 'Erro ao salvar.'); }
          }} className="w-full px-4 py-3 rounded-xl bg-amber-500 text-black text-sm font-black cursor-pointer">Salvar Registro</button>
        </Modal>
      )}

      {agendaForm && (
        <Modal title="Editar Encontro (Agenda)" onClose={() => setAgendaForm(null)}>
          <label className="block text-[11px] font-bold text-zinc-400 uppercase">{integratedLabel}
            <input className={inputCls + ' mt-1'} value={agendaForm.integrated || ''} onChange={(e) => setAgendaForm({ ...agendaForm, integrated: e.target.value })} />
          </label>
          <label className="block text-[11px] font-bold text-zinc-400 uppercase">Acolhedor/Consolidador
            <input className={inputCls + ' mt-1'} value={agendaForm.consolidator || ''} onChange={(e) => setAgendaForm({ ...agendaForm, consolidator: e.target.value })} />
          </label>
          <div className="grid grid-cols-2 gap-3">
            <label className="block text-[11px] font-bold text-zinc-400 uppercase">Etapa
              <input type="number" min={0} max={12} className={inputCls + ' mt-1 text-center'} value={agendaForm.step ?? 0} onChange={(e) => setAgendaForm({ ...agendaForm, step: Number(e.target.value) })} />
            </label>
            <label className="block text-[11px] font-bold text-zinc-400 uppercase">Data
              <input type="date" className={inputCls + ' mt-1'} value={agendaForm.meeting_date || ''} onChange={(e) => setAgendaForm({ ...agendaForm, meeting_date: e.target.value })} />
            </label>
          </div>
          <button onClick={async () => { await consolidationService.saveAgenda(agendaForm); setAgendaForm(null); load(); }}
            className="w-full px-4 py-3 rounded-xl bg-amber-500 text-black text-sm font-black cursor-pointer">Atualizar Agenda</button>
        </Modal>
      )}

      {hist && (
        <Modal title={`Histórico — ${hist.item.integrated}`} onClose={() => setHist(null)}>
          <div className="space-y-2 max-h-[60dvh] overflow-y-auto">
            {hist.rows.map((h) => (
              <div key={h.id} className="bg-zinc-950 border border-zinc-800 rounded-xl p-3">
                <div className="flex justify-between text-[10px] font-black uppercase">
                  <span className={h.action === 'EXCLUSÃO' ? 'text-rose-300' : h.action === 'INSERÇÃO' ? 'text-emerald-300' : 'text-indigo-300'}>{h.action}</span>
                  <span className="text-zinc-500">{new Date(h.created_at).toLocaleString('pt-BR')}</span>
                </div>
                <p className="text-xs text-zinc-300 mt-1">{h.kind} {h.step !== '0' ? `(Etapa ${h.step})` : ''} · Líder: {h.consolidator || '-'} · {h.cell_name}</p>
                <div className="flex justify-between items-center mt-1">
                  <span className="text-[10px] text-indigo-300">Encontro: {fmt(h.event_date || null)}</span>
                  <button onClick={async () => { await consolidationService.removeHistory(h.id); setHist({ ...hist, rows: hist.rows.filter((r) => r.id !== h.id) }); }} className="text-rose-400 cursor-pointer"><Trash2 className="w-3.5 h-3.5" /></button>
                </div>
              </div>
            ))}
            {!hist.rows.length && <p className="text-sm text-zinc-500 text-center py-4">Nenhum histórico encontrado.</p>}
          </div>
        </Modal>
      )}

      {report !== null && (
        <Modal title="Relatório de Consolidação" onClose={() => setReport(null)}>
          <textarea readOnly value={report} className={inputCls + ' h-56 font-mono text-xs'} />
          <div className="flex gap-2">
            <button onClick={async () => { await navigator.clipboard.writeText(report); alert('Lista copiada!'); }}
              className="flex-1 inline-flex items-center justify-center gap-2 px-4 py-3 rounded-xl bg-zinc-800 text-zinc-100 text-sm font-black cursor-pointer"><Copy className="w-4 h-4" /> Copiar</button>
            <button onClick={() => window.open(`https://api.whatsapp.com/send?text=${encodeURIComponent(report)}`, '_blank')}
              className="flex-1 inline-flex items-center justify-center gap-2 px-4 py-3 rounded-xl bg-emerald-600 text-white text-sm font-black cursor-pointer"><Share2 className="w-4 h-4" /> Enviar</button>
          </div>
        </Modal>
      )}
    </div>
  );
};

const Modal: React.FC<{ title: string; onClose: () => void; children: React.ReactNode }> = ({ title, onClose, children }) => (
  <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/80 p-3">
    <div className="w-full max-w-md bg-zinc-900 border border-zinc-700 rounded-3xl p-5 space-y-3 max-h-[92dvh] overflow-y-auto">
      <div className="flex items-center justify-between">
        <h3 className="font-black text-white">{title}</h3>
        <button onClick={onClose} className="text-zinc-400 cursor-pointer"><X className="w-5 h-5" /></button>
      </div>
      {children}
    </div>
  </div>
);


const MemberPicker: React.FC<{ label: string; names: string; ids: number[]; options: { id: number; full_name: string; email: string | null; photo: string | null }[]; lockedId?: number; onChange: (names: string, ids: number[]) => void }> =
({ label, names, ids, options, lockedId, onChange }) => {
  const [query, setQuery] = useState('');
  const results = query.trim().length >= 2
    ? options.filter((m) => m.full_name.toLowerCase().includes(query.toLowerCase()))
    : options;
  const [manual, setManual] = useState('');
  const list = names ? names.split(/\s+e\s+|\s*\/\s*/).map((n) => n.trim()).filter(Boolean) : [];
  const add = (name: string, id?: number) => {
    if (list.some((n) => n.toLowerCase() === name.toLowerCase())) return;
    onChange([...list, name].join(' e '), id ? [...ids, id] : ids);
  };
  const remove = (name: string) => onChange(list.filter((n) => n !== name).join(' e '), ids);
  return (
    <div>
      <span className="block text-[11px] font-bold text-zinc-400 uppercase mb-1">{label}</span>
      <div className="flex flex-wrap gap-1.5 mb-2">
        {list.map((n) => (
          <span key={n} className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-amber-500/15 border border-amber-500/40 text-amber-200 text-xs font-bold">
            {n}
            <button onClick={() => remove(n)} className="cursor-pointer"><X className="w-3 h-3" /></button>
          </span>
        ))}
        {!list.length && <span className="text-[11px] text-zinc-500">Ninguém ainda — escolha um membro da célula ou digite.</span>}
        {!options.length && <span className="text-[11px] text-zinc-500">Sem membros vinculados nesta célula.</span>}
      </div>
      <input className={inputCls} placeholder="Buscar membro da célula..." value={query}
        onChange={(e) => setQuery(e.target.value)} />
      {!!results.length && (
        <div className="mt-1 max-h-40 overflow-y-auto rounded-xl border border-zinc-700 bg-zinc-950">
          {results.map((m) => (
            <button key={m.id} onClick={() => { add(m.full_name, m.id); setQuery(''); }}
              className="flex items-center gap-2.5 w-full text-left px-3 py-2 text-sm text-zinc-200 hover:bg-zinc-800 cursor-pointer">
              <MemberAvatar name={m.full_name} photo={m.photo} size={30} />
              <span>{m.full_name}{m.email ? <span className="text-[11px] text-zinc-500"> · {m.email}</span> : ''}</span>
            </button>
          ))}
        </div>
      )}
      <div className="flex gap-2 mt-2">
        <input className={inputCls} placeholder="Ou digite um nome (sem vínculo)" value={manual} onChange={(e) => setManual(e.target.value)} />
        <button onClick={() => { if (manual.trim()) { add(manual.trim()); setManual(''); } }}
          className="px-3 rounded-xl bg-zinc-800 text-zinc-100 text-xs font-black cursor-pointer">Adicionar</button>
      </div>
    </div>
  );
};
