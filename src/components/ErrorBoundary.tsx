import { Component, type ErrorInfo, type ReactNode } from 'react';
import { AlertTriangle, RotateCcw } from 'lucide-react';
import { formatAppErrorMessage } from '../utils/authHelpers';

interface Props {
  children: ReactNode;
}

interface State {
  hasError: boolean;
  errorMessage: string;
}

export class ErrorBoundary extends Component<Props, State> {
  public state: State = {
    hasError: false,
    errorMessage: '',
  };

  public static getDerivedStateFromError(error: Error): State {
    return {
      hasError: true,
      errorMessage: formatAppErrorMessage(error),
    };
  }

  public componentDidCatch(error: Error, errorInfo: ErrorInfo) {
    console.error('Uncaught error:', error, errorInfo);
  }

  private handleReset = () => {
    this.setState({ hasError: false, errorMessage: '' });
  };

  public render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen bg-[#0B0E0D] flex items-center justify-center p-6">
          <div className="max-w-lg w-full bento-card rounded-2xl p-6 space-y-4">
            <div className="flex items-center gap-3 text-rose-400">
              <AlertTriangle className="w-6 h-6 shrink-0" />
              <h1 className="text-lg font-bold text-[#F9FAFB]">
                Tizimda kutilmagan xatolik yuz berdi
              </h1>
            </div>
            <p className="text-sm text-[#8E9694] leading-relaxed">
              So‘rovni bajarishda texnik muammo chiqdi. Sahifani yangilab qayta urinib ko‘ring.
            </p>
            <div className="bg-[#0B0E0D] border border-[#232927] rounded-xl p-3 text-xs font-mono-num text-[#F9FAFB] overflow-x-auto max-h-40">
              {this.state.errorMessage}
            </div>
            <button
              type="button"
              onClick={this.handleReset}
              className="inline-flex items-center gap-2 px-4 py-2.5 text-sm font-bold text-[#06130B] bg-[#22C55E] hover:bg-[#16A34A] rounded-xl transition-colors"
            >
              <RotateCcw className="w-4 h-4" />
              Qayta yuklash
            </button>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
