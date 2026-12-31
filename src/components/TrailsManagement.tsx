import { SkeletonCards } from './Skeleton';
import React, { useEffect, useMemo, useState } from 'react';
import { AuthUser } from '../types';
import {
  TrailsService,
  TrailsData,
  Trail,
  TrailContentType,
} from '../lib/trailsService';
import {
  Route,
  Plus,
  Trash2,
  Users,
  CheckCircle2,
  Circle,
  Lock,
  ListOrdered,
  Shuffle,
  ExternalLink,
  PlayCircle,
  FileText,
  Link2,
  Download,
  Sparkles,
  AlertTriangle,
  X,
} from 'lucide-react';

// Trilhas (jornadas) nativas: Trilha -> Etapas -> Passos, equipe de
// acompanhamento, participantes e progresso. A RLS decide o alcance de
// cada pessoa; aqui só mostramos o que o banco entregou.

const contentIcon: Record<TrailContentType, React.ReactNode> = {
  texto: <FileText className="w-4 h-4" />,
  video: <PlayCircle className="w-4 h-4" />,
  link: <Link2 className="w-4 h-4" />,
  material: <Download className="w-4 h-4" />,
  atividade: <Sparkles className="w-4 h-4" />,
};

const inputCls =
  'w-full bg-zinc-900 border border-zinc-700 rounded-xl px-3 py-2 text-sm text-zinc-100 placeholder-zinc-500 focus:outline-none focus:border-teal-500';
const btnPrimary =
  'px-3.5 py-2 rounded-xl bg-teal-600 hover:bg-teal-500 text-white text-xs font-bold transition cursor-pointer disabled:opacity-50';
const btnGhost =
  'px-3 py-1.5 rounded-lg bg-zinc-800 hover:bg-zinc-700 text-zinc-300 text-xs font-semibold transition cursor-pointer';

export const TrailsManagement: React.FC<{ currentUser: AuthUser }> = ({ currentUser }) => {
  const [data, setData] = useState<TrailsData | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [tab, setTab] = useState<'visao' | 'participantes' | 'estrutura'>('visao');
  const [busy, setBusy] = useState(false);

  // Formulários
  const [showNewTrail, setShowNewTrail] = useState(false);
  const [newTrail, setNewTrail] = useState({ name: '', description: '', sequential: true, is_private: false, team: '' });
  const [newStageName, setNewStageName] = useState('');
  const [stepForms, setStepForms] = useState<Record<string, { title: string; type: TrailContentType; url: string }>>({});
  const [enrollForm, setEnrollForm] = useState({ name: '', email: '' });
  const [teamEdit, setTeamEdit] = useState<string | null>(null);
  const [scope, setScope] = useState<{cells:any[];roster:any[];members:any[]}>({cells:[],roster:[],members:[]});
  const [assignId, setAssignId] = useState('');
  const [filterNet, setFilterNet] = useState(''); const [filterCell, setFilterCell] = useState(''); const [search, setSearch] = useState('');

  const isAdmin = currentUser.role === 'admin';
  const isAdminOrPastor = isAdmin || currentUser.role === 'pastor';
  const isLeadership = ['admin','pastor','supervisor','leader'].includes(currentUser.role);
  const myEmail = currentUser.email.toLowerCase();

  const load = async () => {
    const { data: loaded, error: err } = await TrailsService.loadAll();
    setData(loaded);
    setError(err || null);
    if (!selectedId && loaded.trails.length > 0) setSelectedId(loaded.trails[0].id);
  };

  useEffect(() => {
    load(); TrailsService.loadScope().then(setScope);
    // eslint-disable-next-line react-hooks/exhaustive-deps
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

  const selected: Trail | undefined = data?.trails.find((t) => t.id === selectedId);
const canManage = isLeadership;

  const stages = useMemo(
    () => (data?.stages || []).filter((s) => s.trail_id === selectedId).sort((a, b) => a.position - b.position),
    [data, selectedId]
  );
  const stepsOf = (stageId: string) =>
    (data?.steps || []).filter((s) => s.stage_id === stageId).sort((a, b) => a.position - b.position);
  const allSteps = stages.flatMap((st) => stepsOf(st.id));
  const enrollments = (data?.enrollments || []).filter((e) => e.trail_id === selectedId);
  const myEnrollment = enrollments.find((e) => (e.email || '').toLowerCase() === myEmail);
  const doneSet = (enrollmentId: string) =>
    new Set((data?.progress || []).filter((p) => p.enrollment_id === enrollmentId).map((p) => p.step_id));
  const percent = (enrollmentId: string) =>
    allSteps.length === 0 ? 0 : Math.round((doneSet(enrollmentId).size / allSteps.length) * 100);

  const lastActivity = (enrollmentId: string, enrolledAt: string) => {
    const dates = (data?.progress || [])
      .filter((p) => p.enrollment_id === enrollmentId)
      .map((p) => new Date(p.completed_at).getTime());
    return dates.length ? Math.max(...dates) : new Date(enrolledAt).getTime();
  };
  const stalled = enrollments.filter(
    (e) => percent(e.id) < 100 && Date.now() - lastActivity(e.id, e.enrolled_at) > 14 * 24 * 3600 * 1000
  );

  const cellOfMember = (memberId:number|null,email:string|null) => {
    const m = scope.members.find((x:any)=>x.id===memberId || (email && (x.email||'').toLowerCase()===email.toLowerCase()));
    const r = m && scope.roster.find((x:any)=>x.member_id===m.id);
    const c = r && scope.cells.find((x:any)=>x.id===r.cell_id);
    return c ? { cellId:c.id, cellName:c.name, network:c.network||c.category||'Sem rede' } : { cellId:0, cellName:'Sem célula', network:'Sem rede' };
  };
  const scopeMembers = scope.roster.filter((r:any)=>r.member_id).map((r:any)=>{
    const m=scope.members.find((x:any)=>x.id===r.member_id); const c=scope.cells.find((x:any)=>x.id===r.cell_id);
    return m?{...m,cellName:c?.name||''}:null;}).filter(Boolean)
    .filter((m:any,i:number,a:any[])=>a.findIndex(x=>x.id===m.id)===i).sort((a:any,b:any)=>a.full_name.localeCompare(b.full_name));
  const networks=[...new Set(scope.cells.map((c:any)=>c.network||c.category).filter(Boolean))] as string[];
  const visibleEnrollments=enrollments.filter(e=>{const g=cellOfMember(e.member_id,e.email);
    return (!search||e.display_name.toLowerCase().includes(search.toLowerCase()))&&(!filterNet||g.network===filterNet)&&(!filterCell||String(g.cellId)===filterCell);});
  const groups=new Map<string,typeof visibleEnrollments>();
  visibleEnrollments.forEach(e=>{const g=cellOfMember(e.member_id,e.email);const k=`${g.network} › ${g.cellName}`;
    groups.set(k,[...(groups.get(k)||[]),e]);});
  if (!data) return <SkeletonCards label="Carregando suas trilhas…" />;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-black text-white flex items-center gap-2">
            <Route className="w-5 h-5 text-teal-400" /> Trilhas
          </h2>
          <p className="text-xs text-zinc-400">
            Jornadas de integração, discipulado e liderança — nativas do site, sem custo de módulo.
          </p>
        </div>
        {isAdmin && (
          <button className={btnPrimary} onClick={() => setShowNewTrail((v) => !v)}>
            <Plus className="w-4 h-4 inline -mt-0.5" /> Nova trilha
          </button>
        )}
      </div>

      {error && (
        <div className="flex items-start gap-2 bg-red-500/10 border border-red-500/30 text-red-300 text-xs rounded-xl px-3 py-2.5">
          <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
          <span>{error}</span>
        </div>
      )}

      {showNewTrail && isAdmin && (
        <div className="bg-zinc-900/70 border border-zinc-800 rounded-2xl p-4 space-y-3">
          <input
            className={inputCls}
            placeholder="Nome da trilha (ex.: Primeiros Passos na Fé)"
            value={newTrail.name}
            onChange={(e) => setNewTrail({ ...newTrail, name: e.target.value })}
          />
          <textarea
            className={inputCls}
            placeholder="Descrição"
            rows={2}
            value={newTrail.description}
            onChange={(e) => setNewTrail({ ...newTrail, description: e.target.value })}
          />
          <input
            className={inputCls}
            placeholder="E-mails da equipe responsável, separados por vírgula"
            value={newTrail.team}
            onChange={(e) => setNewTrail({ ...newTrail, team: e.target.value })}
          />
          <div className="flex flex-wrap gap-4 text-xs text-zinc-300">
            <label className="flex items-center gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={newTrail.sequential}
                onChange={(e) => setNewTrail({ ...newTrail, sequential: e.target.checked })}
              />
              Passos sequenciais (um depois do outro)
            </label>
            <label className="flex items-center gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={newTrail.is_private}
                onChange={(e) => setNewTrail({ ...newTrail, is_private: e.target.checked })}
              />
              Privada (só equipe e participantes veem)
            </label>
          </div>
          <button
            className={btnPrimary}
            disabled={busy || !newTrail.name.trim()}
            onClick={async () => {
              const ok = await run(() =>
                TrailsService.createTrail({
                  name: newTrail.name.trim(),
                  description: newTrail.description.trim(),
                  sequential: newTrail.sequential,
                  is_private: newTrail.is_private,
                  team_emails: newTrail.team.split(',').map((s) => s.trim().toLowerCase()).filter(Boolean),
                })
              );
              if (ok) {
                setShowNewTrail(false);
                setNewTrail({ name: '', description: '', sequential: true, is_private: false, team: '' });
              }
            }}
          >
            Criar trilha
          </button>
        </div>
      )}

      {/* Catálogo de trilhas */}
      <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-3">
        {data.trails.map((trail) => {
          const trailEnrollments = data.enrollments.filter((e) => e.trail_id === trail.id);
          const mine = trailEnrollments.some((e) => (e.email || '').toLowerCase() === myEmail);
          return (
            <button
              key={trail.id}
              onClick={() => {
                setSelectedId(trail.id);
                setTab('visao');
              }}
              className={`text-left rounded-2xl border p-4 transition cursor-pointer ${
                trail.id === selectedId
                  ? 'border-teal-500/60 bg-teal-500/10'
                  : 'border-zinc-800 bg-zinc-900/60 hover:border-zinc-600'
              }`}
            >
              <div className="flex items-center gap-2 text-white font-bold text-sm">
                <Route className="w-4 h-4 text-teal-400 shrink-0" />
                <span className="truncate">{trail.name}</span>
                {trail.is_private && <Lock className="w-3.5 h-3.5 text-zinc-500 shrink-0" />}
                {!trail.is_active && (
                  <span className="text-[10px] px-1.5 py-0.5 rounded bg-zinc-800 text-zinc-400">inativa</span>
                )}
              </div>
              {trail.description && <p className="text-xs text-zinc-400 mt-1 line-clamp-2">{trail.description}</p>}
              <div className="flex items-center gap-3 text-[11px] text-zinc-500 mt-2.5">
                <span className="flex items-center gap-1">
                  {trail.sequential ? <ListOrdered className="w-3.5 h-3.5" /> : <Shuffle className="w-3.5 h-3.5" />}
                  {trail.sequential ? 'Sequencial' : 'Livre'}
                </span>
                <span className="flex items-center gap-1">
                  <Users className="w-3.5 h-3.5" /> {trailEnrollments.length} participante(s)
                </span>
                {mine && <span className="text-teal-300 font-semibold">Você participa</span>}
              </div>
            </button>
          );
        })}
        {data.trails.length === 0 && (
          <p className="text-zinc-500 text-sm">Nenhuma trilha visível para o seu perfil ainda.</p>
        )}
      </div>

      {selected && (
        <div className="bg-zinc-900/60 border border-zinc-800 rounded-2xl p-4 sm:p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h3 className="text-white font-black">{selected.name}</h3>
            <div className="flex gap-1.5">
              {(['visao', ...(isLeadership ? ['participantes' as const] : []), ...(isAdmin ? ['estrutura' as const] : [])] as const).map((t) => (
                <button
                  key={t}
                  onClick={() => setTab(t)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-bold transition cursor-pointer ${
                    tab === t ? 'bg-teal-600 text-white' : 'bg-zinc-800 text-zinc-400 hover:text-zinc-200'
                  }`}
                >
                  {t === 'visao' ? 'Minha trilha' : t === 'participantes' ? 'Participantes' : 'Estrutura'}
                </button>
              ))}
            </div>
          </div>

          {/* VISÃO: passos + meu progresso / inscrição */}
          {tab === 'visao' && (
            <div className="space-y-5">
{!isLeadership && <p className="text-sm text-teal-200 bg-teal-950/40 border border-teal-900 rounded-xl px-3 py-2">Seu progresso é atualizado pela sua liderança.</p>}
              {!myEnrollment && <p className="text-sm text-zinc-500">Você ainda não foi atribuído(a) a esta trilha. Fale com a liderança da sua célula.</p>}
              {myEnrollment && (
                <div>
                  <div className="flex justify-between text-xs text-zinc-400 mb-1">
                    <span>Seu progresso</span>
                    <span className="font-bold text-teal-300">{percent(myEnrollment.id)}%</span>
                  </div>
                  <div className="h-2 rounded-full bg-zinc-800 overflow-hidden">
                    <div className="h-full bg-teal-500 transition-all" style={{ width: `${percent(myEnrollment.id)}%` }} />
                  </div>
                </div>
              )}
              {stages.map((stage) => (
                <div key={stage.id}>
                  <h4 className="text-sm font-bold text-zinc-200 mb-2">{stage.name}</h4>
                  <div className="space-y-2">
                    {stepsOf(stage.id).map((step) => {
                      const done = myEnrollment ? doneSet(myEnrollment.id).has(step.id) : false;
                      return (
                        <div
                          key={step.id}
                          className="flex items-start gap-3 bg-zinc-950/60 border border-zinc-800 rounded-xl px-3 py-2.5"
                        >
                          <button
                            className="mt-0.5 shrink-0 cursor-pointer disabled:cursor-default"
                            disabled={!myEnrollment || busy || !isLeadership}
                            title={!isLeadership ? 'Seu progresso é atualizado pela sua liderança' : myEnrollment ? (done ? 'Desmarcar' : 'Marcar como concluído') : 'Sem atribuição'}
                            onClick={() =>
                              myEnrollment &&
                              run(() =>
                                TrailsService.setStepDone(myEnrollment.id, step.id, !done, currentUser.email)
                              )
                            }
                          >
                            {done ? (
                              <CheckCircle2 className="w-5 h-5 text-teal-400" />
                            ) : (
                              <Circle className="w-5 h-5 text-zinc-600" />
                            )}
                          </button>
                          <div className="min-w-0">
                            <p className={`text-sm font-semibold ${done ? 'text-zinc-500 line-through' : 'text-zinc-100'}`}>
                              {step.title}
                            </p>
                            {step.description && <p className="text-xs text-zinc-400 mt-0.5">{step.description}</p>}
                            {step.content_url && (
                              <a
                                href={step.content_url}
                                target="_blank"
                                rel="noreferrer"
                                className="inline-flex items-center gap-1.5 text-xs text-teal-300 hover:text-teal-200 mt-1"
                              >
                                {contentIcon[step.content_type]} Abrir conteúdo
                                <ExternalLink className="w-3 h-3" />
                              </a>
                            )}
                          </div>
                        </div>
                      );
                    })}
                    {stepsOf(stage.id).length === 0 && (
                      <p className="text-xs text-zinc-600">Sem passos nesta etapa ainda.</p>
                    )}
                  </div>
                </div>
              ))}
              {stages.length === 0 && <p className="text-sm text-zinc-500">Esta trilha ainda não tem etapas.</p>}
            </div>
          )}

          {/* PARTICIPANTES */}
          {tab === 'participantes' && (
            <div className="space-y-4">
              {canManage ? (
                <>
                  <div className="grid sm:grid-cols-3 gap-3 text-center">
                    <div className="bg-zinc-950/60 border border-zinc-800 rounded-xl py-3">
                      <p className="text-xl font-black text-white">{enrollments.length}</p>
                      <p className="text-[11px] text-zinc-500">participantes</p>
                    </div>
                    <div className="bg-zinc-950/60 border border-zinc-800 rounded-xl py-3">
                      <p className="text-xl font-black text-teal-300">
                        {enrollments.filter((e) => percent(e.id) === 100).length}
                      </p>
                      <p className="text-[11px] text-zinc-500">concluíram</p>
                    </div>
                    <div className="bg-zinc-950/60 border border-zinc-800 rounded-xl py-3">
                      <p className="text-xl font-black text-amber-300">{stalled.length}</p>
                      <p className="text-[11px] text-zinc-500">sem progresso há 14+ dias</p>
                    </div>
                  </div>

                  <div className="flex flex-col sm:flex-row gap-2">
                    <select className={inputCls} value={assignId} onChange={(e)=>setAssignId(e.target.value)}>
                      <option value="">+ Atribuir trilha — escolher membro do meu escopo</option>
                      {scopeMembers.map((m:any)=><option key={m.id} value={m.id}>{m.full_name} · {m.cellName}</option>)}
                    </select>
                    <button className={`${btnPrimary} shrink-0`} disabled={busy||!assignId} onClick={async()=>{
                      const m=scopeMembers.find((x:any)=>String(x.id)===assignId); if(!m) return;
                      const ok=await run(()=>TrailsService.enroll(selected.id,m.full_name,m.email||undefined,m.id));
                      if(ok) setAssignId('');
                    }}>+ Atribuir trilha</button>
                  </div>
                  <div className="flex flex-col sm:flex-row gap-2">
                    <input className={inputCls} placeholder="Buscar por nome" value={search} onChange={e=>setSearch(e.target.value)} />
                    <select className={inputCls} value={filterNet} onChange={e=>setFilterNet(e.target.value)}><option value="">Todas as redes</option>{networks.map(n=><option key={n}>{n}</option>)}</select>
                    <select className={inputCls} value={filterCell} onChange={e=>setFilterCell(e.target.value)}><option value="">Todas as células</option>{scope.cells.map((c:any)=><option key={c.id} value={c.id}>{c.name}</option>)}</select>
                  </div>
                  <div className="space-y-2">
                    {[...groups.entries()].sort().map(([groupName,groupItems])=>(<div key={groupName} className="space-y-2"><p className="text-xs font-black text-teal-300 pt-2">{groupName} · {groupItems.reduce((a,e)=>a+doneSet(e.id).size,0)}/{groupItems.length*allSteps.length} etapas concluídas</p>{groupItems.map((enrollment) => {
                      const done = doneSet(enrollment.id);
                      const nextStep = allSteps.find((s) => !done.has(s.id));
                      return (
                        <div key={enrollment.id} className="bg-zinc-950/60 border border-zinc-800 rounded-xl px-3 py-2.5">
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <div className="min-w-0">
                              <p className="text-sm font-semibold text-zinc-100 truncate">{enrollment.display_name}</p>
                              <p className="text-[11px] text-zinc-500 truncate">
                                {enrollment.email || 'sem e-mail'} · próximo passo:{' '}
                                {nextStep ? nextStep.title : 'trilha concluída 🎉'}
                              </p>
                            </div>
                            <div className="flex items-center gap-2">
                              <span className="text-xs font-bold text-teal-300">{percent(enrollment.id)}%</span>
                              <button
                                className="text-zinc-500 hover:text-red-400 cursor-pointer"
                                title="Remover participante"
                                disabled={busy}
                                onClick={() => {
                                  if (confirm(`Remover ${enrollment.display_name} da trilha?`))
                                    run(() => TrailsService.removeEnrollment(enrollment.id));
                                }}
                              >
                                <Trash2 className="w-4 h-4" />
                              </button>
                            </div>
                          </div>
                          <div className="h-1.5 rounded-full bg-zinc-800 overflow-hidden mt-2">
                            <div
                              className="h-full bg-teal-500"
                              style={{ width: `${percent(enrollment.id)}%` }}
                            />
                          </div>
                          <div className="flex flex-wrap gap-1.5 mt-2.5">
                            {allSteps.map((step, idx) => {
                              const isDone = done.has(step.id);
                              return (
                                <button
                                  key={step.id}
                                  disabled={busy}
                                  title={`${step.title} — ${isDone ? 'concluído (clique para desmarcar)' : 'clique para concluir'}`}
                                  onClick={() =>
                                    run(() =>
                                      TrailsService.setStepDone(enrollment.id, step.id, !isDone, currentUser.email)
                                    )
                                  }
                                  className={`w-7 h-7 rounded-lg text-[11px] font-bold transition cursor-pointer ${
                                    isDone
                                      ? 'bg-teal-600 text-white'
                                      : 'bg-zinc-800 text-zinc-400 hover:bg-zinc-700'
                                  }`}
                                >
                                  {idx + 1}
                                </button>
                              );
                            })}
                          </div>
                        </div>
                      );
                    })}</div>))}
                    {visibleEnrollments.length === 0 && (
                      <p className="text-sm text-zinc-500">Nenhum participante ainda. Adicione acima.</p>
                    )}
                  </div>
                </>
              ) : (
                <p className="text-sm text-zinc-500">
                  Só a equipe responsável e a liderança acompanham os participantes desta trilha.
                </p>
              )}
            </div>
          )}

          {/* ESTRUTURA */}
          {tab === 'estrutura' && (
            <div className="space-y-5">
              {isAdmin ? (
                <>
                  <div className="bg-zinc-950/60 border border-zinc-800 rounded-xl p-3 space-y-2">
                    <p className="text-xs font-bold text-zinc-300">Equipe responsável (e-mails)</p>
                    {teamEdit === null ? (
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-xs text-zinc-400">
                          {(selected.team_emails || []).join(', ') || 'nenhuma equipe definida'}
                        </span>
                        <button className={btnGhost} onClick={() => setTeamEdit((selected.team_emails || []).join(', '))}>
                          Editar
                        </button>
                      </div>
                    ) : (
                      <div className="flex gap-2">
                        <input
                          className={inputCls}
                          value={teamEdit}
                          onChange={(e) => setTeamEdit(e.target.value)}
                          placeholder="email1@..., email2@..."
                        />
                        <button
                          className={`${btnPrimary} shrink-0`}
                          disabled={busy}
                          onClick={async () => {
                            const ok = await run(() =>
                              TrailsService.updateTrail(selected.id, {
                                team_emails: teamEdit.split(',').map((s) => s.trim().toLowerCase()).filter(Boolean),
                              })
                            );
                            if (ok) setTeamEdit(null);
                          }}
                        >
                          Salvar
                        </button>
                        <button className={btnGhost} onClick={() => setTeamEdit(null)}>
                          <X className="w-4 h-4" />
                        </button>
                      </div>
                    )}
                    <div className="flex flex-wrap gap-4 text-xs text-zinc-300 pt-1">
                      <label className="flex items-center gap-2 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={selected.sequential}
                          onChange={(e) => run(() => TrailsService.updateTrail(selected.id, { sequential: e.target.checked }))}
                        />
                        Sequencial
                      </label>
                      <label className="flex items-center gap-2 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={selected.is_private}
                          onChange={(e) => run(() => TrailsService.updateTrail(selected.id, { is_private: e.target.checked }))}
                        />
                        Privada
                      </label>
                      <label className="flex items-center gap-2 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={selected.is_active}
                          onChange={(e) => run(() => TrailsService.updateTrail(selected.id, { is_active: e.target.checked }))}
                        />
                        Ativa
                      </label>
                      {isAdminOrPastor && (
                        <button
                          className="text-red-400 hover:text-red-300 font-semibold cursor-pointer ml-auto"
                          disabled={busy}
                          onClick={() => {
                            if (confirm(`Excluir a trilha "${selected.name}" e todo o progresso?`)) {
                              setSelectedId(null);
                              run(() => TrailsService.deleteTrail(selected.id));
                            }
                          }}
                        >
                          Excluir trilha
                        </button>
                      )}
                    </div>
                  </div>

                  {stages.map((stage) => {
                    const form = stepForms[stage.id] || { title: '', type: 'atividade' as TrailContentType, url: '' };
                    return (
                      <div key={stage.id} className="space-y-2">
                        <div className="flex items-center justify-between">
                          <h4 className="text-sm font-bold text-zinc-200">{stage.name}</h4>
                          <button
                            className="text-zinc-500 hover:text-red-400 cursor-pointer"
                            title="Excluir etapa"
                            disabled={busy}
                            onClick={() => {
                              if (confirm(`Excluir a etapa "${stage.name}" e seus passos?`))
                                run(() => TrailsService.deleteStage(stage.id));
                            }}
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>
                        {stepsOf(stage.id).map((step) => (
                          <div
                            key={step.id}
                            className="flex items-center justify-between gap-2 bg-zinc-950/60 border border-zinc-800 rounded-xl px-3 py-2"
                          >
                            <span className="text-sm text-zinc-200 flex items-center gap-2 min-w-0">
                              <span className="text-teal-400 shrink-0">{contentIcon[step.content_type]}</span>
                              <span className="truncate">{step.title}</span>
                            </span>
                            <button
                              className="text-zinc-500 hover:text-red-400 cursor-pointer shrink-0"
                              title="Excluir passo"
                              disabled={busy}
                              onClick={() => run(() => TrailsService.deleteStep(step.id))}
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          </div>
                        ))}
                        <div className="flex flex-col sm:flex-row gap-2">
                          <input
                            className={inputCls}
                            placeholder="Novo passo (ex.: Assistir à palavra Quem é Jesus)"
                            value={form.title}
                            onChange={(e) => setStepForms({ ...stepForms, [stage.id]: { ...form, title: e.target.value } })}
                          />
                          <select
                            className="bg-zinc-900 border border-zinc-700 rounded-xl px-2 py-2 text-sm text-zinc-100"
                            value={form.type}
                            onChange={(e) =>
                              setStepForms({ ...stepForms, [stage.id]: { ...form, type: e.target.value as TrailContentType } })
                            }
                          >
                            <option value="atividade">Atividade</option>
                            <option value="video">Vídeo</option>
                            <option value="texto">Texto</option>
                            <option value="link">Link</option>
                            <option value="material">Material</option>
                          </select>
                          <input
                            className={inputCls}
                            placeholder="URL do conteúdo (opcional)"
                            value={form.url}
                            onChange={(e) => setStepForms({ ...stepForms, [stage.id]: { ...form, url: e.target.value } })}
                          />
                          <button
                            className={`${btnPrimary} shrink-0`}
                            disabled={busy || !form.title.trim()}
                            onClick={async () => {
                              const ok = await run(() =>
                                TrailsService.createStep(
                                  stage.id,
                                  { title: form.title.trim(), content_type: form.type, content_url: form.url.trim() || undefined },
                                  stepsOf(stage.id).length
                                )
                              );
                              if (ok) setStepForms({ ...stepForms, [stage.id]: { title: '', type: 'atividade', url: '' } });
                            }}
                          >
                            Adicionar passo
                          </button>
                        </div>
                      </div>
                    );
                  })}

                  <div className="flex gap-2">
                    <input
                      className={inputCls}
                      placeholder="Nova etapa (ex.: Vida em comunidade)"
                      value={newStageName}
                      onChange={(e) => setNewStageName(e.target.value)}
                    />
                    <button
                      className={`${btnPrimary} shrink-0`}
                      disabled={busy || !newStageName.trim()}
                      onClick={async () => {
                        const ok = await run(() =>
                          TrailsService.createStage(selected.id, newStageName.trim(), stages.length)
                        );
                        if (ok) setNewStageName('');
                      }}
                    >
                      Adicionar etapa
                    </button>
                  </div>
                </>
              ) : (
                <div className="space-y-3">
                  {stages.map((stage) => (
                    <div key={stage.id}>
                      <h4 className="text-sm font-bold text-zinc-200">{stage.name}</h4>
                      <ul className="text-sm text-zinc-400 list-disc list-inside mt-1 space-y-0.5">
                        {stepsOf(stage.id).map((step) => (
                          <li key={step.id}>{step.title}</li>
                        ))}
                      </ul>
                    </div>
                  ))}
                  <p className="text-xs text-zinc-600">Só a equipe responsável edita a estrutura.</p>
                </div>
              )}
            </div>
          )}
        </div>
      )}
    </div>
  );
};
