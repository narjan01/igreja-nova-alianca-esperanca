import React, { useEffect, useMemo, useState } from 'react';
import { AuthUser } from '../types';
import {
  KidsService,
  KidsData,
  KidsChild,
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
} from 'lucide-react';

// Módulo Kids nativo: crianças, turmas por idade, check-in/check-out com
// código de segurança. A RLS filtra o alcance de cada pessoa; responsável
// só vê as próprias crianças.

const inputCls =
  'w-full bg-zinc-900 border border-zinc-700 rounded-xl px-3 py-2 text-sm text-zinc-100 placeholder-zinc-500 focus:outline-none focus:border-amber-500';
const btnPrimary =
  'px-3.5 py-2 rounded-xl bg-amber-500 hover:bg-amber-400 text-zinc-950 text-xs font-bold transition cursor-pointer disabled:opacity-50';
const btnGhost =
  'px-3 py-1.5 rounded-lg bg-zinc-800 hover:bg-zinc-700 text-zinc-300 text-xs font-semibold transition cursor-pointer';

const emptyChild: Partial<KidsChild> = {
  name: '',
  birth_date: '',
  guardian_name: '',
  guardian_phone: '',
  guardian_email: '',
  allergies: '',
  notes: '',
  is_active: true,
};

export const KidsManagement: React.FC<{ currentUser: AuthUser }> = ({ currentUser }) => {
  const [data, setData] = useState<KidsData | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [tab, setTab] = useState<'checkin' | 'criancas' | 'turmas' | 'equipe'>('checkin');
  const [busy, setBusy] = useState(false);
  const [search, setSearch] = useState('');
  const [childForm, setChildForm] = useState<Partial<KidsChild> | null>(null);
  const [classForm, setClassForm] = useState<{ id?: string; name: string; age_min: number; age_max: number; room: string; capacity: string } | null>(null);
  const [teamForm, setTeamForm] = useState({ email: '', name: '' });
  const [lastCode, setLastCode] = useState<{ childName: string; code: string; className?: string } | null>(null);
  const [checkoutCodes, setCheckoutCodes] = useState<Record<string, string>>({});

  const isAdminOrPastor = currentUser.role === 'admin' || currentUser.role === 'pastor';
  const today = new Date().toISOString().slice(0, 10);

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

  const isTeam = useMemo(
    () =>
      isAdminOrPastor ||
      (data?.team || []).some((t) => t.email.toLowerCase() === currentUser.email.toLowerCase()),
    [data, isAdminOrPastor, currentUser.email]
  );

  if (!data) return <p className="text-zinc-400 text-sm py-10 text-center">Carregando Kids…</p>;

  const childById = new Map(data.children.map((c) => [c.id, c]));
  const classById = new Map(data.classes.map((c) => [c.id, c]));
  const todayCheckins = data.checkins.filter((c) => c.service_date === today);
  const present = todayCheckins.filter((c) => !c.checked_out_at);
  const presentChildIds = new Set(present.map((c) => c.child_id));

  const suggestedClass = (child: KidsChild) => {
    const age = ageOf(child.birth_date);
    if (age === null) return undefined;
    return data.classes.find((c) => c.is_active && age >= c.age_min && age <= c.age_max);
  };

  const filteredChildren = data.children.filter(
    (c) =>
      c.name.toLowerCase().includes(search.toLowerCase()) ||
      (c.guardian_name || '').toLowerCase().includes(search.toLowerCase())
  );

  const doCheckIn = async (child: KidsChild) => {
    const cls = suggestedClass(child);
    const code = newSecurityCode();
    const ok = await run(() => KidsService.checkIn(child.id, cls?.id || null, code, currentUser.email));
    if (ok) setLastCode({ childName: child.name, code, className: cls?.name });
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-black text-white flex items-center gap-2">
            <Baby className="w-5 h-5 text-amber-400" /> Kids
          </h2>
          <p className="text-xs text-zinc-400">
            Crianças, turmas e check-in com código de segurança — nativo do site, sem custo de módulo.
          </p>
        </div>
        <div className="flex gap-1.5 flex-wrap">
          {(['checkin', 'criancas', 'turmas', 'equipe'] as const).map((t) => (
            <button
              key={t}
              onClick={() => setTab(t)}
              className={`px-3 py-1.5 rounded-lg text-xs font-bold transition cursor-pointer ${
                tab === t ? 'bg-amber-500 text-zinc-950' : 'bg-zinc-800 text-zinc-400 hover:text-zinc-200'
              }`}
            >
              {t === 'checkin' ? 'Check-in de hoje' : t === 'criancas' ? 'Crianças' : t === 'turmas' ? 'Turmas' : 'Equipe'}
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
                            {child.name}
                            {age !== null && <span className="text-zinc-500 font-normal"> · {age} anos</span>}
                            {cls && <span className="text-amber-300 font-normal"> · {cls.name}</span>}
                          </p>
                          {child.allergies && (
                            <p className="text-[11px] text-red-300 flex items-center gap-1">
                              <AlertTriangle className="w-3 h-3" /> Alergia: {child.allergies}
                            </p>
                          )}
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
              const typed = (checkoutCodes[checkin.id] || '').trim().toUpperCase();
              return (
                <div
                  key={checkin.id}
                  className="flex flex-wrap items-center justify-between gap-2 bg-zinc-900/60 border border-zinc-800 rounded-xl px-3 py-2.5"
                >
                  <div className="min-w-0">
                    <p className="text-sm font-semibold text-zinc-100">
                      {child?.name || 'Criança'}
                      {cls && <span className="text-amber-300 font-normal"> · {cls.name}{cls.room ? ` (${cls.room})` : ''}</span>}
                    </p>
                    <p className="text-[11px] text-zinc-500">
                      entrou às {new Date(checkin.checked_in_at).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })}
                      {child?.guardian_name ? ` · responsável: ${child.guardian_name}` : ''}
                    </p>
                    {child?.allergies && (
                      <p className="text-[11px] text-red-300 flex items-center gap-1">
                        <AlertTriangle className="w-3 h-3" /> Alergia: {child.allergies}
                      </p>
                    )}
                  </div>
                  {isTeam && (
                    <div className="flex items-center gap-2">
                      <input
                        className="w-24 bg-zinc-950 border border-zinc-700 rounded-lg px-2 py-1.5 text-sm text-zinc-100 uppercase placeholder-zinc-600 focus:outline-none focus:border-amber-500"
                        placeholder="Código"
                        maxLength={4}
                        value={checkoutCodes[checkin.id] || ''}
                        onChange={(e) => setCheckoutCodes({ ...checkoutCodes, [checkin.id]: e.target.value })}
                      />
                      <button
                        className={btnPrimary}
                        disabled={busy || typed !== checkin.security_code}
                        title={typed !== checkin.security_code ? 'Digite o código de retirada do responsável' : 'Confirmar retirada'}
                        onClick={() => run(() => KidsService.checkOut(checkin.id, currentUser.email))}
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
            {isTeam && (
              <button className={`${btnPrimary} shrink-0`} onClick={() => setChildForm({ ...emptyChild })}>
                <Plus className="w-4 h-4 inline -mt-0.5" /> Nova criança
              </button>
            )}
          </div>

          {childForm && isTeam && (
            <div className="bg-zinc-900/70 border border-zinc-800 rounded-2xl p-4 space-y-3">
              <div className="grid sm:grid-cols-2 gap-3">
                <input className={inputCls} placeholder="Nome da criança *" value={childForm.name || ''} onChange={(e) => setChildForm({ ...childForm, name: e.target.value })} />
                <label className="text-xs text-zinc-400">
                  Nascimento
                  <input type="date" className={`${inputCls} mt-1`} value={childForm.birth_date || ''} onChange={(e) => setChildForm({ ...childForm, birth_date: e.target.value })} />
                </label>
                <input className={inputCls} placeholder="Responsável" value={childForm.guardian_name || ''} onChange={(e) => setChildForm({ ...childForm, guardian_name: e.target.value })} />
                <input className={inputCls} placeholder="Telefone/WhatsApp do responsável" value={childForm.guardian_phone || ''} onChange={(e) => setChildForm({ ...childForm, guardian_phone: e.target.value })} />
                <input className={inputCls} placeholder="E-mail do responsável (para ver no painel)" value={childForm.guardian_email || ''} onChange={(e) => setChildForm({ ...childForm, guardian_email: e.target.value })} />
                <input className={inputCls} placeholder="Alergias / restrições" value={childForm.allergies || ''} onChange={(e) => setChildForm({ ...childForm, allergies: e.target.value })} />
              </div>
              <textarea className={inputCls} placeholder="Observações (saúde, necessidades, quem pode retirar…)" rows={2} value={childForm.notes || ''} onChange={(e) => setChildForm({ ...childForm, notes: e.target.value })} />
              <div className="flex gap-2">
                <button
                  className={btnPrimary}
                  disabled={busy || !(childForm.name || '').trim()}
                  onClick={async () => {
                    const ok = await run(() => KidsService.saveChild(childForm));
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

          <div className="space-y-2">
            {filteredChildren.map((child) => {
              const age = ageOf(child.birth_date);
              const cls = suggestedClass(child);
              return (
                <div key={child.id} className="bg-zinc-900/60 border border-zinc-800 rounded-xl px-3 py-2.5">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="text-sm font-semibold text-zinc-100">
                        {child.name}
                        {age !== null && <span className="text-zinc-500 font-normal"> · {age} anos</span>}
                        {cls && <span className="text-amber-300 font-normal"> · {cls.name}</span>}
                        {!child.is_active && <span className="text-zinc-500 font-normal"> · inativa</span>}
                      </p>
                      <p className="text-[11px] text-zinc-500">
                        {[child.guardian_name, child.guardian_phone].filter(Boolean).join(' · ') || 'sem responsável cadastrado'}
                      </p>
                      {child.allergies && (
                        <p className="text-[11px] text-red-300 flex items-center gap-1">
                          <AlertTriangle className="w-3 h-3" /> Alergia: {child.allergies}
                        </p>
                      )}
                      {child.notes && <p className="text-[11px] text-zinc-400">{child.notes}</p>}
                    </div>
                    {isTeam && (
                      <div className="flex gap-2 shrink-0">
                        <button className="text-zinc-400 hover:text-amber-300 cursor-pointer" title="Editar" onClick={() => setChildForm({ ...child })}>
                          <Pencil className="w-4 h-4" />
                        </button>
                        <button
                          className="text-zinc-500 hover:text-red-400 cursor-pointer"
                          title="Excluir"
                          disabled={busy}
                          onClick={() => {
                            if (confirm(`Excluir o cadastro de ${child.name}?`)) run(() => KidsService.deleteChild(child.id));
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
          {isTeam && (
            <button
              className={btnPrimary}
              onClick={() => setClassForm({ name: '', age_min: 0, age_max: 11, room: '', capacity: '' })}
            >
              <Plus className="w-4 h-4 inline -mt-0.5" /> Nova turma
            </button>
          )}
          {classForm && isTeam && (
            <div className="bg-zinc-900/70 border border-zinc-800 rounded-2xl p-4 space-y-3">
              <div className="grid sm:grid-cols-2 gap-3">
                <input className={inputCls} placeholder="Nome da turma *" value={classForm.name} onChange={(e) => setClassForm({ ...classForm, name: e.target.value })} />
                <input className={inputCls} placeholder="Sala" value={classForm.room} onChange={(e) => setClassForm({ ...classForm, room: e.target.value })} />
                <label className="text-xs text-zinc-400">
                  Idade mínima
                  <input type="number" min={0} className={`${inputCls} mt-1`} value={classForm.age_min} onChange={(e) => setClassForm({ ...classForm, age_min: Number(e.target.value) })} />
                </label>
                <label className="text-xs text-zinc-400">
                  Idade máxima
                  <input type="number" min={0} className={`${inputCls} mt-1`} value={classForm.age_max} onChange={(e) => setClassForm({ ...classForm, age_max: Number(e.target.value) })} />
                </label>
                <input className={inputCls} placeholder="Capacidade (opcional)" type="number" min={0} value={classForm.capacity} onChange={(e) => setClassForm({ ...classForm, capacity: e.target.value })} />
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
                        room: classForm.room || null,
                        capacity: classForm.capacity ? Number(classForm.capacity) : null,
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
                        {cls.room ? ` · sala ${cls.room}` : ''}
                        {cls.capacity ? ` · capacidade ${cls.capacity}` : ''}
                      </p>
                      <p className="text-xs text-amber-300 mt-1.5 flex items-center gap-1">
                        <Users className="w-3.5 h-3.5" /> {inClass} presente(s) agora
                      </p>
                    </div>
                    {isTeam && (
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
                              room: cls.room || '',
                              capacity: cls.capacity ? String(cls.capacity) : '',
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
        </div>
      )}

      {/* EQUIPE */}
      {tab === 'equipe' && (
        <div className="space-y-4">
          <p className="text-xs text-zinc-400 flex items-start gap-2">
            <ShieldCheck className="w-4 h-4 text-amber-400 shrink-0" />
            A equipe Kids cadastra crianças, faz check-in/check-out e edita turmas. Admin e pastor sempre têm acesso.
            {isAdminOrPastor ? ' Você pode adicionar/remover pessoas abaixo.' : ' Só admin/pastor altera a equipe.'}
          </p>
          {isAdminOrPastor && (
            <div className="flex flex-col sm:flex-row gap-2">
              <input className={inputCls} placeholder="Nome" value={teamForm.name} onChange={(e) => setTeamForm({ ...teamForm, name: e.target.value })} />
              <input className={inputCls} placeholder="E-mail do perfil no painel" value={teamForm.email} onChange={(e) => setTeamForm({ ...teamForm, email: e.target.value })} />
              <button
                className={`${btnPrimary} shrink-0`}
                disabled={busy || !teamForm.email.includes('@')}
                onClick={async () => {
                  const ok = await run(() => KidsService.addTeamMember(teamForm.email, teamForm.name || undefined));
                  if (ok) setTeamForm({ email: '', name: '' });
                }}
              >
                Adicionar
              </button>
            </div>
          )}
          <div className="space-y-2">
            {data.team.map((member) => (
              <div
                key={member.email}
                className="flex items-center justify-between bg-zinc-900/60 border border-zinc-800 rounded-xl px-3 py-2.5"
              >
                <div>
                  <p className="text-sm font-semibold text-zinc-100">{member.name || member.email}</p>
                  {member.name && <p className="text-[11px] text-zinc-500">{member.email}</p>}
                </div>
                {isAdminOrPastor && (
                  <button
                    className="text-zinc-500 hover:text-red-400 cursor-pointer"
                    title="Remover da equipe"
                    disabled={busy}
                    onClick={() => run(() => KidsService.removeTeamMember(member.email))}
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                )}
              </div>
            ))}
            {data.team.length === 0 && <p className="text-sm text-zinc-500">Equipe ainda não definida.</p>}
          </div>
        </div>
      )}
    </div>
  );
};
