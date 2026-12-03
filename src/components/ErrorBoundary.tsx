import { Component, type ErrorInfo, type ReactNode } from 'react';
import { TriangleAlert, RotateCcw } from 'lucide-react';

interface Props {
  name: string;
  children: ReactNode;
  /** Ação extra de recuperação (ex.: apagar a montagem salva que causou o erro). */
  onReset?: () => void;
}
interface State {
  error: Error | null;
}

/**
 * Isola cada tela: se a Pista quebrar, a Bancada e as Lições continuam
 * funcionando, e o aluno vê uma mensagem com botão para tentar de novo.
 */
export class ErrorBoundary extends Component<Props, State> {
  state: State = { error: null };

  static getDerivedStateFromError(error: Error): State {
    return { error };
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error(`[${this.props.name}]`, error, info.componentStack);
  }

  private retry = () => {
    this.props.onReset?.();
    this.setState({ error: null });
  };

  render() {
    if (!this.state.error) return this.props.children;
    return (
      <div role="alert" className="m-6 max-w-xl mx-auto bg-box ring-1 ring-zebra/60 rounded-xl p-5 text-sm text-chalk space-y-3">
        <div className="font-display text-lg font-bold flex items-center gap-2">
          <TriangleAlert className="w-5 h-5 text-zebra" /> {this.props.name}: algo deu errado
        </div>
        <p className="text-fog leading-relaxed">
          As outras telas continuam funcionando. Se o problema voltar, avise o professor com a mensagem abaixo.
        </p>
        <pre className="font-mono text-[12px] bg-poco rounded-md p-2 whitespace-pre-wrap break-words text-zebra">{this.state.error.message}</pre>
        <button onClick={this.retry} className="h-8 px-3 rounded-md bg-chalk hover:bg-white text-asfalto font-semibold text-xs flex items-center gap-1.5">
          <RotateCcw className="w-3.5 h-3.5" /> Tentar de novo
        </button>
      </div>
    );
  }
}
