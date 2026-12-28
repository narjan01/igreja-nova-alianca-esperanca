import React, { useState } from 'react';
import { getSupabase, getSupabaseConfig } from '../lib/supabase';
import {
  Database,
  ShieldCheck,
  CheckCircle2,
  AlertCircle,
  RefreshCw,
  Lock,
} from 'lucide-react';

// Aba de integrações: somente status.
// Por segurança, esta tela NÃO pede nem guarda token do GitHub,
// chave do Supabase ou qualquer credencial. Configuração e segredos
// vivem nas variáveis de ambiente do Cloudflare/Supabase, fora do site.
export const GitHubTab: React.FC = () => {
  const [testing, setTesting] = useState(false);
  const [testResult, setTestResult] = useState<string | null>(null);
  const [syncing, setSyncing] = useState(false);
  const [syncResult, setSyncResult] = useState<string | null>(null);

  const handleSyncNow = async () => {
    setSyncing(true); setSyncResult(null);
    try {
      const supabase = getSupabase();
      if (!supabase) { setSyncResult('Supabase não configurado.'); return; }
      const { data, error } = await supabase.functions.invoke('sync-now');
      if (error) {
        let msg = error.message;
        try { const body = await (error as any).context?.json(); if (body?.error) msg = body.error; } catch { /* mantém */ }
        setSyncResult(msg);
      } else {
        setSyncResult(data?.message || 'Sincronização iniciada.');
      }
    } catch (e: any) {
      setSyncResult(`Erro ao sincronizar: ${e.message}`);
    } finally { setSyncing(false); }
  };
  const { isConfigured } = getSupabaseConfig();

  const handleTestConnection = async () => {
    setTesting(true);
    setTestResult(null);
    try {
      const supabase = getSupabase();
      if (!supabase) {
        setTestResult('Supabase não configurado nas variáveis de ambiente do site.');
        return;
      }
      // Consulta pública e inofensiva: só confirma que o banco responde.
      const { error } = await supabase.from('events').select('id').limit(1);
      if (error) {
        setTestResult(`Banco respondeu com erro: ${error.message}`);
      } else {
        setTestResult('Conexão com o Supabase funcionando.');
      }
    } catch (e: any) {
      setTestResult(`Erro ao conectar: ${e.message}`);
    } finally {
      setTesting(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="bg-zinc-900/80 border border-emerald-500/30 rounded-3xl p-6 space-y-4">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-2xl bg-emerald-500/10 border border-emerald-500/30 flex items-center justify-center">
            <RefreshCw className="w-5 h-5 text-emerald-400" />
          </div>
          <div>
            <h3 className="text-base font-black text-white">Sincronizar com a inChurch agora</h3>
            <p className="text-xs text-zinc-400">Normalmente roda sozinho a cada 2 horas (eventos, células, membros, participantes, pregações do YouTube e financeiro). Toque para atualizar já — leva de 1 a 3 minutos.</p>
          </div>
        </div>
        <button onClick={handleSyncNow} disabled={syncing}
          className="inline-flex items-center gap-2 px-5 py-3 rounded-xl bg-emerald-600 hover:bg-emerald-500 disabled:opacity-60 text-white text-sm font-black transition cursor-pointer">
          <RefreshCw className={`w-4 h-4 ${syncing ? 'animate-spin' : ''}`} />
          {syncing ? 'Iniciando...' : 'Sincronizar agora'}
        </button>
        {syncResult && (
          <div className="flex items-start gap-2 text-xs text-zinc-300 bg-zinc-950 border border-zinc-800 rounded-2xl p-3.5">
            {syncResult.startsWith('Sincronização iniciada') ? (
              <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
            ) : (
              <AlertCircle className="w-4 h-4 text-amber-400 shrink-0" />
            )}
            <span>{syncResult}</span>
          </div>
        )}
      </div>

      <div className="bg-zinc-900/80 border border-zinc-800 rounded-3xl p-6 space-y-4">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-2xl bg-blue-500/10 border border-blue-500/30 flex items-center justify-center">
            <Database className="w-5 h-5 text-sky-400" />
          </div>
          <div>
            <h3 className="text-base font-black text-white">Banco de Dados (Supabase)</h3>
            <p className="text-xs text-zinc-400">
              {isConfigured
                ? 'Configurado pelas variáveis de ambiente do site.'
                : 'Não configurado: defina VITE_SUPABASE_URL e VITE_SUPABASE_ANON_KEY no Cloudflare Pages.'}
            </p>
          </div>
        </div>

        <button
          onClick={handleTestConnection}
          disabled={testing}
          className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-500 disabled:opacity-60 text-white text-xs font-bold transition cursor-pointer"
        >
          <RefreshCw className={`w-4 h-4 ${testing ? 'animate-spin' : ''}`} />
          {testing ? 'Testando...' : 'Testar conexão'}
        </button>

        {testResult && (
          <div className="flex items-start gap-2 text-xs text-zinc-300 bg-zinc-950 border border-zinc-800 rounded-2xl p-3.5">
            {testResult.startsWith('Conexão') ? (
              <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
            ) : (
              <AlertCircle className="w-4 h-4 text-amber-400 shrink-0" />
            )}
            <span>{testResult}</span>
          </div>
        )}
      </div>

      <div className="bg-zinc-900/80 border border-zinc-800 rounded-3xl p-6 space-y-3">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-2xl bg-emerald-500/10 border border-emerald-500/30 flex items-center justify-center">
            <ShieldCheck className="w-5 h-5 text-emerald-400" />
          </div>
          <h3 className="text-base font-black text-white">Regras de segurança</h3>
        </div>
        <ul className="text-xs sm:text-sm text-zinc-400 space-y-2 list-disc pl-5">
          <li className="flex items-start gap-2 list-none -ml-5">
            <Lock className="w-3.5 h-3.5 mt-0.5 text-zinc-500 shrink-0" />
            <span>Nunca cole token, senha ou chave secreta nesta tela, no chat ou no código.</span>
          </li>
          <li>Login do painel é por e-mail e senha pessoais (Supabase Auth), com cargo definido pelo administrador.</li>
          <li>Dados de membros e células só são lidos por quem está logado e tem cargo liberado (RLS no banco).</li>
          <li>Segredos de integração (inChurch, Cloudflare) ficam só nas variáveis de ambiente, fora do repositório.</li>
        </ul>
      </div>
    </div>
  );
};
