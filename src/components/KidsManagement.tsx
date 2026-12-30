import { searchMembers, MemberOption } from '../lib/schedulesService';
import { MemberAvatar } from './MemberAvatar';
import { SkeletonCards } from './Skeleton';
import React, { useEffect, useState } from 'react';
import { AuthUser } from '../types';
import {
  KidsService,
  KidsData,
  KidsChild,
  KidsGuardian,
  KidsFunction,
  ageOf,
  newSecurityCode,
} from '../lib/kidsService';
import {
  Baby,
  Plus,
  Trash2,
  LogIn,
  LogOut,
  AlertTriangle,
  Search,
  ShieldCheck,
  Users,
  Pencil,
  X,
  CalendarDays,
} from 'lucide-react';

// Módulo Kids nativo: crianças, responsáveis (quem pode retirar), turmas
// por idade, check-in/check-out com código de segurança e escala da
// equipe. A RLS filtra o alcance: admin/pastor e cargo 'kids' gerenciam;
// responsável só vê as próprias crianças.

const inputCls =
  'w-full bg-zinc-900 border border-zinc-700 rounded-xl px-3 py-2 text-sm text-zinc-100 placeholder-zinc-500 focus:outline-none focus:border-amber-500';
const btnPrimary =
  'px-3.5 py-2 rounded-xl bg-amber-500 hover:bg-amber-400 text-zinc-950 text-xs font-bold transition cursor-pointer disabled:opacity-50';
const btnGhost =
  'px-3 py-1.5 rounded-lg bg-zinc-800 hover:bg-zinc-700 text-zinc-300 text-xs font-semibold transition cursor-pointer';

const functionLabel: Record<KidsFunction, string> = {
  professor: 'Professor(a)',
  auxiliar: 'Auxiliar',
  recepcao: 'Recepção',
  coordenacao: 'Coordenação',
};

const emptyChild: Partial<KidsChild> = {
  full_name: '',
  birth_date: '',
  allergies: '',
  restrictions: '',
  notes: '',
  class_id: null,
  is_active: true,
};

export const KidsManagement: React.FC<{ currentUser: AuthUser }> = ({ currentUser }) => {
  const [data, setData] = useState<KidsData | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [tab, setTab] = useState<'checkin' | 'criancas' | 'historico' | 'turmas' | 'escala'>(
    currentUser.role === 'admin' || currentUser.role === 'pastor' || currentUser.role === 'kids' || currentUser.isKidsTeam ? 'checkin' : 'criancas',
  );
  const [busy, setBusy] = useState(false);
  const [search, setSearch] = useState('');
  const [historyMonth, setHistoryMonth] = useState('');
  const [historyChild, setHistoryChild] = useState('');
  const [childForm, setChildForm] = useState<Partial<KidsChild> | null>(null);
  const [guardianForm, setGuardianForm] = useState<Partial<KidsGuardian> | null>(null);
  const [classForm, setClassForm] = useState<{
    id?: string;
    name: string;
    age_min: number;
    age_max: number;
    description: string;
  } | null>(null);
  const [personResults, setPersonResults] = useState<MemberOption[]>([]);
  const [guardianResults, setGuardianResults] = useState<MemberOption[]>([]);
  const [scheduleForm, setScheduleForm] = useState<{
    service_date: string;
    service_name: string;
    class_id: string;
    person_name: string;
    person_email: string;
    function_name: KidsFunction;
  } | null>(null);
  const [lastCode, setLastCode] = useState<{ childName: string; code: string; className?: string } | null>(null);
  const [checkout, setCheckout] = useState<Record<string, { code: string; pickedUpBy: string; score: number | null; notes: string }>>({});

  const isAdminOrPastor = currentUser.role === 'admin' || currentUser.role === 'pastor';
  const isTeam = isAdminOrPastor || currentUser.role === 'kids' || Boolean(currentUser.isKidsTeam);
  const todayStr = new Date().toLocaleDateString('en-CA'); // YYYY-MM-DD local

  const load = async () => {
    const { data: loaded, error: err } = await KidsService.loadAll();
    setData(loaded);
    setError(err || null);
  };

  useEffect(() => {
    load();
  }, []);

  const run = async (fn: () => Promise<string | null>) => {
    setBusy(true);
    const err = await fn();
    setBusy(false);
    if (err) {
      setError(err);
      return false;
    }
    setError(null);
    await load();
    return true;
  };

  if (!data) return <SkeletonCards label="Carregando o Kids…" />;

  const childById = new Map(data.children.map((c) => [c.id, c]));
  const classById = new Map(data.classes.map((c) => [c.id, c]));
  const guardiansOf = (childId: string) => data.guardians.filter((g) => g.child_id === childId);
  const todayCheckins = data.checkins.filter(
    (c) => new Date(c.checked_in_at).toLocaleDateString('en-CA') === todayStr
  );
  const present = data.checkins.filter((c) => !c.checked_out_at);
  const presentChildIds = new Set(present.map((c) => c.child_id));

  const suggestedClass = (child: KidsChild) => {
    if (child.class_id && classById.has(child.class_id)) return classById.get(child.class_id);
    const age = ageOf(child.birth_date);
    if (age === null) return undefined;
    return data.classes.find((c) => c.is_active && age >= c.age_min && age <= c.age_max);
  };

  const filteredChildren = data.children.filter((c) => {
    const q = search.toLowerCase();
    return (
      c.full_name.toLowerCase().includes(q) ||
      guardiansOf(c.id).some((g) => g.name.toLowerCase().includes(q))
    );
  });

  const doCheckIn = async (child: KidsChild) => {
    const cls = suggestedClass(child);
    const code = newSecurityCode();
    const ok = await run(() => KidsService.checkIn(child.id, cls?.id || null, code, currentUser.email));
    if (ok) setLastCode({ childName: child.full_name, code, className: cls?.name });
  };

  const allergyLine = (child?: KidsChild) =>
    child?.allergies ? (
      <p className="text-[11px] text-red-300 flex items-center gap-1">
        <AlertTriangle className="w-3 h-3" /> Alergia: {child.allergies}
        {child.restrictions ? ` · Restrições: ${child.restrictions}` : ''}
      </p>
    ) : null;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-black text-white flex items-center gap-2">
            <Baby className="w-5 h-5 text-amber-400" /> Kids
          </h2>
          <p className="text-xs text-zinc-400">
            Crianças, turmas, check-in com código de segurança e escala — nativo do site, sem custo de módulo.
          </p>
        </div>
        <div className="flex gap-1.5 flex-wrap">
          {(isTeam ? (['checkin', 'criancas', 'historico', 'turmas', 'escala'] as const) : (['criancas', 'historico'] as const)).map((t) => (
            <button
              key={t}
              onClick={() => setTab(t)}
              className={`px-3 py-1.5 rounded-lg text-xs font-bold transition cursor-pointer ${
                tab === t ? 'bg-amber-500 text-zinc-950' : 'bg-zinc-800 text-zinc-400 hover:text-zinc-200'
              }`}
            >
              {t === 'checkin' ? 'Check-in de hoje' : t === 'criancas' ? (isTeam ? 'Crianças' : 'Meus filhos') : t === 'historico' ? 'Histórico' : t === 'turmas' ? 'Turmas' : 'Escala'}
            </button>
          ))}
        </div>
      </div>

      {error && (
        <div className="flex items-start gap-2 bg-red-500/10 border border-red-500/30 text-red-300 text-xs rounded-xl px-3 py-2.5">
          <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
          <span>{error}</span>
        </div>
      )}

      {lastCode && (
        <div className="bg-amber-500/10 border border-amber-500/40 rounded-2xl p-4 text-center space-y-1">
          <p className="text-xs text-amber-200">
            Check-in de <strong>{lastCode.childName}</strong>
            {lastCode.className ? ` na turma ${lastCode.className}` : ''}. Código de retirada — mostre ao responsável:
          </p>
          <p className="text-4xl font-black tracking-[0.3em] text-amber-300">{lastCode.code}</p>
          <button className={btnGhost} onClick={() => setLastCode(null)}>
            Fechar
          </button>
        </div>
      )}

      {/* CHECK-IN */}
      {tab === 'checkin' && (
        <div className="space-y-5">
          <div className="grid grid-cols-3 gap-3 text-center">
            <div className="bg-zinc-900/60 border border-zinc-800 rounded-xl py-3">
              <p className="text-xl font-black text-white">{present.length}</p>
              <p className="text-[11px] text-zinc-500">presentes agora</p>
            </div>
            <div className="bg-zinc-900/60 border border-zinc-800 rounded-xl py-3">
              <p className="text-xl font-black text-amber-300">{todayCheckins.length}</p>
              <p className="text-[11px] text-zinc-500">check-ins hoje</p>
            </div>
            <div className="bg-zinc-900/60 border border-zinc-800 rounded-xl py-3">
              <p className="text-xl font-black text-zinc-300">{data.children.filter((c) => c.is_active).length}</p>
              <p className="text-[11px] text-zinc-500">crianças cadastradas</p>
            </div>
          </div>

          {isTeam && (
            <div className="space-y-2">
              <div className="relative">
                <Search className="w-4 h-4 text-zinc-500 absolute left-3 top-2.5" />
                <input
                  className={`${inputCls} pl-9`}
                  placeholder="Buscar criança ou responsável para check-in…"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                />
              </div>
              {search.trim() &&
                filteredChildren
                  .filter((c) => c.is_active && !presentChildIds.has(c.id))
                  .slice(0, 8)
                  .map((child) => {
                    const age = ageOf(child.birth_date);
                    const cls = suggestedClass(child);
                    return (
                      <div
                        key={child.id}
                        className="flex items-center justify-between gap-2 bg-zinc-900/60 border border-zinc-800 rounded-xl px-3 py-2.5"
                      >
                        <div className="min-w-0">
                          <p className="text-sm font-semibold text-zinc-100 truncate">
                            {child.full_name}
                            {age !== null && <span className="text-zinc-500 font-normal"> · {age} anos</span>}
                            {cls && <span className="text-amber-300 font-normal"> · {cls.name}</span>}
                          </p>
                          {allergyLine(child)}
                        </div>
                        <button className={`${btnPrimary} shrink-0`} disabled={busy} onClick={() => doCheckIn(child)}>
                          <LogIn className="w-4 h-4 inline -mt-0.5" /> Check-in
                        </button>
                      </div>
                    );
                  })}
            </div>
          )}

          <div className="space-y-2">
            <h3 className="text-sm font-bold text-zinc-200">Presentes agora</h3>
            {present.map((checkin) => {
              const child = childById.get(checkin.child_id);
              const cls = checkin.class_id ? classById.get(checkin.class_id) : undefined;
              const form = checkout[checkin.id] || { code: '', pickedUpBy: '', score: null, notes: '' };
              const codeOk = form.code.trim().toUpperCase() === checkin.security_code;
              const pickupGuardians = child ? guardiansOf(child.id).filter((g) => g.can_pickup) : [];
              return (
                <div
                  key={checkin.id}
                  className="bg-zinc-900/60 border border-zinc-800 rounded-xl px-3 py-2.5 space-y-2"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="min-w-0">
                      <p className="text-sm font-semibold text-zinc-100">
                        {child?.full_name || 'Criança'}
                        {cls && <span className="text-amber-300 font-normal"> · {cls.name}</span>}
                      </p>
                      <p className="text-[11px] text-zinc-500">
                        entrou às{' '}
                        {new Date(checkin.checked_in_at).toLocaleTimeString('pt-BR', {
                          hour: '2-digit',
                          minute: '2-digit',
                        })}
                        {pickupGuardians.length > 0 &&
                          ` · pode retirar: ${pickupGuardians.map((g) => g.name).join(', ')}`}
                      </p>
                      {allergyLine(child)}
                    </div>
                  </div>
                  {isTeam && (
                    <div className="flex flex-wrap items-center gap-2">
                      <input
                        className="w-24 bg-zinc-950 border border-zinc-700 rounded-lg px-2 py-1.5 text-sm text-zinc-100 uppercase placeholder-zinc-600 focus:outline-none focus:border-amber-500"
                        placeholder="Código"
                        maxLength={4}
                        value={form.code}
                        onChange={(e) => setCheckout({ ...checkout, [checkin.id]: { ...form, code: e.target.value } })}
                      />
                      <input
                        className="flex-1 min-w-36 bg-zinc-950 border border-zinc-700 rounded-lg px-2 py-1.5 text-sm text-zinc-100 placeholder-zinc-600 focus:outline-none focus:border-amber-500"
                        placeholder="Quem retirou (nome)"
                        value={form.pickedUpBy}
                        onChange={(e) =>
                          setCheckout({ ...checkout, [checkin.id]: { ...form, pickedUpBy: e.target.value } })
                        }
                      />
                      <div className="w-full flex flex-wrap items-center gap-2 pt-1">
                        <span className="text-[11px] font-bold text-zinc-400">Comportamento:</span>
                        {[
                          { score: 0, emoji: '😢', label: '0' },
                          { score: 1, emoji: '😕', label: '1' },
                          { score: 2, emoji: '😐', label: '2' },
                          { score: 3, emoji: '🙂', label: '3' },
                          { score: 4, emoji: '😄', label: '4' },
                          { score: 5, emoji: '🤩', label: '5' },
                        ].map((opt) => (
                          <button
                            key={opt.score}
                            type="button"
                            title={`Nota ${opt.score} de 5`}
                            onClick={() => setCheckout({ ...checkout, [checkin.id]: { ...form, score: opt.score } })}
                            className={`text-xl leading-none rounded-lg px-1.5 py-1 border transition ${
                              form.score === opt.score
                                ? 'border-amber-400 bg-amber-500/15 scale-110'
                                : 'border-zinc-800 opacity-50 hover:opacity-100'
                            }`}
                          >
                            {opt.emoji}
                            <span className="block text-[9px] font-bold text-zinc-400">{opt.label}</span>
                          </button>
                        ))}
                        <input
                          className="flex-1 min-w-40 bg-zinc-950 border border-zinc-700 rounded-lg px-2 py-1.5 text-sm text-zinc-100 placeholder-zinc-600 focus:outline-none focus:border-amber-500"
                          placeholder="Observação (opcional)"
                          value={form.notes}
                          onChange={(e) => setCheckout({ ...checkout, [checkin.id]: { ...form, notes: e.target.value } })}
                        />
                      </div>
                      <button
                        className={btnPrimary}
                        disabled={busy || !codeOk}
                        title={!codeOk ? 'Digite o código de retirada do responsável' : 'Confirmar retirada e enviar e-mail ao responsável'}
                        onClick={() =>
                          run(() => KidsService.checkOut(checkin.id, currentUser.email, form.pickedUpBy || undefined, form.score, form.notes || undefined))
                        }
                      >
                        <LogOut className="w-4 h-4 inline -mt-0.5" /> Retirada
                      </button>
                    </div>
                  )}
                </div>
              );
            })}
            {present.length === 0 && <p className="text-sm text-zinc-500">Nenhuma criança presente agora.</p>}
          </div>
        </div>
      )}

      {/* HISTÓRICO */}
      {tab === 'historico' && (() => {
        const months = [...new Set(data.checkins.map((c) => c.checked_in_at.slice(0, 7)))].sort().reverse();
        const filtered = data.checkins.filter((c) =>
          (!historyMonth || c.checked_in_at.startsWith(historyMonth)) &&
          (!historyChild || c.child_id === historyChild),
        );
        const emojis = ['😢', '😕', '😐', '🙂', '😄', '🤩'];
        const monthLabel = (ym: string) =>
          new Date(`${ym}-15T12:00:00`).toLocaleDateString('pt-BR', { month: 'long', year: 'numeric' });
        return (
          <div className="space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <label className="text-xs font-bold text-zinc-400 space-y-1">Mês
                <select className={inputCls} value={historyMonth} onChange={(e) => setHistoryMonth(e.target.value)}>
                  <option value="">Todos os meses</option>
                  {months.map((m) => <option key={m} value={m}>{monthLabel(m)}</option>)}
                </select>
              </label>
              <label className="text-xs font-bold text-zinc-400 space-y-1">Criança
                <select className={inputCls} value={historyChild} onChange={(e) => setHistoryChild(e.target.value)}>
                  <option value="">{isTeam ? 'Todas as crianças' : 'Todas as minhas crianças'}</option>
                  {data.children.map((c) => <option key={c.id} value={c.id}>{c.full_name}</option>)}
                </select>
              </label>
            </div>
            <p className="text-xs text-zinc-500">
              {filtered.length} participação(ões){historyMonth ? ` em ${monthLabel(historyMonth)}` : ''}.
            </p>
            <div className="space-y-2">
              {filtered.map((c) => {
                const child = childById.get(c.child_id);
                const cls = c.class_id ? classById.get(c.class_id) : undefined;
                const inDate = new Date(c.checked_in_at);
                return (
                  <div key={c.id} className="bg-zinc-900/60 border border-zinc-800 rounded-xl px-3.5 py-3 flex flex-wrap items-center gap-x-4 gap-y-1">
                    <div className="min-w-36">
                      <p className="text-sm font-bold text-zinc-100">
                        {inDate.toLocaleDateString('pt-BR', { weekday: 'short', day: '2-digit', month: '2-digit', year: 'numeric' })}
                      </p>
                      <p className="text-[11px] text-zinc-500">
                        entrou {inDate.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })}
                        {c.checked_out_at
                          ? ` · saiu ${new Date(c.checked_out_at).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })}`
                          : ' · ainda na salinha'}
                      </p>
                    </div>
                    <div className="flex-1 min-w-40">
                      <p className="text-sm font-semibold text-zinc-100">
                        {child?.full_name || 'Criança'}
                        {cls && <span className="text-amber-300 font-normal"> · {cls.name}</span>}
                      </p>
                      <p className="text-[11px] text-zinc-500">
                        {c.picked_up_by ? `retirado(a) por ${c.picked_up_by}` : ''}
                        {c.checkout_notes ? ` · “${c.checkout_notes}”` : ''}
                      </p>
                    </div>
                    {c.behavior_score != null && (
                      <span className="text-lg" title={`Comportamento ${c.behavior_score} de 5`}>
                        {emojis[c.behavior_score]} <span className="text-xs font-bold text-zinc-400">{c.behavior_score}/5</span>
                      </span>
                    )}
                  </div>
                );
              })}
              {filtered.length === 0 && (
                <p className="text-sm text-zinc-500">Nenhuma participação encontrada com esses filtros.</p>
              )}
            </div>
          </div>
        );
      })()}

      {/* CRIANÇAS */}
      {tab === 'criancas' && (
        <div className="space-y-4">
          <div className="flex gap-2">
            <div className="relative flex-1">
              <Search className="w-4 h-4 text-zinc-500 absolute left-3 top-2.5" />
              <input
                className={`${inputCls} pl-9`}
                placeholder="Buscar criança ou responsável…"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
              />
            </div>
            <button className={`${btnPrimary} shrink-0`} onClick={() => setChildForm({ ...emptyChild })}>
              <Plus className="w-4 h-4 inline -mt-0.5" /> {isTeam ? 'Nova criança' : 'Cadastrar minha criança'}
            </button>
          </div>

          {childForm && (
            <div className="bg-zinc-900/70 border border-zinc-800 rounded-2xl p-4 space-y-3">
              <div className="grid sm:grid-cols-2 gap-3">
                <input
                  className={inputCls}
                  placeholder="Nome completo da criança *"
                  value={childForm.full_name || ''}
                  onChange={(e) => setChildForm({ ...childForm, full_name: e.target.value })}
                />
                <label className="text-xs text-zinc-400">
                  Nascimento
                  <input
                    type="date"
                    className={`${inputCls} mt-1`}
                    value={childForm.birth_date || ''}
                    onChange={(e) => setChildForm({ ...childForm, birth_date: e.target.value })}
                  />
                </label>
                <select
                  className={inputCls}
                  value={childForm.class_id || ''}
                  onChange={(e) => setChildForm({ ...childForm, class_id: e.target.value || null })}
                >
                  <option value="">Turma automática pela idade</option>
                  {data.classes.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name} ({c.age_min}–{c.age_max} anos)
                    </option>
                  ))}
                </select>
                <input
                  className={inputCls}
                  placeholder="Alergias"
                  value={childForm.allergies || ''}
                  onChange={(e) => setChildForm({ ...childForm, allergies: e.target.value })}
                />
                <input
                  className={inputCls}
                  placeholder="Restrições (alimentares, atividades…)"
                  value={childForm.restrictions || ''}
                  onChange={(e) => setChildForm({ ...childForm, restrictions: e.target.value })}
                />
              </div>
              <textarea
                className={inputCls}
                placeholder="Observações (saúde, necessidades especiais…)"
                rows={2}
                value={childForm.notes || ''}
                onChange={(e) => setChildForm({ ...childForm, notes: e.target.value })}
              />
              <div className="flex gap-2">
                <button
                  className={btnPrimary}
                  disabled={busy || !(childForm.full_name || '').trim()}
                  onClick={async () => {
                    const ok = await run(async () => {
                      if (isTeam || childForm.id) return KidsService.saveChild(childForm);
                      try {
                        const { registerMyChild } = await import('../lib/memberService');
                        await registerMyChild({
                          childName: (childForm.full_name || '').trim(),
                          birthDate: childForm.birth_date || null,
                          allergies: childForm.allergies || null,
                          restrictions: childForm.restrictions || null,
                          notes: childForm.notes || null,
                          guardianName: currentUser.name || currentUser.email,
                          guardianEmail: currentUser.email,
                          guardianPhone: null,
                          relationship: 'Mãe/Pai',
                        });
                        return null;
                      } catch (err) {
                        return err instanceof Error ? err.message : 'Erro ao cadastrar a criança.';
                      }
                    });
                    if (ok) setChildForm(null);
                  }}
                >
                  Salvar criança
                </button>
                <button className={btnGhost} onClick={() => setChildForm(null)}>
                  <X className="w-4 h-4 inline" /> Cancelar
                </button>
              </div>
            </div>
          )}

          {guardianForm && (
            <div className="bg-zinc-900/70 border border-amber-500/30 rounded-2xl p-4 space-y-3">
              <p className="text-xs font-bold text-amber-200">
                Responsável de {childById.get(guardianForm.child_id || '')?.full_name || 'criança'}
              </p>
              <div className="grid sm:grid-cols-2 gap-3">
                <div className="relative">
                  <input
                    className={inputCls}
                    placeholder="Buscar responsável na base pelo nome *"
                    value={guardianForm.name || ''}
                    onChange={async (e) => {
                      const v = e.target.value;
                      setGuardianForm({ ...guardianForm, name: v });
                      setGuardianResults(v.trim().length >= 2 ? await searchMembers(v) : []);
                    }}
                  />
                  {guardianResults.length > 0 && (
                    <div className="absolute z-20 mt-1 w-full rounded-xl bg-zinc-900 border border-zinc-700 shadow-xl overflow-hidden">
                      {guardianResults.map((m) => (
                        <button key={m.id} type="button"
                          className="w-full text-left px-3.5 py-2.5 hover:bg-zinc-800 transition"
                          onClick={() => {
                            setGuardianForm({
                              ...guardianForm,
                              name: m.full_name,
                              email: m.email || guardianForm.email,
                              phone: m.phone || guardianForm.phone,
                            });
                            setGuardianResults([]);
                          }}>
                          <span className="flex items-center gap-2.5"><MemberAvatar name={m.full_name} photo={m.photo} size={30} /><span>
                            <span className="block text-sm font-semibold text-zinc-100">{m.full_name}</span>
                            <span className="block text-[11px] text-zinc-500">{[m.email, m.phone].filter(Boolean).join(' · ')}</span>
                          </span></span>
                        </button>
                      ))}
                    </div>
                  )}
                </div>
                <input
                  className={inputCls}
                  placeholder="Parentesco (mãe, pai, avó…)"
                  value={guardianForm.relationship || ''}
                  onChange={(e) => setGuardianForm({ ...guardianForm, relationship: e.target.value })}
                />
                <input
                  className={inputCls}
                  placeholder="Telefone/WhatsApp"
                  value={guardianForm.phone || ''}
                  onChange={(e) => setGuardianForm({ ...guardianForm, phone: e.target.value })}
                />
                <input
                  className={inputCls}
                  placeholder="E-mail (para ver no painel)"
                  value={guardianForm.email || ''}
                  onChange={(e) => setGuardianForm({ ...guardianForm, email: e.target.value })}
                />
              </div>
              <label className="flex items-center gap-2 text-xs text-zinc-300 cursor-pointer">
                <input
                  type="checkbox"
                  checked={guardianForm.can_pickup ?? true}
                  onChange={(e) => setGuardianForm({ ...guardianForm, can_pickup: e.target.checked })}
                />
                Pode retirar a criança
              </label>
              <div className="flex gap-2">
                <button
                  className={btnPrimary}
                  disabled={busy || !(guardianForm.name || '').trim()}
                  onClick={async () => {
                    const ok = await run(() => KidsService.saveGuardian(guardianForm));
                    if (ok) setGuardianForm(null);
                  }}
                >
                  Salvar responsável
                </button>
                <button className={btnGhost} onClick={() => setGuardianForm(null)}>
                  <X className="w-4 h-4 inline" /> Cancelar
                </button>
              </div>
            </div>
          )}

          <div className="space-y-2">
            {filteredChildren.map((child) => {
              const age = ageOf(child.birth_date);
              const cls = suggestedClass(child);
              const guardians = guardiansOf(child.id);
              return (
                <div key={child.id} className="bg-zinc-900/60 border border-zinc-800 rounded-xl px-3 py-2.5">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="text-sm font-semibold text-zinc-100">
                        {child.full_name}
                        {age !== null && <span className="text-zinc-500 font-normal"> · {age} anos</span>}
                        {cls && <span className="text-amber-300 font-normal"> · {cls.name}</span>}
                        {!child.is_active && <span className="text-zinc-500 font-normal"> · inativa</span>}
                      </p>
                      {allergyLine(child)}
                      {child.notes && <p className="text-[11px] text-zinc-400">{child.notes}</p>}
                      {(() => {
                        const mine = data.checkins
                          .filter((c) => c.child_id === child.id)
                          .sort((a, b) => +new Date(b.checked_in_at) - +new Date(a.checked_in_at))[0];
                        if (!mine) return null;
                        const fmt = (iso: string) => new Date(iso).toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' });
                        const emojis = ['😢', '😕', '😐', '🙂', '😄', '🤩'];
                        return mine.checked_out_at ? (
                          <p className="text-[11px] font-semibold text-zinc-300 mt-1">
                            ✅ Liberado(a) da salinha em {fmt(mine.checked_out_at)}
                            {mine.picked_up_by ? ` · retirado(a) por ${mine.picked_up_by}` : ''}
                            {mine.behavior_score != null ? ` · comportamento ${emojis[mine.behavior_score]} ${mine.behavior_score}/5` : ''}
                          </p>
                        ) : (
                          <p className="text-[11px] font-semibold text-emerald-300 mt-1">
                            🟢 Na salinha desde {fmt(mine.checked_in_at)}
                            {cls ? ` · turma ${cls.name}` : ''}
                          </p>
                        );
                      })()}
                      <div className="mt-1.5 space-y-0.5">
                        {guardians.map((g) => (
                          <p key={g.id} className="text-[11px] text-zinc-400 flex items-center gap-1.5 flex-wrap">
                            <ShieldCheck className={`w-3 h-3 ${g.can_pickup ? 'text-emerald-400' : 'text-zinc-600'}`} />
                            {g.name}
                            {g.relationship ? ` (${g.relationship})` : ''}
                            {g.phone ? ` · ${g.phone}` : ''}
                            {g.can_pickup ? ' · pode retirar' : ' · NÃO pode retirar'}
                            {isTeam && (
                              <>
                                <button
                                  className="text-zinc-500 hover:text-amber-300 cursor-pointer"
                                  title="Editar responsável"
                                  onClick={() => setGuardianForm({ ...g })}
                                >
                                  <Pencil className="w-3 h-3" />
                                </button>
                                <button
                                  className="text-zinc-500 hover:text-red-400 cursor-pointer"
                                  title="Remover responsável"
                                  disabled={busy}
                                  onClick={() => run(() => KidsService.deleteGuardian(g.id))}
                                >
                                  <Trash2 className="w-3 h-3" />
                                </button>
                              </>
                            )}
                          </p>
                        ))}
                        {guardians.length === 0 && (
                          <p className="text-[11px] text-amber-300">Sem responsável cadastrado</p>
                        )}
                      </div>
                    </div>
                    {isTeam && (
                      <div className="flex gap-2 shrink-0">
                        <button
                          className="text-zinc-400 hover:text-amber-300 cursor-pointer"
                          title="Adicionar responsável"
                          onClick={() => setGuardianForm({ child_id: child.id, name: '', can_pickup: true })}
                        >
                          <Plus className="w-4 h-4" />
                        </button>
                        <button
                          className="text-zinc-400 hover:text-amber-300 cursor-pointer"
                          title="Editar criança"
                          onClick={() => setChildForm({ ...child })}
                        >
                          <Pencil className="w-4 h-4" />
                        </button>
                        {isAdminOrPastor && (
                          <button
                            className="text-zinc-500 hover:text-red-400 cursor-pointer"
                            title="Excluir criança"
                            disabled={busy}
                            onClick={() => {
                              if (confirm(`Excluir o cadastro de ${child.full_name}?`))
                                run(() => KidsService.deleteChild(child.id));
                            }}
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        )}
                      </div>
                    )}
                  </div>
                </div>
              );
            })}
            {filteredChildren.length === 0 && (
              <p className="text-sm text-zinc-500">
                {isTeam ? 'Nenhuma criança cadastrada ainda.' : 'Nenhuma criança vinculada ao seu e-mail.'}
              </p>
            )}
          </div>
        </div>
      )}

      {/* TURMAS */}
      {tab === 'turmas' && (
        <div className="space-y-4">
          {isAdminOrPastor && (
            <button
              className={btnPrimary}
              onClick={() => setClassForm({ name: '', age_min: 0, age_max: 11, description: '' })}
            >
              <Plus className="w-4 h-4 inline -mt-0.5" /> Nova turma
            </button>
          )}
          {classForm && isAdminOrPastor && (
            <div className="bg-zinc-900/70 border border-zinc-800 rounded-2xl p-4 space-y-3">
              <div className="grid sm:grid-cols-2 gap-3">
                <input
                  className={inputCls}
                  placeholder="Nome da turma *"
                  value={classForm.name}
                  onChange={(e) => setClassForm({ ...classForm, name: e.target.value })}
                />
                <input
                  className={inputCls}
                  placeholder="Descrição / sala"
                  value={classForm.description}
                  onChange={(e) => setClassForm({ ...classForm, description: e.target.value })}
                />
                <label className="text-xs text-zinc-400">
                  Idade mínima
                  <input
                    type="number"
                    min={0}
                    className={`${inputCls} mt-1`}
                    value={classForm.age_min}
                    onChange={(e) => setClassForm({ ...classForm, age_min: Number(e.target.value) })}
                  />
                </label>
                <label className="text-xs text-zinc-400">
                  Idade máxima
                  <input
                    type="number"
                    min={0}
                    className={`${inputCls} mt-1`}
                    value={classForm.age_max}
                    onChange={(e) => setClassForm({ ...classForm, age_max: Number(e.target.value) })}
                  />
                </label>
              </div>
              <div className="flex gap-2">
                <button
                  className={btnPrimary}
                  disabled={busy || !classForm.name.trim()}
                  onClick={async () => {
                    const ok = await run(() =>
                      KidsService.saveClass({
                        id: classForm.id,
                        name: classForm.name.trim(),
                        age_min: classForm.age_min,
                        age_max: classForm.age_max,
                        description: classForm.description || null,
                      })
                    );
                    if (ok) setClassForm(null);
                  }}
                >
                  Salvar turma
                </button>
                <button className={btnGhost} onClick={() => setClassForm(null)}>
                  <X className="w-4 h-4 inline" /> Cancelar
                </button>
              </div>
            </div>
          )}
          <div className="grid sm:grid-cols-2 gap-3">
            {data.classes.map((cls) => {
              const inClass = present.filter((c) => c.class_id === cls.id).length;
              const enrolled = data.children.filter((c) => suggestedClass(c)?.id === cls.id).length;
              return (
                <div key={cls.id} className="bg-zinc-900/60 border border-zinc-800 rounded-2xl p-4">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <p className="text-sm font-bold text-zinc-100">
                        {cls.name}
                        {!cls.is_active && <span className="text-zinc-500 font-normal"> · inativa</span>}
                      </p>
                      <p className="text-[11px] text-zinc-500 mt-0.5">
                        {cls.age_min}–{cls.age_max} anos
                        {cls.description ? ` · ${cls.description}` : ''}
                      </p>
                      <p className="text-xs text-amber-300 mt-1.5 flex items-center gap-1">
                        <Users className="w-3.5 h-3.5" /> {inClass} presente(s) agora · {enrolled} cadastrada(s)
                      </p>
                    </div>
                    {isAdminOrPastor && (
                      <div className="flex gap-2 shrink-0">
                        <button
                          className="text-zinc-400 hover:text-amber-300 cursor-pointer"
                          title="Editar"
                          onClick={() =>
                            setClassForm({
                              id: cls.id,
                              name: cls.name,
                              age_min: cls.age_min,
                              age_max: cls.age_max,
                              description: cls.description || '',
                            })
                          }
                        >
                          <Pencil className="w-4 h-4" />
                        </button>
                        <button
                          className="text-zinc-500 hover:text-red-400 cursor-pointer"
                          title="Excluir"
                          disabled={busy}
                          onClick={() => {
                            if (confirm(`Excluir a turma ${cls.name}?`)) run(() => KidsService.deleteClass(cls.id));
                          }}
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
          {!isAdminOrPastor && <p className="text-xs text-zinc-600">Turmas são editadas por admin/pastor.</p>}
        </div>
      )}

      {/* ESCALA */}
      {tab === 'escala' && (
        <div className="space-y-4">
          <p className="text-xs text-zinc-400 flex items-start gap-2">
            <ShieldCheck className="w-4 h-4 text-amber-400 shrink-0" />
            Equipe Kids = quem tem o cargo <strong>Kids</strong> no painel (admin/pastor também acessa). A escala
            abaixo organiza professor, auxiliar, recepção e coordenação por culto.
          </p>
          {isAdminOrPastor && (
            <button
              className={btnPrimary}
              onClick={() =>
                setScheduleForm({
                  service_date: todayStr,
                  service_name: 'Culto da Família',
                  class_id: '',
                  person_name: '',
                  person_email: '',
                  function_name: 'professor',
                })
              }
            >
              <Plus className="w-4 h-4 inline -mt-0.5" /> Escalar pessoa
            </button>
          )}
          {scheduleForm && isAdminOrPastor && (
            <div className="bg-zinc-900/70 border border-zinc-800 rounded-2xl p-4 space-y-3">
              <div className="grid sm:grid-cols-2 gap-3">
                <label className="text-xs text-zinc-400">
                  Data
                  <input
                    type="date"
                    className={`${inputCls} mt-1`}
                    value={scheduleForm.service_date}
                    onChange={(e) => setScheduleForm({ ...scheduleForm, service_date: e.target.value })}
                  />
                </label>
                <input
                  className={inputCls}
                  placeholder="Culto (ex.: Culto da Família)"
                  value={scheduleForm.service_name}
                  onChange={(e) => setScheduleForm({ ...scheduleForm, service_name: e.target.value })}
                />
                <div className="relative">
                  <input
                    className={inputCls}
                    placeholder="Buscar pessoa na base pelo nome *"
                    value={scheduleForm.person_name}
                    onChange={async (e) => {
                      const v = e.target.value;
                      setScheduleForm({ ...scheduleForm, person_name: v });
                      setPersonResults(v.trim().length >= 2 ? await searchMembers(v) : []);
                    }}
                  />
                  {personResults.length > 0 && (
                    <div className="absolute z-20 mt-1 w-full rounded-xl bg-zinc-900 border border-zinc-700 shadow-xl overflow-hidden">
                      {personResults.map((m) => (
                        <button key={m.id} type="button"
                          className="w-full text-left px-3.5 py-2.5 hover:bg-zinc-800 transition"
                          onClick={() => {
                            setScheduleForm({ ...scheduleForm, person_name: m.full_name, person_email: m.email || scheduleForm.person_email });
                            setPersonResults([]);
                          }}>
                          <span className="block text-sm font-semibold text-zinc-100">{m.full_name}</span>
                          {m.email && <span className="block text-[11px] text-zinc-500">{m.email}</span>}
                        </button>
                      ))}
                    </div>
                  )}
                </div>
                <input
                  className={inputCls}
                  placeholder="E-mail (opcional)"
                  value={scheduleForm.person_email}
                  onChange={(e) => setScheduleForm({ ...scheduleForm, person_email: e.target.value })}
                />
                <select
                  className={inputCls}
                  value={scheduleForm.function_name}
                  onChange={(e) =>
                    setScheduleForm({ ...scheduleForm, function_name: e.target.value as KidsFunction })
                  }
                >
                  {(Object.keys(functionLabel) as KidsFunction[]).map((f) => (
                    <option key={f} value={f}>
                      {functionLabel[f]}
                    </option>
                  ))}
                </select>
                <select
                  className={inputCls}
                  value={scheduleForm.class_id}
                  onChange={(e) => setScheduleForm({ ...scheduleForm, class_id: e.target.value })}
                >
                  <option value="">Todas as turmas</option>
                  {data.classes.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                    </option>
                  ))}
                </select>
              </div>
              <div className="flex gap-2">
                <button
                  className={btnPrimary}
                  disabled={busy || !scheduleForm.person_name.trim() || !scheduleForm.service_date}
                  onClick={async () => {
                    const ok = await run(() =>
                      KidsService.saveSchedule({
                        service_date: scheduleForm.service_date,
                        service_name: scheduleForm.service_name,
                        class_id: scheduleForm.class_id || null,
                        person_name: scheduleForm.person_name.trim(),
                        person_email: scheduleForm.person_email || null,
                        function_name: scheduleForm.function_name,
                      })
                    );
                    if (ok) setScheduleForm(null);
                  }}
                >
                  Salvar escala
                </button>
                <button className={btnGhost} onClick={() => setScheduleForm(null)}>
                  <X className="w-4 h-4 inline" /> Cancelar
                </button>
              </div>
            </div>
          )}
          <div className="space-y-2">
            {data.schedule
              .filter((s) => s.service_date >= todayStr)
              .map((entry) => (
                <div
                  key={entry.id}
                  className="flex items-center justify-between gap-2 bg-zinc-900/60 border border-zinc-800 rounded-xl px-3 py-2.5"
                >
                  <div className="min-w-0">
                    <p className="text-sm font-semibold text-zinc-100 flex items-center gap-2">
                      <CalendarDays className="w-4 h-4 text-amber-400 shrink-0" />
                      {new Date(entry.service_date + 'T12:00:00').toLocaleDateString('pt-BR')} · {entry.service_name}
                    </p>
                    <p className="text-[11px] text-zinc-500">
                      {entry.person_name} · {functionLabel[entry.function_name]}
                      {entry.class_id && classById.has(entry.class_id)
                        ? ` · ${classById.get(entry.class_id)?.name}`
                        : ' · todas as turmas'}
                    </p>
                  </div>
                  {isAdminOrPastor && (
                    <button
                      className="text-zinc-500 hover:text-red-400 cursor-pointer shrink-0"
                      title="Remover da escala"
                      disabled={busy}
                      onClick={() => run(() => KidsService.deleteSchedule(entry.id))}
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  )}
                </div>
              ))}
            {data.schedule.filter((s) => s.service_date >= todayStr).length === 0 && (
              <p className="text-sm text-zinc-500">Nenhuma escala futura cadastrada.</p>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
