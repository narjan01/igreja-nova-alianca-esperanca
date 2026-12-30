import React, { useState } from 'react';
import { AuthService } from '../lib/authService';
import { VisitorSignupForm, MemberSignupForm } from './SignupForms';
import { AuthUser } from '../types';
import { 
  Lock, 
  User, 
  ArrowLeft, 
  Eye, 
  EyeOff, 
  AlertCircle
} from 'lucide-react';

interface LoginPageProps {
  onLoginSuccess: (user: AuthUser) => void;
  onBackToSite: () => void;
}

export const LoginPage: React.FC<LoginPageProps> = ({ onLoginSuccess, onBackToSite }) => {
  const [identifier, setIdentifier] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [mode, setMode] = useState<'login' | 'visitor' | 'member' | 'first' | 'code'>('login');
  const [code, setCode] = useState('');
  const [newPass, setNewPass] = useState('');
  const [confirmPass, setConfirmPass] = useState('');

  const startFirstAccess = async (email: string) => {
    const check = await AuthService.firstAccess('check', { email });
    if (check?.isMember && !check?.hasUser) {
      const started = await AuthService.firstAccess('start', { email });
      if (started?.error) { setError(started.error); return false; }
      setMode('first'); setNotice('Você já é membro! Enviamos um código para o seu e-mail para configurar o primeiro acesso.');
      return true;
    }
    if (check?.googleOnly) {
      const started = await AuthService.firstAccess('start', { email });
      if (started?.error) { setError(started.error); return false; }
      setMode('first'); setNotice('Sua conta foi criada com o Google e não possui senha. Enviamos um código para criar uma senha, ou volte e use o Google.');
      return true;
    }
    return false;
  };

  const handleForgotPassword = async () => {
    setError(null); setNotice(null);
    if (await startFirstAccess(identifier.trim().toLowerCase())) return;
    const result = await AuthService.requestPasswordReset(identifier);
    if (result.success) setNotice(result.message);
    else setError(result.message);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!identifier.trim() || !password.trim()) {
      setError('Por favor, informe seu e-mail e sua senha.');
      return;
    }

    setLoading(true);
    setError(null);

    const result = await AuthService.login(identifier, password);
    if (result.success && result.user) { setLoading(false); onLoginSuccess(result.user); return; }
    const email = identifier.trim().toLowerCase();
    const check = await AuthService.firstAccess('check', { email });
    setLoading(false);
    if (check?.googleOnly) {
      setError('Este e-mail foi criado com acesso ao Google e não possui senha. Tente usar o método Google ou clique em Esqueci minha senha.');
      return;
    }
    if (check?.isMember && !check?.hasUser) { await startFirstAccess(email); return; }
    setError(result.message || 'Credenciais inválidas.');
  };

  return (
    <div className="min-h-screen bg-zinc-950 text-zinc-100 flex flex-col justify-between font-sans selection:bg-blue-500/30 selection:text-blue-200">
      
      {/* Top Header com botão de voltar */}
      <header className="max-w-6xl w-full mx-auto p-4 sm:p-6 flex items-center justify-between">
        <button
          onClick={onBackToSite}
          className="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl bg-zinc-900 hover:bg-zinc-800 text-zinc-300 hover:text-white border border-zinc-800 text-xs font-semibold transition cursor-pointer"
        >
          <ArrowLeft className="w-4 h-4 text-sky-400" />
          <span>Voltar ao Site da Igreja</span>
        </button>

        <span className="text-xs text-zinc-500 font-mono hidden sm:inline">
          Painel de Acesso Seguro • INA Esperança
        </span>
      </header>

      {/* Conteúdo Central */}
      <main className={`${mode === 'member' ? 'max-w-2xl' : 'max-w-md'} w-full mx-auto px-4 py-8 space-y-6`}>
        
        {/* Card do Formulário de Login */}
        <div className="bg-zinc-900/90 border border-blue-900/40 rounded-3xl p-6 sm:p-8 shadow-2xl space-y-6 backdrop-blur-md">
          
          {/* Logo e Cabeçalho */}
          <div className="text-center space-y-2">
            <div className="w-16 h-16 mx-auto flex items-center justify-center p-1">
              <img 
                src="/logo.png" 
                alt="Logo Nova Aliança Esperança" 
                className="w-full h-full object-contain filter drop-shadow-[0_2px_12px_rgba(29,78,216,0.6)]" 
              />
            </div>

            <h1 className="text-xl sm:text-2xl font-black text-white tracking-tight">
              Painel de Gestão Interna
            </h1>
            
            <p className="text-xs text-zinc-400">
              Área do Membro — liderança, membros e visitantes da Nova Aliança Esperança.
            </p>
          </div>

          {mode === 'first' && (
            <form className="space-y-4" onSubmit={async (e) => {
              e.preventDefault(); setError(null);
              if (newPass !== confirmPass) { setError('As senhas não conferem.'); return; }
              setLoading(true);
              const r = await AuthService.firstAccess('complete', { email: identifier.trim().toLowerCase(), code, password: newPass });
              setLoading(false);
              if (r?.error) { setError(r.error); return; }
              setMode('login'); setPassword(''); setNotice(r?.message || 'Usuário cadastrado! Tente logar com seu e-mail e senha.');
            }}>
              <h2 className="text-lg font-black text-white text-center">Configurar primeiro acesso</h2>
              <p className="text-xs text-zinc-400 text-center">Informe o código enviado para <b>{identifier}</b> e crie sua senha.</p>
              <input required inputMode="numeric" maxLength={6} placeholder="Código de 6 dígitos" value={code}
                onChange={(e) => setCode(e.target.value.replace(/\D/g, ''))}
                className="w-full bg-zinc-950 border border-zinc-800 text-white rounded-2xl px-4 py-3 text-center text-lg tracking-[6px] focus:outline-none focus:border-blue-500" />
              <input required type="password" minLength={8} placeholder="Criar senha (mínimo 8 caracteres)" value={newPass}
                onChange={(e) => setNewPass(e.target.value)}
                className="w-full bg-zinc-950 border border-zinc-800 text-white rounded-2xl px-4 py-3 text-sm focus:outline-none focus:border-blue-500" />
              <input required type="password" minLength={8} placeholder="Confirmar senha" value={confirmPass}
                onChange={(e) => setConfirmPass(e.target.value)}
                className="w-full bg-zinc-950 border border-zinc-800 text-white rounded-2xl px-4 py-3 text-sm focus:outline-none focus:border-blue-500" />
              <button disabled={loading} className="w-full py-3.5 rounded-2xl bg-blue-600 text-white text-sm font-bold cursor-pointer disabled:opacity-50">
                {loading ? 'Cadastrando...' : 'Cadastrar minha senha'}
              </button>
              <button type="button" onClick={() => startFirstAccess(identifier.trim().toLowerCase())}
                className="w-full text-center text-xs font-semibold text-sky-400 cursor-pointer">Reenviar código</button>
              <button type="button" onClick={() => setMode('login')}
                className="w-full text-center text-xs font-semibold text-zinc-400 cursor-pointer">Voltar ao login</button>
            </form>
          )}
          {mode === 'code' && (
            <form className="space-y-4" onSubmit={async (e) => {
              e.preventDefault(); setError(null); setLoading(true);
              const r = await AuthService.verifyEmailCode(identifier, code);
              setLoading(false);
              if (r.success && r.user) onLoginSuccess(r.user);
              else setError(r.message || 'Código incorreto ou expirado.');
            }}>
              <h2 className="text-lg font-black text-white text-center">Entrar com código</h2>
              <p className="text-xs text-zinc-400 text-center">Informe o código enviado para <b>{identifier}</b>.</p>
              <input required inputMode="numeric" maxLength={6} placeholder="Código de 6 dígitos" value={code}
                onChange={(e) => setCode(e.target.value.replace(/\D/g, ''))}
                className="w-full bg-zinc-950 border border-zinc-800 text-white rounded-2xl px-4 py-3 text-center text-lg tracking-[6px] focus:outline-none focus:border-blue-500" />
              <button disabled={loading} className="w-full py-3.5 rounded-2xl bg-blue-600 text-white text-sm font-bold cursor-pointer disabled:opacity-50">
                {loading ? 'Entrando...' : 'Entrar'}
              </button>
              <button type="button" onClick={async () => { const r = await AuthService.sendEmailCode(identifier); setNotice(r.message); }}
                className="w-full text-center text-xs font-semibold text-sky-400 cursor-pointer">Reenviar código</button>
              <button type="button" onClick={() => setMode('login')}
                className="w-full text-center text-xs font-semibold text-zinc-400 cursor-pointer">Voltar ao login</button>
            </form>
          )}
          {mode === 'visitor' && <VisitorSignupForm onBack={() => setMode('login')} />}
          {mode === 'member' && <MemberSignupForm onBack={() => setMode('login')} />}

          {/* Mensagem de Erro */}
          {error && (
            <div className="p-3.5 rounded-2xl bg-rose-500/10 border border-rose-500/30 text-rose-300 text-xs flex items-center gap-2.5 animate-in fade-in">
              <AlertCircle className="w-4 h-4 text-rose-400 shrink-0" />
              <span>{error}</span>
            </div>
          )}

          {/* Formulário de Login */}
          {mode === 'login' && (
          <form onSubmit={handleSubmit} className="space-y-4">
            
            {/* Campo E-mail */}
            <div className="space-y-1.5">
              <label className="text-xs font-bold text-zinc-300 block">
                E-mail da Liderança
              </label>
              <div className="relative">
                <div className="absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none text-zinc-500">
                  <User className="w-4 h-4" />
                </div>
                <input
                  type="email"
                  autoComplete="email"
                  autoFocus
                  required
                  placeholder="seu-email@exemplo.com"
                  value={identifier}
                  onChange={(e) => {
                    setIdentifier(e.target.value);
                    setError(null);
                  }}
                  className="w-full bg-zinc-950 border border-zinc-800 text-white rounded-2xl pl-10 pr-3.5 py-3 text-sm placeholder:text-zinc-600 focus:outline-none focus:border-blue-500 transition"
                />
              </div>
            </div>

            {/* Campo Senha */}
            <div className="space-y-1.5">
              <label className="text-xs font-bold text-zinc-300 block">
                Senha de Acesso
              </label>
              <div className="relative">
                <div className="absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none text-zinc-500">
                  <Lock className="w-4 h-4" />
                </div>
                <input
                  type={showPassword ? 'text' : 'password'}
                  required
                  placeholder="Digite sua senha..." autoComplete="current-password"
                  value={password}
                  onChange={(e) => {
                    setPassword(e.target.value);
                    setError(null);
                  }}
                  className="w-full bg-zinc-950 border border-zinc-800 text-white rounded-2xl pl-10 pr-10 py-3 text-sm placeholder:text-zinc-600 focus:outline-none focus:border-blue-500 transition"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword(!showPassword)}
                  className="absolute inset-y-0 right-0 pr-3.5 flex items-center text-zinc-500 hover:text-zinc-300 transition cursor-pointer"
                  tabIndex={-1}
                >
                  {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
            </div>

            {/* Botão Entrar */}
            <button
              type="submit"
              disabled={loading}
              className="w-full py-3.5 rounded-2xl bg-gradient-to-r from-blue-600 to-sky-600 hover:from-blue-500 hover:to-sky-500 text-white text-sm font-bold shadow-lg shadow-blue-950/60 transition cursor-pointer disabled:opacity-50"
            >
              {loading ? 'Validando acesso...' : 'Entrar no Painel'}
            </button>
                        <button
                type="button"
                onClick={handleForgotPassword}
                className="w-full text-center text-xs font-semibold text-sky-400 hover:text-sky-300 transition cursor-pointer pt-1"
              >
                Esqueci minha senha
              </button>
              {notice && (
                <p className="text-xs text-emerald-300 bg-emerald-950/50 border border-emerald-500/30 rounded-xl px-3 py-2.5 text-center">{notice}</p>
              )}
              <button type="button" onClick={async () => {
                  setError(null); setNotice(null);
                  if (!identifier.includes('@')) { setError('Informe seu e-mail acima para receber o código.'); return; }
                  setLoading(true);
                  const r = await AuthService.sendEmailCode(identifier);
                  setLoading(false);
                  if (r.success) { setMode('code'); setNotice(r.message); } else setError(r.message);
                }}
                className="w-full py-3 rounded-2xl border border-sky-500 text-sky-300 text-sm font-black transition cursor-pointer">
                Entrar com código no e-mail
              </button>
              <button type="button" onClick={async () => {
                  const r = await AuthService.loginWithGoogle();
                  if (!r.success) setError(r.message || 'Login com Google indisponível.');
                }}
                className="w-full py-3 rounded-2xl bg-white text-zinc-900 text-sm font-black transition cursor-pointer flex items-center justify-center gap-2">
                <span className="font-black">G</span> Entrar com Google
              </button>
              <div className="flex items-center gap-3 pt-2">
                <div className="h-px bg-zinc-800 flex-1" />
                <span className="text-[11px] text-zinc-500 font-bold">AINDA NÃO TEM ACESSO?</span>
                <div className="h-px bg-zinc-800 flex-1" />
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <button type="button" onClick={async () => {
                    if (identifier.includes('@') && await startFirstAccess(identifier.trim().toLowerCase())) return;
                    setMode('member');
                  }}
                  className="rounded-xl bg-blue-600 hover:bg-blue-500 text-white font-black py-3 text-sm transition cursor-pointer">
                  Desejo me tornar membro
                </button>
                <button type="button" onClick={() => setMode('visitor')}
                  className="rounded-xl bg-amber-500 hover:bg-amber-400 text-zinc-950 font-black py-3 text-sm transition cursor-pointer">
                  Sou visitante
                </button>
              </div>
            </form>
          )}

        </div>

      </main>

      {/* Footer */}
      <footer className="max-w-6xl w-full mx-auto p-4 text-center text-xs text-zinc-600">
        <p>&copy; {new Date().getFullYear()} Igreja Nova Aliança Esperança — Área do Membro</p>
      </footer>

    </div>
  );
};
