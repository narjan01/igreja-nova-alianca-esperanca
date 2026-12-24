import React, { useEffect, useMemo, useState } from 'react';
import { CalendarDays, ChevronLeft, ChevronRight, ClipboardCheck } from 'lucide-react';
import { CellReport, MyCell, getCellReports, saveCellReport } from '../lib/memberService';

const inputCls = 'w-full rounded-xl bg-zinc-950 border border-zinc-800 px-3.5 py-2.5 text-sm text-white outline-none focus:border-emerald-500/60';
const WEEKDAY_PT: Record<string, number> = {
  domingo: 0, segunda: 1, 'segunda-feira': 1, terça: 2, terca: 2, 'terça-feira': 2,
  quarta: 3, 'quarta-feira': 3, quinta: 4, 'quinta-feira': 4, sexta: 5, 'sexta-feira': 5,
  sábado: 6, sabado: 6,
};
const iso = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

export const CellReports: React.FC<{ cell: MyCell; userEmail: string }> = ({ cell, userEmail }) => {
  const [reports, setReports] = useState<CellReport[]>([]);
  const [cursor, setCursor] = useState(() => { const n = new Date(); return new Date(n.getFullYear(), n.getMonth(), 1); });
  const [selected, setSelected] = useState<string | null>(null);
  const [present, setPresent] = useState<string[]>([]);
  const [visitors, setVisitors] = useState('0');
  const [visitorNames, setVisitorNames] = useState('');
  const [amount, setAmount] = useState('');
  const [notes, setNotes] = useState('');
  const [busy, setBusy] = useState(false);
  const [reportDate, setReportDate] = useState('');
  const [notice, setNotice] = useState<string | null>(null);

  const load = async () => setReports(await getCellReports(cell.id));
  useEffect(() => { load(); }, [cell.id]);

  const meetingWeekdays = useMemo(() => {
    const days = cell.weekdays.map((w) => WEEKDAY_PT[String(w).toLowerCase().trim()]).filter((d) => d !== undefined);
    return new Set(days.length ? days : [6]);
  }, [cell.weekdays]);

  const byDate = useMemo(() => new Map(reports.map((r) => [r.report_date, r])), [reports]);
  const todayIso = iso(new Date());
  const year = cursor.getFullYear(); const month = cursor.getMonth();
  const firstDow = new Date(year, month, 1).getDay();
  const totalDays = new Date(year, month + 1, 0).getDate();
  const cells: (Date | null)[] = [
    ...Array.from({ length: firstDow }, () => null),
    ...Array.from({ length: totalDays }, (_, i) => new Date(year, month, i + 1)),
  ];
  const monthLabel = cursor.toLocaleDateString('pt-BR', { month: 'long', year: 'numeric' });
  const doneCount = cells.filter((d) => d && byDate.has(iso(d))).length;

  const openDay = (dateIso: string) => {
    setSelected(dateIso); setReportDate(dateIso); setNotice(null);
    const r = byDate.get(dateIso);
    setPresent(r?.present_names || []);
    setVisitors(String(r?.visitors_count || 0));
    setVisitorNames(r?.visitors_names || '');
    setAmount(r?.amount != null ? String(r.amount).replace('.', ',') : '');
    setNotes(r?.notes || '');
  };

  const save = async () => {
    if (!selected) return;
    setBusy(true); setNotice(null);
    try {
      await saveCellReport({
        cellId: cell.id,
        reportDate: reportDate || selected,
        presentNames: present,
        visitorsCount: Math.max(0, parseInt(visitors, 10) || 0),
        visitorsNames: visitorNames.trim() || null,
        amount: amount.trim() ? parseFloat(amount.replace(/\./g, '').replace(',', '.')) : null,
        notes: notes.trim() || null,
        createdBy: userEmail,
      });
      await load();
      setNotice('Relatório salvo! O dia ficou verde no calendário. ✅');
    } catch (err) {
      setNotice(err instanceof Error ? err.message : 'Erro ao salvar o relatório.');
    } finally { setBusy(false); }
  };

  const togglePresent = (name: string) =>
    setPresent((prev) => (prev.includes(name) ? prev.filter((n) => n !== name) : [...prev, name]));

  return (
    <div className="rounded-2xl bg-zinc-900/70 border border-zinc-800 p-4 sm:p-5 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h4 className="text-sm font-black text-white flex items-center gap-2">
          <CalendarDays className="w-4 h-4 text-emerald-400" /> Relatórios da célula {cell.name}
        </h4>
        <div className="flex items-center gap-1">
          <button aria-label="Mês anterior" onClick={() => setCursor(new Date(year, month - 1, 1))}
            className="p-2 rounded-lg bg-zinc-800 text-zinc-300 hover:text-white"><ChevronLeft className="w-4 h-4" /></button>
          <span className="text-xs font-bold text-zinc-200 capitalize min-w-32 text-center">{monthLabel}</span>
          <button aria-label="Próximo mês" onClick={() => setCursor(new Date(year, month + 1, 1))}
            className="p-2 rounded-lg bg-zinc-800 text-zinc-300 hover:text-white"><ChevronRight className="w-4 h-4" /></button>
        </div>
      </div>

      <p className="text-xs text-zinc-400">
        <span className="text-emerald-400 font-bold">● Verde</span> feito ·{' '}
        <span className="text-red-400 font-bold">● Vermelho</span> pendente no inChurch
        {doneCount > 0 ? ` · ${doneCount} feito(s) neste mês` : ''}
        {cell.isLeader ? ' · Toque num dia para lançar.' : ''}
      </p>

      <div className="grid grid-cols-7 gap-1 text-center">
        {['D', 'S', 'T', 'Q', 'Q', 'S', 'S'].map((d, i) => (
          <span key={i} className="text-[10px] font-bold text-zinc-500 py-1">{d}</span>
        ))}
        {cells.map((d, i) => {
          if (!d) return <span key={i} />;
          const dateIso = iso(d);
          const isMeeting = meetingWeekdays.has(d.getDay());
          const status = (byDate.get(dateIso)?.status || '').toLowerCase();
          const noMeeting = status === 'sem_reuniao' || status === 'cancelado';
          const done = byDate.has(dateIso) && !['pendente', 'atrasado', 'cancelado', 'sem_reuniao'].includes(status || 'preenchido');
          const pending = ['pendente', 'atrasado'].includes((byDate.get(dateIso)?.status || '').toLowerCase());
          const isToday = dateIso === todayIso;
          const clickable = cell.isLeader && dateIso <= todayIso;
          return (
            <button key={i} disabled={!clickable} onClick={() => openDay(dateIso)}
              title={done ? 'Relatório lançado' : pending ? 'Pendente no inChurch' : noMeeting ? 'Não teve reunião' : isMeeting ? 'Dia de reunião — toque para lançar' : ''}
              className={`aspect-square rounded-lg text-xs font-bold flex items-center justify-center transition
                ${done ? 'bg-emerald-600 text-white' : pending ? 'bg-red-600/80 text-white' : noMeeting ? 'bg-zinc-800 text-zinc-500 line-through' : isMeeting ? 'bg-zinc-800 text-zinc-200' : 'text-zinc-600'}
                ${isToday ? 'ring-2 ring-amber-400' : ''} ${selected === dateIso ? 'ring-2 ring-white' : ''}
                ${clickable ? 'cursor-pointer hover:brightness-125' : 'cursor-default'}`}>
              {d.getDate()}
            </button>
          );
        })}
      </div>

      {selected && cell.isLeader && (
        <div className="rounded-xl bg-zinc-950/60 border border-zinc-800 p-4 space-y-3">
          <p className="text-sm font-black text-white flex items-center gap-2">
            <ClipboardCheck className="w-4 h-4 text-emerald-400" />
            Relatório de {new Date(`${selected}T12:00:00`).toLocaleDateString('pt-BR', { weekday: 'long', day: '2-digit', month: '2-digit', year: 'numeric' })}
          </p>
          <div>
            <p className="text-xs font-bold text-zinc-400 mb-2">Quem estava presente? Toque nos nomes ({present.length} presente(s))</p>
            <div className="flex flex-wrap gap-1.5">
              {cell.roster.map((r, i) => (
                <button key={i} onClick={() => togglePresent(r.display_name)}
                  className={`text-xs font-semibold rounded-full px-3 py-2 border transition ${
                    present.includes(r.display_name)
                      ? 'bg-emerald-600 text-white border-emerald-500'
                      : 'bg-zinc-800 text-zinc-300 border-zinc-700'}`}>
                  {present.includes(r.display_name) ? '✓ ' : ''}{r.display_name}
                </button>
              ))}
              {cell.roster.length === 0 && <span className="text-xs text-zinc-500">Lista de membros ainda vazia — a presença entra pela sincronização com a inChurch.</span>}
            </div>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <label className="text-xs font-bold text-zinc-400 space-y-1">Visitantes (quantidade)
              <input type="number" min="0" inputMode="numeric" value={visitors}
                onChange={(e) => setVisitors(e.target.value)} className={inputCls} />
            </label>
            <label className="text-xs font-bold text-zinc-400 space-y-1 sm:col-span-2">Nomes dos visitantes (opcional)
              <input placeholder="Ex.: Maria, João" value={visitorNames}
                onChange={(e) => setVisitorNames(e.target.value)} className={inputCls} />
            </label>
            <label className="text-xs font-bold text-zinc-400 space-y-1">Valor arrecadado R$ (opcional)
              <input inputMode="decimal" placeholder="0,00" value={amount}
                onChange={(e) => setAmount(e.target.value)} className={inputCls} />
            </label>
            <label className="text-xs font-bold text-zinc-400 space-y-1 sm:col-span-2">Observações (opcional)
              <input placeholder="Como foi o encontro?" value={notes}
                onChange={(e) => setNotes(e.target.value)} className={inputCls} />
            </label>
          </div>
          {notice && <p className="text-xs font-semibold text-emerald-400">{notice}</p>}
          <label className="text-xs font-bold text-zinc-400 space-y-1 block">Data da reunião (pode alterar se foi em outro dia)
            <input type="date" value={reportDate} max={todayIso}
              onChange={(e) => setReportDate(e.target.value)} className={inputCls} />
          </label>
          <div className="flex flex-wrap gap-2">
            <button disabled={busy} onClick={async () => {
                setBusy(true); setNotice(null);
                try {
                  await saveCellReport({
                    cellId: cell.id, reportDate: reportDate || selected, presentNames: [],
                    visitorsCount: 0, visitorsNames: null, amount: null,
                    notes: notes.trim() || 'Não teve reunião nesta semana.',
                    createdBy: userEmail, status: 'sem_reuniao',
                  });
                  await load();
                  setNotice('Marcado: não teve reunião nesta semana.');
                } catch (err) {
                  setNotice(err instanceof Error ? err.message : 'Erro ao marcar.');
                } finally { setBusy(false); }
              }}
              className="rounded-xl bg-zinc-800 hover:bg-zinc-700 disabled:opacity-50 text-zinc-200 text-sm font-bold px-4 py-2.5">
              Não teve reunião esta semana
            </button>
            <button disabled={busy} onClick={save}
              className="rounded-xl bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 text-white text-sm font-black px-4 py-2.5">
              {busy ? 'Salvando…' : 'Salvar relatório'}
            </button>
            <button onClick={() => setSelected(null)} className="rounded-xl bg-zinc-800 text-zinc-200 text-sm font-bold px-4 py-2.5">
              Fechar
            </button>
          </div>
        </div>
      )}
      {selected && !cell.isLeader && byDate.get(selected) && (
        <p className="text-xs text-zinc-400">
          {byDate.get(selected)!.present_names.length} presente(s) · {byDate.get(selected)!.visitors_count} visitante(s)
          {byDate.get(selected)!.notes ? ` · ${byDate.get(selected)!.notes}` : ''}
        </p>
      )}
    </div>
  );
};
