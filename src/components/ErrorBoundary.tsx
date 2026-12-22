import React from 'react';
import { AlertTriangle, RefreshCw } from 'lucide-react';

interface ErrorBoundaryProps {
  moduleName: string;
  children: React.ReactNode;
}

interface ErrorBoundaryState {
  error: Error | null;
}

/**
 * Rede de segurança do painel: se um módulo quebrar na renderização,
 * mostra um cartão de erro com botão de tentar de novo em vez de
 * derrubar o painel inteiro numa tela preta.
 */
export class ErrorBoundary extends React.Component<ErrorBoundaryProps, ErrorBoundaryState> {
  state: ErrorBoundaryState = { error: null };

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return { error };
  }

  componentDidCatch(error: Error) {
    console.error(`Erro no módulo ${this.props.moduleName}:`, error);
  }

  render() {
    if (!this.state.error) return this.props.children;
    return (
      <div className="py-16 px-6 text-center space-y-4 bg-zinc-900/60 rounded-3xl border border-red-900/50">
        <AlertTriangle className="w-10 h-10 text-red-400 mx-auto" />
        <h3 className="text-base font-bold text-zinc-100">
          O módulo {this.props.moduleName} encontrou um erro
        </h3>
        <p className="text-xs text-zinc-400 max-w-md mx-auto">
          O restante do painel continua funcionando. Toque em tentar de novo;
          se persistir, avise o administrador com o nome deste módulo.
        </p>
        <button
          onClick={() => this.setState({ error: null })}
          className="px-4 py-2.5 rounded-xl bg-amber-500 hover:bg-amber-400 text-zinc-950 text-xs font-bold transition inline-flex items-center gap-2 cursor-pointer"
        >
          <RefreshCw className="w-4 h-4" />
          Tentar de novo
        </button>
      </div>
    );
  }
}
