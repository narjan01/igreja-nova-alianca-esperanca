import React, { useEffect, useState } from 'react';
import { Home, Users, Route, Baby, Plus, MapPin, Crown } from 'lucide-react';
import { AuthUser } from '../types';
import { MyCell, MyChild, getMyCells, getMyChildren, registerMyChild, getMyTrailsSummary } from '../lib/memberService';
import { MemberSignupForm } from './SignupForms';
import { CellReports } from './CellReports';
import { getSupabase } from '../lib/supabase';

const inputCls = 'w-full rounded-xl bg-zinc-900 border border-zinc-800 px-3.5 py-2.5 text-sm text-white outline-none focus:border-amber-500/60';

export const MemberHome: React.FC<{
  currentUser: AuthUser;
  onOpenModule: (module: 'trilhas' | 'kids') => void;
}> = ({ currentUser, onOpenModule }) => {
  const [cells, setCells] = useState<MyCell[]>([]);
  const [children, setChildren] = useState<MyChild[]>([]);
  const [trails, setTrails] = useState<{ trailName: string; done: number; total: number }[]>([]);
  const [loading, setLoading] = useState(true);
  const [notice, setNotice] = useState<string | null>(null);
  const [showChildForm, setShowChildForm] = useState(false);
  const [showMemberForm, setShowMemberForm] = useState(false);
  const isVisitor = currentUser.role === 'visitor';
  const [childForm, setChildForm] = useState({
    name: '', birthDate: '', allergies: '', restrictions: '', notes: '',
    relationship: 'Mãe/Pai', phone: '',
  });

  const load = async () => {
    const [c, k, t] = await Promise.all([
      getMyCells(currentUser.email),
      getMyChildren(currentUser.email),
      getMyTrailsSummary(currentUser.email),
    ]);
    setCells(c);
    setChildren(k);
    setTrails(t);
    setLoading(false);
  };
  useEffect(() => {
    load();
    // Finaliza cadastro confirmado por e-mail e exporta para a inChurch, se pendente
    getSupabase()?.functions.invoke('public-signup', { body: { action: 'complete' } }).catch(() => {});
  }, []);

  const handleRegisterChild = async () => {
    if (!childForm.name.trim()) {
      setNotice('Informe o nome da criança.');
      return;
    }
    try {
      await registerMyChild({
        childName: childForm.name.trim(),
        birthDate: childForm.birthDate || null,
        allergies: childForm.allergies.trim() || null,
        restrictions: childForm.restrictions.trim() || null,
        notes: childForm.notes.trim() || null,
        guardianName: currentUser.name || currentUser.email,
        guardianEmail: currentUser.email,
        guardianPhone: childForm.phone.trim() || null,
        relationship: childForm.relationship,
      });
      setNotice(`${childForm.name.trim()} cadastrada(o) no Kids! A equipe já enxerga no check-in.`);
      setChildForm({ name: '', birthDate: '', allergies: '', restrictions: '', notes: '', relationship: 'Mãe/Pai', phone: '' });
      setShowChildForm(false);
      await load();
    } catch (err) {
      setNotice(err instanceof Error ? err.message : 'Erro ao cadastrar a criança.');
    }
  };

  return (
    <div className="space-y-6">
      <div className="space-y-1.5">
        <h2 className="text-2xl font-black text-white tracking-tight flex items-center gap-2">
          <Home className="w-6 h-6 text-amber-400" /> Minha Área
        </h2>
        <p className="text-sm text-zinc-400">
          Olá, {(currentUser.name || '').split(' ')[0] || 'irmão(ã)'}! Sua célula, suas trilhas e seus filhos no Kids, num lugar só.
        </p>
      </div>

      {notice && <p className="text-xs font-semibold text-emerald-400">{notice}</p>}
      {loading && <p className="text-sm text-zinc-400">Carregando sua área…</p>}

      {isVisitor && (
        <section className="rounded-2xl bg-blue-600/10 border border-blue-500/30 p-4 sm:p-5 space-y-3">
          <h3 className="text-base font-black text-white">Quer fazer parte da família?</h3>
          <p className="text-sm text-zinc-400">
            Como visitante você acompanha suas crianças no Kids. Ao se tornar membro, você entra para uma célula,
            acessa as trilhas e faz parte oficialmente da Nova Aliança Esperança.
          </p>
          {!showMemberForm ? (
            <button onClick={() => setShowMemberForm(true)}
              className="rounded-xl bg-blue-600 hover:bg-blue-500 text-white text-sm font-black px-4 py-2.5">
              Me tornar membro
            </button>
          ) : (
            <MemberSignupForm
              onBack={() => setShowMemberForm(false)}
              prefill={{ name: currentUser.name, email: currentUser.email, passwordless: true }}
            />
          )}
        </section>
      )}

      {/* MINHA CÉLULA */}
      {!isVisitor && (<>
      <section className="space-y-3">
        <h3 className="text-base font-black text-white flex items-center gap-2">
          <Users className="w-5 h-5 text-sky-400" /> Minha célula
        </h3>
        {!loading && cells.length === 0 && (
          <p className="text-sm text-zinc-500 rounded-2xl bg-zinc-900/70 border border-zinc-800 p-4">
            Você ainda não aparece na lista de nenhuma célula. Fale com a liderança para ser incluído(a) — assim que entrar, os colegas aparecem aqui.
          </p>
        )}
        {cells.map((cell) => (
          <div key={cell.id} className="rounded-2xl bg-zinc-900/70 border border-zinc-800 p-4 sm:p-5 space-y-3">
            <div>
              <p className="text-lg font-black text-white">
                Célula {cell.name}
                {cell.category && <span className="text-xs text-zinc-500 font-semibold"> · {cell.category === 'Adultos' ? 'Rede Ekballo' : cell.category}</span>}
              </p>
              {cell.leaders.length > 0 && (
                <p className="text-xs text-zinc-400 flex items-center gap-1 mt-0.5">
                  <Crown className="w-3.5 h-3.5 text-amber-400" /> Liderança: {cell.leaders.map((l) => l.name).join(' e ')}
                </p>
              )}
              {(cell.meeting_day || cell.address) && (
                <p className="text-xs text-zinc-400 flex items-center gap-1 mt-0.5">
                  <MapPin className="w-3.5 h-3.5 text-zinc-500" />
                  {[cell.meeting_day, cell.meeting_time, cell.address].filter(Boolean).join(' · ')}
                </p>
              )}
            </div>
            <div className="flex flex-wrap gap-1.5">
              {cell.roster.map((r, i) => (
                <span key={i} className={`text-xs font-semibold rounded-full px-3 py-1.5 border ${
                  r.role === 'leader'
                    ? 'bg-amber-500/10 text-amber-300 border-amber-500/30'
                    : 'bg-zinc-800 text-zinc-200 border-zinc-700'
                }`}>
                  {r.display_name}{r.role === 'leader' ? ' · líder' : ''}
                </span>
              ))}
              {cell.roster.length === 0 && <span className="text-xs text-zinc-500">Lista de membros ainda não cadastrada.</span>}
            </div>
            {cell.isLeader && <p className="text-[11px] font-bold text-amber-300">Você lidera esta célula — gerencie e lance os relatórios abaixo.</p>}
          </div>
        ))}
        {cells.map((cell) => (
          <CellReports key={`reports-${cell.id}`} cell={cell} userEmail={currentUser.email} />
        ))}
      </section>

      {/* MINHAS TRILHAS */}
      <section className="space-y-3">
        <h3 className="text-base font-black text-white flex items-center gap-2">
          <Route className="w-5 h-5 text-violet-400" /> Minhas trilhas
        </h3>
        <div className="rounded-2xl bg-zinc-900/70 border border-zinc-800 p-4 sm:p-5 space-y-3">
          {trails.length === 0 && (
            <p className="text-sm text-zinc-500">Você ainda não está em nenhuma trilha. Veja o catálogo e comece a sua jornada!</p>
          )}
          {trails.map((t, i) => (
            <div key={i}>
              <div className="flex justify-between text-sm">
                <span className="text-zinc-200 font-semibold">{t.trailName}</span>
                <span className="text-zinc-400">{t.done} de {t.total} passos</span>
              </div>
              <div className="h-2 rounded-full bg-zinc-800 mt-1.5 overflow-hidden">
                <div className="h-full bg-violet-500 rounded-full" style={{ width: `${t.total ? Math.round((t.done / t.total) * 100) : 0}%` }} />
              </div>
            </div>
          ))}
          <button onClick={() => onOpenModule('trilhas')}
            className="inline-flex items-center gap-2 rounded-xl bg-violet-600 hover:bg-violet-500 text-white text-sm font-black px-4 py-2.5">
            <Route className="w-4 h-4" /> Abrir minhas trilhas
          </button>
        </div>
      </section>

      </>)}

      {/* MEUS FILHOS / KIDS */}
      <section className="space-y-3">
        <h3 className="text-base font-black text-white flex items-center gap-2">
          <Baby className="w-5 h-5 text-amber-400" /> Meus filhos no Kids
        </h3>
        <div className="rounded-2xl bg-zinc-900/70 border border-zinc-800 p-4 sm:p-5 space-y-3">
          {children.length === 0 && (
            <p className="text-sm text-zinc-500">Nenhuma criança cadastrada em seu nome ainda. Cadastre abaixo para agilizar o check-in no culto.</p>
          )}
          {children.map((c) => (
            <div key={c.id} className="flex items-center gap-3 rounded-xl bg-zinc-950/60 border border-zinc-800 px-4 py-3">
              <Baby className="w-5 h-5 text-amber-400 shrink-0" />
              <div className="min-w-0">
                <p className="text-sm font-bold text-white truncate">{c.full_name}</p>
                <p className="text-[11px] text-zinc-500">
                  {c.birth_date ? `Nascimento ${new Date(`${c.birth_date}T12:00:00`).toLocaleDateString('pt-BR')}` : 'Sem data de nascimento'}
                  {c.allergies ? ` · Alergia: ${c.allergies}` : ''}
                </p>
              </div>
            </div>
          ))}

          {!showChildForm ? (
            <button onClick={() => setShowChildForm(true)}
              className="inline-flex items-center gap-2 rounded-xl bg-amber-500 hover:bg-amber-400 text-zinc-950 text-sm font-black px-4 py-2.5">
              <Plus className="w-4 h-4" /> Cadastrar minha criança
            </button>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
              <input placeholder="Nome completo da criança" value={childForm.name}
                onChange={(e) => setChildForm({ ...childForm, name: e.target.value })} className={inputCls} />
              <label className="text-[11px] text-zinc-500 space-y-1">Data de nascimento
                <input type="date" value={childForm.birthDate}
                  onChange={(e) => setChildForm({ ...childForm, birthDate: e.target.value })} className={inputCls} />
              </label>
              <input placeholder="Alergias (se houver)" value={childForm.allergies}
                onChange={(e) => setChildForm({ ...childForm, allergies: e.target.value })} className={inputCls} />
              <input placeholder="Restrições / cuidados especiais" value={childForm.restrictions}
                onChange={(e) => setChildForm({ ...childForm, restrictions: e.target.value })} className={inputCls} />
              <select value={childForm.relationship}
                onChange={(e) => setChildForm({ ...childForm, relationship: e.target.value })} className={inputCls}>
                {['Mãe/Pai', 'Avó/Avô', 'Tia/Tio', 'Responsável'].map((r) => <option key={r} value={r}>{r}</option>)}
              </select>
              <input placeholder="Seu WhatsApp" value={childForm.phone}
                onChange={(e) => setChildForm({ ...childForm, phone: e.target.value })} className={inputCls} />
              <input placeholder="Observações (opcional)" value={childForm.notes}
                onChange={(e) => setChildForm({ ...childForm, notes: e.target.value })} className={`${inputCls} sm:col-span-2`} />
              <div className="flex gap-2 sm:col-span-2">
                <button onClick={handleRegisterChild}
                  className="rounded-xl bg-amber-500 hover:bg-amber-400 text-zinc-950 text-sm font-black px-4 py-2.5">
                  Salvar criança
                </button>
                <button onClick={() => setShowChildForm(false)}
                  className="rounded-xl bg-zinc-800 text-zinc-200 text-sm font-bold px-4 py-2.5">
                  Cancelar
                </button>
              </div>
              <p className="text-[11px] text-zinc-500 sm:col-span-2">
                Você entra como responsável autorizado a retirar a criança. A equipe Kids vê o cadastro no check-in.
              </p>
            </div>
          )}
        </div>
      </section>
    </div>
  );
};
