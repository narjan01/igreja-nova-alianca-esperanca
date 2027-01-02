import React, { useState, useEffect } from 'react';
import { AuthUser, UserRole } from '../types';
import { AuthService } from '../lib/authService';
import { MembersManagement } from './MembersManagement';
import { ErrorBoundary } from './ErrorBoundary';
import { CellsManagement } from './CellsManagement';
import { Consolidations } from './Consolidations';
import { SyncAdjustments } from './SyncAdjustments';
import { NewsManagement } from './NewsManagement';
import { NetworksManagement } from './NetworksManagement';
import { EventsManagement } from './EventsManagement';
import { LouvorPortal } from './LouvorPortal';
import { GitHubTab } from './GitHubTab';
import { AppearanceManagement } from './AppearanceManagement';
import { TrailsManagement } from './TrailsManagement';
import { KidsManagement } from './KidsManagement';
import { SchedulesManagement } from './SchedulesManagement';
import { UsersManagement } from './UsersManagement';
import { FinanceManagement } from './FinanceManagement';
import { MemberHome } from './MemberHome';
import { 
  Users, 
  Home, 
  Calendar,
  Music, 
  Receipt, 
  PartyPopper, 
  CalendarDays, 
  ShieldCheck, 
  Church, 
  ArrowLeft, 
  LogOut,
  FolderGit2,
  Layers,
  Lock,
  User,
  Sparkles,
  ChevronDown,
  Route,
  Baby,
  ClipboardList,
  Wallet,
  Palette
} from 'lucide-react';

interface AdminPanelProps {
  currentUser: AuthUser;
  onBackToSite: () => void;
  onLogout: () => void;
}

type MainModule = 'minha-area' | 'igreja' | 'redes' | 'celulas' | 'louvor' | 'trilhas' | 'kids' | 'escalas' | 'financeiro' | 'usuarios' | 'aparencia' | 'integracoes' | 'ajustes' | 'noticias';

export const AdminPanel: React.FC<AdminPanelProps> = ({ 
  currentUser, 
  onBackToSite, 
  onLogout
}) => {
  // Verificações de Permissão por Módulo
  const canAccessIgreja = AuthService.hasAccess(currentUser, 'igreja');
  const canAccessRedes = AuthService.hasAccess(currentUser, 'redes');
  const canAccessCelulas = AuthService.hasAccess(currentUser, 'celulas') || currentUser.role === 'member';
  const memberOnlyCelulas = currentUser.role === 'member';
  const canAccessLouvor = AuthService.hasAccess(currentUser, 'louvor');
  const canAccessTrilhas = AuthService.hasAccess(currentUser, 'trilhas');
  const canAccessKids = AuthService.hasAccess(currentUser, 'kids');
  const canAccessEscalas = AuthService.hasAccess(currentUser, 'escalas');
  const canAccessFinanceiro = AuthService.hasAccess(currentUser, 'financeiro');
  const canAccessIntegracoes = currentUser.role === 'admin';
  const canAccessAparencia = currentUser.role === 'admin' || currentUser.role === 'pastor';
  const canAccessUsuarios = currentUser.role === 'admin';

  // Determinar o módulo inicial baseado nas permissões do usuário
  const getInitialModule = (): MainModule => {
    if (canAccessIgreja) return 'igreja';
    if (canAccessRedes) return 'redes';
    if (canAccessCelulas) return 'celulas';
    if (canAccessLouvor) return 'louvor';
    return 'minha-area';
  };

  const [activeModule, setActiveModule] = useState<MainModule>(getInitialModule);
  
  // Sub-abas dentro dos módulos
  const [subTabIgreja, setSubTabIgreja] = useState<'members' | 'events'>('members');
  const [subTabLouvor, setSubTabLouvor] = useState<'financeiro' | 'confra' | 'agenda'>('financeiro');
  const [subTabCelulas, setSubTabCelulas] = useState<'celulas' | 'consolidacoes'>('celulas');

  // Garantir que o usuário não permaneça em um módulo não permitido caso mude de perfil
  useEffect(() => {
    if (activeModule === 'igreja' && !canAccessIgreja) setActiveModule(getInitialModule());
    if (activeModule === 'redes' && !canAccessRedes) setActiveModule(getInitialModule());
    if (activeModule === 'celulas' && !canAccessCelulas) setActiveModule(getInitialModule());
    if (activeModule === 'louvor' && !canAccessLouvor) setActiveModule(getInitialModule());
    if (activeModule === 'integracoes' && !canAccessIntegracoes) setActiveModule(getInitialModule());
  }, [currentUser]);

  const roleBadgeColors: Record<UserRole, string> = {
    admin: 'bg-purple-500/20 text-purple-300 border-purple-500/40',
    pastor: 'bg-blue-500/20 text-blue-300 border-blue-500/40',
    supervisor: 'bg-amber-500/20 text-amber-300 border-amber-500/40',
    leader: 'bg-emerald-500/20 text-emerald-300 border-emerald-500/40',
    louvor: 'bg-pink-500/20 text-pink-300 border-pink-500/40',
    member: 'bg-teal-500/20 text-teal-300 border-teal-500/40',
    kids: 'bg-amber-500/20 text-amber-300 border-amber-500/40',
    visitor: 'bg-sky-500/20 text-sky-300 border-sky-500/40'
  };


  const moduleGuides: Record<MainModule, { title: string; what: string; tip: string }> = {
    'minha-area': { title: 'Minha Área', what: 'Sua célula e os colegas dela, suas trilhas de crescimento e seus filhos no Kids.', tip: 'É a sua página pessoal dentro da igreja.' },
    igreja: { title: 'Igreja', what: 'Membros cadastrados e os cultos/eventos que vêm da inChurch.', tip: 'Os dados são atualizados automaticamente a cada 2 horas.' },
    redes: { title: 'Redes', what: 'As redes que agrupam as células (Ekballo, Jovens, Adolescentes…).', tip: 'Toque numa rede para ver as células dela.' },
    celulas: { title: 'Células', what: 'Cada célula com liderança, dia, local e lista de membros.', tip: 'Você só enxerga as células sob sua responsabilidade.' },
    louvor: { title: 'Louvor', what: 'Mensalidades, fundo da confraternização e escalas/chamada do ministério.', tip: 'Use as abas internas para trocar de assunto.' },
    trilhas: { title: 'Trilhas', what: 'Jornadas de crescimento passo a passo, no seu ritmo.', tip: 'Marque cada passo concluído para avançar.' },
    kids: { title: 'Kids', what: 'Suas crianças: cadastro, se estão na salinha, histórico dos cultos e avaliação do dia.', tip: 'A equipe faz check-in com código de segurança na entrada.' },
    escalas: { title: 'Escalas', what: 'Quem faz o quê em cada culto — direção, oração, dízimo, palavra e as tarefas das células.', tip: 'Ao salvar, a pessoa recebe um e-mail com as instruções.' },
    financeiro: { title: 'Financeiro', what: 'Entradas, saídas, contas e relatórios da igreja.', tip: 'Comece pelo Resumo do mês; lance em Lançamentos.' },
    usuarios: { title: 'Usuários', what: 'Quem tem acesso ao painel e o que cada pessoa pode ver e fazer.', tip: 'Louvor, Tesoureiro e Kids são permissões extras, à parte do cargo.' },
    aparencia: { title: 'Aparência do site', what: 'Personalize a página inicial: cor, banner, aviso no topo e quais seções aparecem.', tip: 'Salve e recarregue a página inicial para ver o resultado.' },
    noticias: { title: 'Notícias', what: 'Notícias da página inicial do site.', tip: 'Publique e aparece na home.' },
    ajustes: { title: 'Ajustes inChurch', what: 'Alterações do site aguardando aplicação na inChurch.', tip: 'Exporte e aplique na inChurch, depois marque como aplicado.' },
    integracoes: { title: 'Integrações', what: 'Ligações técnicas do site com inChurch, YouTube e banco de dados.', tip: 'Área técnica — só mexa se souber o que está fazendo.' },
  };

  return (
    <div className="admin-panel min-h-screen bg-zinc-950 text-zinc-100 flex flex-col font-sans selection:bg-blue-500/30 selection:text-blue-200">
      
      {/* Top Header */}
      <header className="border-b border-zinc-800/80 bg-zinc-900/90 backdrop-blur-md sticky top-0 z-40">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 py-3.5 flex items-center justify-between">
          
          <div className="flex items-center gap-3">
            <button
              onClick={onBackToSite}
              className="p-2 rounded-xl bg-zinc-800 hover:bg-zinc-700 text-zinc-300 hover:text-white transition flex items-center gap-1.5 text-xs font-semibold cursor-pointer"
              title="Voltar para a página pública da igreja"
            >
              <ArrowLeft className="w-4 h-4 text-sky-400" />
              <span className="hidden sm:inline">Site Público</span>
            </button>

            <div className="h-6 w-px bg-zinc-800 hidden sm:block"></div>

            <div>
              <h1 className="text-sm sm:text-base font-black tracking-tight text-white flex items-center gap-2">
                Área do Membro
                <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-blue-500/20 text-sky-300 border border-blue-500/30">
                  INA Esperança
                </span>
              </h1>
              <p className="text-[11px] text-zinc-400 hidden sm:block">
                Toque numa aba abaixo para começar
              </p>
            </div>
          </div>

          {/* Usuário Conectado e Logout */}
          <div className="flex items-center gap-2.5">
            
            {/* Badge do Usuário Logado */}
            <div className={`px-3 py-1.5 rounded-xl border text-xs font-bold flex items-center gap-2 ${roleBadgeColors[currentUser.role]}`}>
              <div className="w-2 h-2 rounded-full bg-emerald-400"></div>
              <div className="text-left">
                <span className="block leading-tight max-w-28 truncate sm:max-w-none">{currentUser.name}</span>
                <span className="text-[9px] opacity-80 uppercase block font-mono">
                  {AuthService.getRoleLabel(currentUser.role)}
                </span>
              </div>
            </div>

            {/* Botão Sair */}
            <button
              onClick={onLogout}
              className="p-2 sm:px-3 sm:py-1.5 rounded-xl bg-red-500/10 hover:bg-red-500/20 text-red-400 border border-red-500/20 text-xs font-bold transition flex items-center gap-1.5 cursor-pointer"
              title="Encerrar sessão no painel"
            >
              <LogOut className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Sair</span>
            </button>
          </div>
        </div>

        {/* ========================================================================= */}
        {/* BARRA PRINCIPAL DE MÓDULOS (CONTROLADA POR NÍVEL DE ACESSO)              */}
        {/* ========================================================================= */}
        <div className="max-w-6xl mx-auto px-4 sm:px-6">
          <nav aria-label="Áreas do painel" className="flex gap-1.5 lg:gap-0.5 border-t border-zinc-800/80 py-2.5 overflow-x-auto scrollbar-none snap-x -mx-4 px-4 sm:mx-0 sm:px-0">
            
            {/* MÓDULO 1: CONTROLE DA IGREJA (Admin & Pastores) */}
            {true && (
              <button
                onClick={() => setActiveModule('minha-area')}
                className={`flex items-center gap-1.5 lg:gap-1 py-3 px-4 lg:px-2 xl:px-3 min-h-11 rounded-xl text-sm lg:text-xs xl:text-[13px] font-bold transition whitespace-nowrap cursor-pointer shrink-0 snap-start ${
                  activeModule === 'minha-area'
                    ? 'bg-sky-600 text-white shadow-md shadow-sky-950/60'
                    : 'text-zinc-400 hover:text-zinc-200 hover:bg-zinc-800/60'
                }`}
              >
                <Home className="w-4 h-4" />
                <span>Minha Área</span>
              </button>
            )}

            {canAccessIgreja && (
              <button
                onClick={() => setActiveModule('igreja')}
                className={`flex items-center gap-1.5 lg:gap-1 py-3 px-4 lg:px-2 xl:px-3 min-h-11 rounded-xl text-sm lg:text-xs xl:text-[13px] font-bold transition whitespace-nowrap cursor-pointer shrink-0 snap-start ${
                  activeModule === 'igreja'
                    ? 'bg-blue-600 text-white shadow-md shadow-blue-950/60'
                    : 'text-zinc-400 hover:text-zinc-200 hover:bg-zinc-800/60'
                }`}
              >
                <Church className="w-4 h-4" />
                <span>Igreja</span>
              </button>
            )}

            {/* MÓDULO 2: CONTROLE DE REDES (Admin & Supervisores) */}
            {canAccessRedes && (
              <button
                onClick={() => setActiveModule('redes')}
                className={`flex items-center gap-1.5 lg:gap-1 py-3 px-4 lg:px-2 xl:px-3 min-h-11 rounded-xl text-sm lg:text-xs xl:text-[13px] font-bold transition whitespace-nowrap cursor-pointer shrink-0 snap-start ${
                  activeModule === 'redes'
                    ? 'bg-amber-500 text-zinc-950 shadow-md shadow-amber-950/60'
                    : 'text-zinc-400 hover:text-zinc-200 hover:bg-zinc-800/60'
                }`}
              >
                <Layers className="w-4 h-4" />
                <span>Redes</span>
              </button>
            )}

            {/* MÓDULO 3: CONTROLE DE CÉLULAS (Admin, Pastores & Supervisores) */}
            {canAccessCelulas && (
              <button
                onClick={() => setActiveModule('celulas')}
                className={`flex items-center gap-1.5 lg:gap-1 py-3 px-4 lg:px-2 xl:px-3 min-h-11 rounded-xl text-sm lg:text-xs xl:text-[13px] font-bold transition whitespace-nowrap cursor-pointer shrink-0 snap-start ${
                  activeModule === 'celulas'
                    ? 'bg-emerald-600 text-white shadow-md shadow-emerald-950/60'
                    : 'text-zinc-400 hover:text-zinc-200 hover:bg-zinc-800/60'
                }`}
              >
                <Home className="w-4 h-4" />
                <span>Células</span>
              </button>
            )}

            {/* MÓDULO 4: MINISTÉRIO DE LOUVOR (Louvor, ou Pastores/Supervisores com acesso) */}
            {canAccessLouvor && (
              <button
                onClick={() => setActiveModule('louvor')}
                className={`flex items-center gap-1.5 lg:gap-1 py-3 px-4 lg:px-2 xl:px-3 min-h-11 rounded-xl text-sm lg:text-xs xl:text-[13px] font-bold transition whitespace-nowrap cursor-pointer shrink-0 snap-start ${
                  activeModule === 'louvor'
                    ? 'bg-pink-600 text-white shadow-md shadow-pink-950/60'
                    : 'text-zinc-400 hover:text-zinc-200 hover:bg-zinc-800/60'
                }`}
              >
                <Music className="w-4 h-4" />
                <span>Louvor</span>
              </button>
            )}

            {/* MÓDULO 5: TRILHAS (todas as pessoas com perfil; RLS filtra) */}
            {canAccessTrilhas && (
              <button
                onClick={() => setActiveModule('trilhas')}
                className={`flex items-center gap-1.5 lg:gap-1 py-3 px-4 lg:px-2 xl:px-3 min-h-11 rounded-xl text-sm lg:text-xs xl:text-[13px] font-bold transition whitespace-nowrap cursor-pointer shrink-0 snap-start ${
                  activeModule === 'trilhas'
                    ? 'bg-teal-600 text-white shadow-md shadow-teal-950/60'
                    : 'text-zinc-400 hover:text-zinc-200 hover:bg-zinc-800/60'
                }`}
              >
                <Route className="w-4 h-4" />
                <span>Trilhas</span>
              </button>
            )}

            {/* MÓDULO 6: KIDS (equipe Kids e responsáveis; RLS filtra) */}
            {canAccessKids && (
              <button
                onClick={() => setActiveModule('kids')}
                className={`flex items-center gap-1.5 lg:gap-1 py-3 px-4 lg:px-2 xl:px-3 min-h-11 rounded-xl text-sm lg:text-xs xl:text-[13px] font-bold transition whitespace-nowrap cursor-pointer shrink-0 snap-start ${
                  activeModule === 'kids'
                    ? 'bg-amber-500 text-zinc-950 shadow-md shadow-amber-950/60'
                    : 'text-zinc-400 hover:text-zinc-200 hover:bg-zinc-800/60'
                }`}
              >
                <Baby className="w-4 h-4" />
                <span>Kids</span>
              </button>
            )}

            {/* MÓDULO 7: ESCALAS (admin e pastor) */}
            {canAccessEscalas && (
              <button
                onClick={() => setActiveModule('escalas')}
                className={`flex items-center gap-1.5 lg:gap-1 py-3 px-4 lg:px-2 xl:px-3 min-h-11 rounded-xl text-sm lg:text-xs xl:text-[13px] font-bold transition whitespace-nowrap cursor-pointer shrink-0 snap-start ${
                  activeModule === 'escalas'
                    ? 'bg-amber-600 text-white shadow-md shadow-amber-950/60'
                    : 'text-zinc-400 hover:text-zinc-200 hover:bg-zinc-800/60'
                }`}
              >
                <ClipboardList className="w-4 h-4" />
                <span>Escalas</span>
              </button>
            )}

            {/* MÓDULO FINANCEIRO (admin, pastor e tesoureiro) */}
            {canAccessFinanceiro && (
              <button
                onClick={() => setActiveModule('financeiro')}
                className={`flex items-center gap-1.5 lg:gap-1 py-3 px-4 lg:px-2 xl:px-3 min-h-11 rounded-xl text-sm lg:text-xs xl:text-[13px] font-bold transition whitespace-nowrap cursor-pointer shrink-0 snap-start ${
                  activeModule === 'financeiro'
                    ? 'bg-emerald-600 text-white shadow-md shadow-emerald-950/60'
                    : 'text-zinc-400 hover:text-zinc-200 hover:bg-zinc-800/60'
                }`}
              >
                <Wallet className="w-4 h-4" />
                <span>Financeiro</span>
              </button>
            )}

            {/* MÓDULO 8: USUÁRIOS E ACESSOS (somente admin) */}
            {canAccessUsuarios && (
              <button
                onClick={() => setActiveModule('usuarios')}
                className={`flex items-center gap-1.5 lg:gap-1 py-3 px-4 lg:px-2 xl:px-3 min-h-11 rounded-xl text-sm lg:text-xs xl:text-[13px] font-bold transition whitespace-nowrap cursor-pointer shrink-0 snap-start ${
                  activeModule === 'usuarios'
                    ? 'bg-purple-600 text-white shadow-md shadow-purple-950/60'
                    : 'text-zinc-400 hover:text-zinc-200 hover:bg-zinc-800/60'
                }`}
              >
                <ShieldCheck className="w-4 h-4" />
                <span>Usuários</span>
              </button>
            )}

            {/* INTEGRAÇÕES TÉCNICAS (Exclusivo Administrador Geral) */}
            {canAccessAparencia && (
              <button
                onClick={() => setActiveModule('aparencia')}
                className={`flex items-center gap-1.5 lg:gap-1 py-3 px-4 lg:px-2 xl:px-3 min-h-11 rounded-xl text-sm lg:text-xs xl:text-[13px] font-bold transition whitespace-nowrap cursor-pointer shrink-0 snap-start ${
                  activeModule === 'aparencia'
                    ? 'bg-blue-600 text-white shadow-md shadow-blue-950/50'
                    : 'text-zinc-400 hover:text-white hover:bg-zinc-900'
                }`}
              >
                <Palette className="w-4 h-4" />
                <span>Aparência</span>
              </button>
            )}
            {canAccessIntegracoes && (<>
              <button
                onClick={() => setActiveModule('integracoes')}
                className={`flex items-center gap-1.5 lg:gap-1 py-3 px-4 lg:px-2 xl:px-3 min-h-11 rounded-xl text-sm lg:text-xs xl:text-[13px] font-bold transition whitespace-nowrap cursor-pointer shrink-0 snap-start ${
                  activeModule === 'integracoes'
                    ? 'bg-zinc-700 text-white shadow-md'
                    : 'text-zinc-400 hover:text-zinc-200 hover:bg-zinc-800/60'
                }`}
              >
                <FolderGit2 className="w-4 h-4" />
                <span>Integrações</span>
              </button>
<button
                onClick={() => setActiveModule('ajustes')}
                className={`flex items-center gap-1.5 lg:gap-1 py-3 px-4 lg:px-2 xl:px-3 min-h-11 rounded-xl text-sm lg:text-xs xl:text-[13px] font-bold transition whitespace-nowrap cursor-pointer shrink-0 snap-start ${
                  activeModule === 'ajustes'
                    ? 'bg-zinc-700 text-white shadow-md'
                    : 'text-zinc-400 hover:text-zinc-200 hover:bg-zinc-800/60'
                }`}
              >
                <FolderGit2 className="w-4 h-4" />
                <span>Ajustes inChurch</span>
              </button>
<button
                onClick={() => setActiveModule('noticias')}
                className={`flex items-center gap-1.5 lg:gap-1 py-3 px-4 lg:px-2 xl:px-3 min-h-11 rounded-xl text-sm lg:text-xs xl:text-[13px] font-bold transition whitespace-nowrap cursor-pointer shrink-0 snap-start ${
                  activeModule === 'noticias'
                    ? 'bg-zinc-700 text-white shadow-md'
                    : 'text-zinc-400 hover:text-zinc-200 hover:bg-zinc-800/60'
                }`}
              >
                <FolderGit2 className="w-4 h-4" />
                <span>Notícias</span>
              </button>
            </>)}

          </nav>
        </div>

        {/* Sub-bar para módulos que possuem múltiplas visões */}
        {activeModule === 'igreja' && (
          <div className="bg-zinc-950/70 border-t border-zinc-800/50 py-1.5 px-4 sm:px-6">
            <div className="max-w-6xl mx-auto flex items-center gap-2">
              <span className="text-[10px] font-bold text-zinc-500 uppercase tracking-wider">
                Visões da Igreja:
              </span>
              <button
                onClick={() => setSubTabIgreja('members')}
                className={`px-3 py-1 rounded-lg text-xs font-bold transition cursor-pointer flex items-center gap-1.5 ${
                  subTabIgreja === 'members'
                    ? 'bg-blue-600/30 text-sky-300 border border-blue-500/40'
                    : 'text-zinc-400 hover:text-zinc-200'
                }`}
              >
                <Users className="w-3.5 h-3.5" />
                <span>Membros da Igreja</span>
              </button>
              <button
                onClick={() => setSubTabIgreja('events')}
                className={`px-3 py-1 rounded-lg text-xs font-bold transition cursor-pointer flex items-center gap-1.5 ${
                  subTabIgreja === 'events'
                    ? 'bg-blue-600/30 text-sky-300 border border-blue-500/40'
                    : 'text-zinc-400 hover:text-zinc-200'
                }`}
              >
                <Calendar className="w-3.5 h-3.5" />
                <span>Cultos & Eventos (inChurch)</span>
              </button>
            </div>
          </div>
        )}

      </header>

      {/* Conteúdo Principal do Módulo Ativo */}
      <main className="max-w-6xl mx-auto px-4 sm:px-6 py-5 sm:py-8 w-full flex-1 pb-[max(1.5rem,env(safe-area-inset-bottom))]">
        <div className="mb-5 rounded-2xl bg-zinc-900/70 border border-zinc-800 px-4 py-3.5 sm:px-5">
          <p className="text-sm text-zinc-300 leading-relaxed">
            <strong className="text-white">{moduleGuides[activeModule].title}.</strong>{' '}
            {moduleGuides[activeModule].what}
          </p>
          <p className="text-xs text-zinc-500 mt-1">💡 {moduleGuides[activeModule].tip}</p>
        </div>
        
        {/* MÓDULO 1: CONTROLE DA IGREJA */}
        {activeModule === 'minha-area' && (
          <ErrorBoundary key={'minha-area'} moduleName="Minha Área">
          <MemberHome currentUser={currentUser} onOpenModule={(m) => setActiveModule(m)} />
          </ErrorBoundary>
        )}

        {activeModule === 'igreja' && canAccessIgreja && (
          <ErrorBoundary key={'igreja'} moduleName="Controle da Igreja">
          <div>
            {subTabIgreja === 'members' && <MembersManagement />}
            {subTabIgreja === 'events' && <EventsManagement />}
          </div>
          </ErrorBoundary>
        )}

        {/* MÓDULO 2: CONTROLE DE REDES (Filtrado para Supervisors ou Geral para Admin) */}
        {activeModule === 'redes' && canAccessRedes && (
          <ErrorBoundary key={'redes'} moduleName="Controle de Redes">
          <NetworksManagement currentUser={currentUser} />
          </ErrorBoundary>
        )}

        {/* MÓDULO 3: CONTROLE DE CÉLULAS */}
        {activeModule === 'celulas' && canAccessCelulas && (
          <ErrorBoundary key={'celulas'} moduleName="Controle de Células">
          <div className="space-y-4">
            <div className="flex gap-2">
              {!memberOnlyCelulas && <button onClick={() => setSubTabCelulas('celulas')} className={`px-4 py-2.5 rounded-xl text-sm font-black cursor-pointer ${subTabCelulas === 'celulas' ? 'bg-sky-600 text-white' : 'bg-zinc-900 border border-zinc-700 text-zinc-300'}`}>Células</button>}
              <button onClick={() => setSubTabCelulas('consolidacoes')} className={`px-4 py-2.5 rounded-xl text-sm font-black cursor-pointer ${subTabCelulas === 'consolidacoes' ? 'bg-amber-500 text-black' : 'bg-zinc-900 border border-zinc-700 text-zinc-300'}`}>🔥 Consolidações</button>
            </div>
            {memberOnlyCelulas || subTabCelulas === 'consolidacoes' ? <Consolidations currentUser={currentUser} /> : <CellsManagement currentUser={currentUser} />}
          </div>
          </ErrorBoundary>
        )}

        {/* MÓDULO 4: MINISTÉRIO DE LOUVOR */}
        {activeModule === 'louvor' && canAccessLouvor && (
          <ErrorBoundary key={'louvor'} moduleName="Ministério de Louvor">
          <div>
            <LouvorPortal currentUser={currentUser} />
          </div>
          </ErrorBoundary>
        )}

        {/* MÓDULO 5: TRILHAS */}
        {activeModule === 'trilhas' && canAccessTrilhas && (
          <ErrorBoundary key={'trilhas'} moduleName="Trilhas">
          <TrailsManagement currentUser={currentUser} />
          </ErrorBoundary>
        )}

        {/* MÓDULO 6: KIDS */}
        {activeModule === 'kids' && canAccessKids && (
          <ErrorBoundary key={'kids'} moduleName="Kids">
          <KidsManagement currentUser={currentUser} />
          </ErrorBoundary>
        )}

        {/* MÓDULO 7: ESCALAS */}
        {activeModule === 'escalas' && canAccessEscalas && (
          <ErrorBoundary key={'escalas'} moduleName="Escalas">
          <SchedulesManagement currentUser={currentUser} />
          </ErrorBoundary>
        )}

        {/* MÓDULO FINANCEIRO */}
        {activeModule === 'financeiro' && canAccessFinanceiro && (
          <ErrorBoundary key={'financeiro'} moduleName="Financeiro">
          <FinanceManagement currentUser={currentUser} />
          </ErrorBoundary>
        )}

        {/* MÓDULO 8: USUÁRIOS E ACESSOS */}
        {activeModule === 'usuarios' && canAccessUsuarios && (
          <ErrorBoundary key={'usuarios'} moduleName="Usuários">
          <UsersManagement currentUser={currentUser} />
          </ErrorBoundary>
        )}

        {/* INTEGRAÇÕES TÉCNICAS */}
        {activeModule === 'aparencia' && canAccessAparencia && (
          <ErrorBoundary key={'aparencia'} moduleName="Aparência">
          <AppearanceManagement />
          </ErrorBoundary>
        )}

        {activeModule === 'noticias' && canAccessIntegracoes && (<ErrorBoundary key={'noticias'} moduleName="Notícias"><NewsManagement/></ErrorBoundary>)}
        {activeModule === 'ajustes' && canAccessIntegracoes && (<ErrorBoundary key={'ajustes'} moduleName="Ajustes"><SyncAdjustments/></ErrorBoundary>)}
        {activeModule === 'integracoes' && canAccessIntegracoes && (
          <ErrorBoundary key={'integracoes'} moduleName="Integrações">
          <GitHubTab />
          </ErrorBoundary>
        )}
      </main>

      {/* Rodapé Seguro */}
      <footer className="border-t border-zinc-800/80 py-4 text-center text-xs text-zinc-500">
        <p>Igreja Nova Aliança Esperança — Sistema de Gestão Interna por Níveis de Acesso</p>
      </footer>

    </div>
  );
};
