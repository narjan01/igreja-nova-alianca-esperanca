import React, { useEffect, useMemo, useState } from 'react';
import { CalendarDays, Search, Mail, MailCheck, MailWarning, Save, Trash2, Plus, UserRound } from 'lucide-react';
import { AuthUser } from '../types';
import {
  SUNDAY_FUNCTIONS,
  ScheduleFunction,
  ServiceSchedule,
  MemberOption,
  searchMembers,
  getSchedules,
  saveScheduleAndNotify,
  deleteSchedule,
  renameService,
  CELL_FUNCTIONS,
  CellOption,
  CellSchedule,
  getCellOptions,
  getCellSchedules,
  saveCellScheduleAndNotify,
  deleteCellSchedule,
} from '../lib/schedulesService';
import { MemberAvatar } from './MemberAvatar';

/** Nome do culto de domingo conforme a semana do mês. */
function sundayServiceName(date: Date): string {
  const names = [
    'Culto de Missões',
    'Culto de Ceia',
    'Culto de Atos de Justiça',
    'Culto da Família',
    'Culto de Celebração',
  ];
  return names[Math.min(Math.ceil(date.getDate() / 7), 5) - 1];
}

function nextSunday(): Date {
  const now = new Date();
  const d = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  let add = (7 - d.getDay()) % 7;
  if (add === 0 && now.getHours() >= 18) add = 7;
  d.setDate(d.getDate() + add);
  return d;
}

function toISODate(d: Date): string {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

interface RowState {
  fn: ScheduleFunction;
  person: MemberOption | null;
  personName: string;
  personEmail: string;
  saved: ServiceSchedule | null;
  saving: boolean;
  message: string | null;
  error: string | null;
}

export const SchedulesManagement: React.FC<{ currentUser: AuthUser }> = ({ currentUser }) => {
  const [serviceDate, setServiceDate] = useState(() => toISODate(nextSunday()));
  const [customName, setCustomName] = useState('');
  const [rows, setRows] = useState<RowState[]>([]);
  const [searchTerm, setSearchTerm] = useState<Record<string, string>>({});
  const [results, setResults] = useState<Record<string, MemberOption[]>>({});
  const [newFunction, setNewFunction] = useState('');
  const [nameNotice, setNameNotice] = useState<string | null>(null);
  const [cellOptions, setCellOptions] = useState<CellOption[]>([]);
  const [cellRows, setCellRows] = useState<Record<string, { cellId: string; saved: CellSchedule | null; saving: boolean; message: string | null; error: string | null }>>({});

  useEffect(() => {
    getCellOptions().then(setCellOptions);
  }, []);

  useEffect(() => {
    let cancelled = false;
    getCellSchedules(serviceDate).then((saved) => {
      if (cancelled) return;
      const next: typeof cellRows = {};
      for (const fn of CELL_FUNCTIONS) {
        const s = saved.find((x) => x.function_key === fn.key) || null;
        next[fn.key] = { cellId: s ? (s.cell_id === 0 ? 'all' : String(s.cell_id)) : '', saved: s, saving: false, message: null, error: null };
      }
      setCellRows(next);
    });
    return () => { cancelled = true; };
  }, [serviceDate]);

  const handleSaveCell = async (fn: ScheduleFunction) => {
    const row = cellRows[fn.key];
    const cell = row?.cellId === 'all'
      ? { id: 0, name: 'Todas as células', category: null }
      : cellOptions.find((c) => String(c.id) === row?.cellId);
    if (!cell) return;
    setCellRows((prev) => ({ ...prev, [fn.key]: { ...prev[fn.key], saving: true, message: null, error: null } }));
    try {
      const { schedule, sent, total } = await saveCellScheduleAndNotify({
        service_date: serviceDate, service_name: serviceName, fn, cell, created_by: currentUser.email,
      });
      setCellRows((prev) => ({
        ...prev,
        [fn.key]: { ...prev[fn.key], saving: false, saved: schedule, message: `Escala salva! E-mail enviado para ${sent} de ${total} pessoas (${cell.name}).` },
      }));
    } catch (err) {
      setCellRows((prev) => ({
        ...prev,
        [fn.key]: { ...prev[fn.key], saving: false, error: err instanceof Error ? err.message : 'Erro ao salvar a escala da célula.' },
      }));
    }
  };

  const handleRemoveCell = async (fn: ScheduleFunction) => {
    const row = cellRows[fn.key];
    if (row?.saved) await deleteCellSchedule(row.saved.id);
    setCellRows((prev) => ({ ...prev, [fn.key]: { cellId: '', saved: null, saving: false, message: null, error: null } }));
  };

  const dateObj = useMemo(() => new Date(`${serviceDate}T12:00:00`), [serviceDate]);
  const isSunday = dateObj.getDay() === 0;
  const serviceName = customName.trim() || (isSunday ? sundayServiceName(dateObj) : 'Culto');

  useEffect(() => {
    let cancelled = false;
    (async () => {
      const saved = await getSchedules(serviceDate);
      if (cancelled) return;
      // Restaura o nome do culto salvo nas escalas da data
      const savedName = saved[0]?.service_name;
      const automatic = isSunday ? sundayServiceName(dateObj) : 'Culto';
      setCustomName(savedName && savedName !== automatic ? savedName : '');
      const byKey = new Map(saved.map((s) => [s.function_key, s]));
      const base: RowState[] = SUNDAY_FUNCTIONS.map((fn) => {
        const s = byKey.get(fn.key) || null;
        return {
          fn,
          person: s?.member_id ? { id: s.member_id, full_name: s.person_name, email: s.person_email } : null,
          personName: s?.person_name || '',
          personEmail: s?.person_email || '',
          saved: s,
          saving: false,
          message: null,
          error: null,
        };
      });
      for (const s of saved) {
        if (!SUNDAY_FUNCTIONS.some((f) => f.key === s.function_key)) {
          base.push({
            fn: { key: s.function_key, label: s.function_label, instructions: s.instructions },
            person: s.member_id ? { id: s.member_id, full_name: s.person_name, email: s.person_email } : null,
            personName: s.person_name,
            personEmail: s.person_email || '',
            saved: s,
            saving: false,
            message: null,
            error: null,
          });
        }
      }
      setRows(base);
    })();
    return () => {
      cancelled = true;
    };
  }, [serviceDate]);

  const updateRow = (key: string, patch: Partial<RowState>) =>
    setRows((prev) => prev.map((r) => (r.fn.key === key ? { ...r, ...patch } : r)));

  const handleSearch = async (key: string, term: string) => {
    setSearchTerm((prev) => ({ ...prev, [key]: term }));
    const found = await searchMembers(term);
    setResults((prev) => ({ ...prev, [key]: found }));
  };

  const pickPerson = (row: RowState, member: MemberOption) => {
    updateRow(row.fn.key, {
      person: member,
      personName: member.full_name,
      personEmail: member.email || '',
      message: null,
      error: member.email ? null : 'Esta pessoa não tem e-mail na base — informe um e-mail para receber a escala.',
    });
    setSearchTerm((prev) => ({ ...prev, [row.fn.key]: '' }));
    setResults((prev) => ({ ...prev, [row.fn.key]: [] }));
  };

  const handleSave = async (row: RowState) => {
    if (!row.personName.trim()) {
      updateRow(row.fn.key, { error: 'Selecione a pessoa escalada.' });
      return;
    }
    updateRow(row.fn.key, { saving: true, message: null, error: null });
    try {
      const { schedule, emailError } = await saveScheduleAndNotify({
        service_date: serviceDate,
        service_name: serviceName,
        function_key: row.fn.key,
        function_label: row.fn.label,
        person_name: row.personName.trim(),
        person_email: row.personEmail.trim() || null,
        member_id: row.person?.id ?? null,
        instructions: row.fn.instructions,
        created_by: currentUser.email ?? null,
      });
      updateRow(row.fn.key, {
        saving: false,
        saved: schedule,
        message: emailError
          ? `Escala salva. E-mail não enviado: ${emailError}`
          : `Escala salva e e-mail enviado para ${schedule.person_email}.`,
        error: null,
      });
    } catch (err) {
      updateRow(row.fn.key, {
        saving: false,
        error: err instanceof Error ? err.message : 'Erro ao salvar a escala.',
      });
    }
  };

  const handleRemove = async (row: RowState) => {
    if (row.saved) await deleteSchedule(row.saved.id);
    updateRow(row.fn.key, {
      person: null,
      personName: '',
      personEmail: '',
      saved: null,
      message: 'Escala removida.',
      error: null,
    });
  };

  const addFunction = () => {
    const label = newFunction.trim();
    if (!label) return;
    const key = label
      .toLowerCase()
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/[^a-z0-9]+/g, '-');
    if (rows.some((r) => r.fn.key === key)) return;
    setRows((prev) => [
      ...prev,
      {
        fn: { key, label, instructions: `Você foi escalado(a) para a função de ${label} neste culto.` },
        person: null,
        personName: '',
        personEmail: '',
        saved: null,
        saving: false,
        message: null,
        error: null,
      },
    ]);
    setNewFunction('');
  };

  return (
    <div className="space-y-6">
      <div className="space-y-1.5">
        <h2 className="text-2xl font-black text-white tracking-tight">Escalas do Culto</h2>
        <p className="text-sm text-zinc-400">
          Defina quem faz o quê em cada culto. Ao salvar, a pessoa recebe um e-mail personalizado
          com a função, as instruções e o convite: contamos com a sua presença.
        </p>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <label className="space-y-1.5">
          <span className="text-xs font-bold text-zinc-400 inline-flex items-center gap-1.5">
            <CalendarDays className="w-3.5 h-3.5" /> Data do culto
          </span>
          <input
            type="date"
            value={serviceDate}
            onChange={(e) => setServiceDate(e.target.value)}
            className="w-full rounded-xl bg-zinc-900 border border-zinc-800 px-3.5 py-2.5 text-sm text-white outline-none focus:border-amber-500/60"
          />
        </label>
        <label className="space-y-1.5">
          <span className="text-xs font-bold text-zinc-400">
            Culto {isSunday && !customName ? `(automático: ${serviceName})` : ''}
          </span>
          <input
            type="text"
            value={customName}
            onChange={(e) => setCustomName(e.target.value)}
            placeholder={isSunday ? sundayServiceName(dateObj) : 'Nome do culto'}
            className="w-full rounded-xl bg-zinc-900 border border-zinc-800 px-3.5 py-2.5 text-sm text-white outline-none focus:border-amber-500/60"
          />
        </label>
      </div>
      <div className="flex flex-wrap items-center gap-3">
        <button
          type="button"
          onClick={async () => {
            try {
              await renameService(serviceDate, serviceName);
              setNameNotice(`Nome do culto salvo: ${serviceName}. Ele fica gravado nas escalas desta data.`);
            } catch (err) {
              setNameNotice(err instanceof Error ? err.message : 'Erro ao salvar o nome do culto.');
            }
          }}
          className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-zinc-800 hover:bg-zinc-700 text-white text-xs font-bold transition"
        >
          <Save className="w-4 h-4 text-amber-400" /> Salvar nome do culto
        </button>
        <span className="text-[11px] text-zinc-500">
          Sem digitar nada, vale o nome automático do domingo. Ao salvar uma função, o nome atual também fica gravado nela.
        </span>
        {nameNotice && <span className="text-[11px] font-semibold text-emerald-400">{nameNotice}</span>}
      </div>

      <div className="space-y-4">
        {rows.map((row) => (
          <div
            key={row.fn.key}
            className="rounded-2xl bg-zinc-900/70 border border-zinc-800 p-4 sm:p-5 space-y-3"
          >
            <div className="flex items-center justify-between gap-3">
              <h3 className="text-base font-black text-white">{row.fn.label}</h3>
              {row.saved && (
                <span
                  className={`inline-flex items-center gap-1.5 text-[11px] font-bold rounded-full px-2.5 py-1 border ${
                    row.saved.email_status === 'enviado'
                      ? 'bg-emerald-500/10 text-emerald-400 border-emerald-500/30'
                      : 'bg-amber-500/10 text-amber-400 border-amber-500/30'
                  }`}
                >
                  {row.saved.email_status === 'enviado' ? (
                    <MailCheck className="w-3.5 h-3.5" />
                  ) : (
                    <MailWarning className="w-3.5 h-3.5" />
                  )}
                  {row.saved.email_status === 'enviado' ? 'E-mail enviado' : `E-mail ${row.saved.email_status}`}
                </span>
              )}
            </div>

            {row.personName ? (
              <div className="flex flex-wrap items-center gap-2">
                <span className="inline-flex items-center gap-2 rounded-full bg-zinc-800 border border-zinc-700 px-3 py-1.5 text-sm font-semibold text-white">
                  <UserRound className="w-4 h-4 text-amber-400" />
                  {row.personName}
                </span>
                <input
                  type="email"
                  value={row.personEmail}
                  onChange={(e) => updateRow(row.fn.key, { personEmail: e.target.value })}
                  placeholder="E-mail da pessoa"
                  className="flex-1 min-w-52 rounded-xl bg-zinc-950 border border-zinc-800 px-3 py-2 text-sm text-white outline-none focus:border-amber-500/60"
                />
              </div>
            ) : (
              <div className="relative">
                <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-zinc-500" />
                <input
                  type="text"
                  value={searchTerm[row.fn.key] || ''}
                  onChange={(e) => handleSearch(row.fn.key, e.target.value)}
                  placeholder="Pesquisar pessoa na base de membros…"
                  className="w-full rounded-xl bg-zinc-950 border border-zinc-800 pl-9 pr-3.5 py-2.5 text-sm text-white outline-none focus:border-amber-500/60"
                />
                {(results[row.fn.key] || []).length > 0 && (
                  <ul className="absolute z-20 left-0 right-0 mt-1.5 rounded-xl bg-zinc-900 border border-zinc-700 shadow-2xl overflow-hidden max-h-64 overflow-y-auto">
                    {results[row.fn.key].map((member) => (
                      <li key={member.id}>
                        <button
                          onClick={() => pickPerson(row, member)}
                          className="w-full text-left px-3.5 py-2.5 hover:bg-zinc-800 transition cursor-pointer"
                        >
                          <span className="flex items-center gap-2.5"><MemberAvatar name={member.full_name} photo={member.photo} size={30} /><span>
                            <span className="block text-sm font-semibold text-white">{member.full_name}</span>
                            <span className="block text-xs text-zinc-400">{member.email || 'sem e-mail na base'}</span>
                          </span></span>
                        </button>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            )}

            <details className="text-xs text-zinc-400">
              <summary className="cursor-pointer font-semibold text-zinc-300">
                Instruções que vão no e-mail
              </summary>
              <p className="whitespace-pre-line leading-relaxed pt-2">{row.fn.instructions}</p>
            </details>

            {row.message && <p className="text-xs font-semibold text-emerald-400">{row.message}</p>}
            {row.error && <p className="text-xs font-semibold text-red-400">{row.error}</p>}

            <div className="flex flex-wrap gap-2">
              <button
                onClick={() => handleSave(row)}
                disabled={row.saving || !row.personName}
                className="inline-flex items-center gap-2 rounded-xl bg-amber-500 hover:bg-amber-400 disabled:opacity-40 text-zinc-950 text-sm font-black px-4 py-2.5 transition cursor-pointer"
              >
                {row.saving ? <Mail className="w-4 h-4 animate-pulse" /> : <Save className="w-4 h-4" />}
                {row.saving ? 'Salvando e enviando…' : 'Salvar e enviar e-mail'}
              </button>
              {row.personName && (
                <button
                  onClick={() => handleRemove(row)}
                  className="inline-flex items-center gap-2 rounded-xl bg-zinc-800 hover:bg-zinc-700 text-zinc-200 text-sm font-semibold px-4 py-2.5 transition cursor-pointer"
                >
                  <Trash2 className="w-4 h-4" /> Remover
                </button>
              )}
            </div>
          </div>
        ))}
      </div>

      <div className="flex gap-2">
        <input
          type="text"
          value={newFunction}
          onChange={(e) => setNewFunction(e.target.value)}
          onKeyDown={(e) => e.key === 'Enter' && addFunction()}
          placeholder="Nova função (ex.: Recepção, Mídia, Intercessão…)"
          className="flex-1 rounded-xl bg-zinc-900 border border-zinc-800 px-3.5 py-2.5 text-sm text-white outline-none focus:border-amber-500/60"
        />
        <button
          onClick={addFunction}
          className="inline-flex items-center gap-2 rounded-xl bg-zinc-800 hover:bg-zinc-700 text-white text-sm font-bold px-4 py-2.5 transition cursor-pointer"
        >
          <Plus className="w-4 h-4" /> Adicionar função
        </button>
      </div>

      <div className="space-y-1.5 pt-4 border-t border-zinc-800">
        <h3 className="text-xl font-black text-white tracking-tight">Escalas das Células</h3>
        <p className="text-sm text-zinc-400">
          Para a mesma data e culto acima, escolha a célula de cada frente. Ao salvar, todos os
          membros da célula com e-mail na base recebem a mensagem personalizada em lote.
        </p>
      </div>

      <div className="space-y-4">
        {CELL_FUNCTIONS.map((fn) => {
          const row = cellRows[fn.key] || { cellId: '', saved: null, saving: false, message: null, error: null };
          return (
            <div key={fn.key} className="rounded-2xl bg-zinc-900/70 border border-zinc-800 p-4 sm:p-5 space-y-3">
              <div className="flex items-center justify-between gap-3">
                <h4 className="text-base font-black text-white">{fn.label}</h4>
                {row.saved && (
                  <span className={`inline-flex items-center gap-1.5 text-[11px] font-bold rounded-full px-2.5 py-1 border ${
                    row.saved.email_status === 'enviado'
                      ? 'bg-emerald-500/10 text-emerald-400 border-emerald-500/30'
                      : 'bg-amber-500/10 text-amber-400 border-amber-500/30'
                  }`}>
                    {row.saved.email_status === 'enviado'
                      ? `E-mail enviado${row.saved.recipients_count ? ` (${row.saved.recipients_count} membros)` : ''}`
                      : 'E-mail pendente'}
                  </span>
                )}
              </div>
              <select
                value={row.cellId}
                onChange={(e) => setCellRows((prev) => ({ ...prev, [fn.key]: { ...row, cellId: e.target.value, message: null, error: null } }))}
                className="w-full rounded-xl bg-zinc-900 border border-zinc-800 px-3.5 py-2.5 text-sm text-white outline-none focus:border-amber-500/60"
              >
                <option value="">Selecionar a célula…</option>
                <option value="all">Todas as células</option>
                {cellOptions.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}{c.category ? ` — ${c.category === 'Adultos' ? 'Rede Ekballo' : c.category}` : ''}
                  </option>
                ))}
              </select>
              <details className="text-xs text-zinc-400">
                <summary className="cursor-pointer font-semibold text-zinc-300">Instruções que vão no e-mail</summary>
                <p className="whitespace-pre-line leading-relaxed pt-2">{fn.instructions}</p>
              </details>
              {row.message && <p className="text-xs font-semibold text-emerald-400">{row.message}</p>}
              {row.error && <p className="text-xs font-semibold text-red-400">{row.error}</p>}
              <div className="flex flex-wrap gap-2">
                <button
                  onClick={() => handleSaveCell(fn)}
                  disabled={row.saving || !row.cellId}
                  className="inline-flex items-center gap-2 rounded-xl bg-amber-500 hover:bg-amber-400 disabled:opacity-40 text-zinc-950 text-sm font-black px-4 py-2.5 transition cursor-pointer"
                >
                  {row.saving ? <Mail className="w-4 h-4 animate-pulse" /> : <Save className="w-4 h-4" />}
                  {row.saving ? 'Salvando e enviando…' : 'Salvar e enviar para a célula'}
                </button>
                {row.saved && (
                  <button
                    onClick={() => handleRemoveCell(fn)}
                    className="inline-flex items-center gap-2 rounded-xl bg-zinc-800 hover:bg-zinc-700 text-zinc-200 text-sm font-semibold px-4 py-2.5 transition cursor-pointer"
                  >
                    <Trash2 className="w-4 h-4" /> Remover
                  </button>
                )}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
};
