import React from 'react';
import { AlertTriangle, RefreshCw } from 'lucide-react';
import { FIREBASE_PROJECT_ID } from '../firebase';

interface ErrorBoundaryState {
  hasError: boolean;
  message: string;
  isPermissionError: boolean;
  isQuotaError: boolean;
}

export class ErrorBoundary extends React.Component<
  { children: React.ReactNode },
  ErrorBoundaryState
> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = {
      hasError: false,
      message: '',
      isPermissionError: false,
      isQuotaError: false,
    };
  }

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    const raw = error?.message || 'Error inesperado';
    const lower = raw.toLowerCase();
    const isPermissionError =
      lower.includes('permission') || lower.includes('insufficient');
    const isQuotaError = lower.includes('quota exceeded');
    return {
      hasError: true,
      message: raw,
      isPermissionError,
      isQuotaError,
    };
  }

  componentDidCatch(error: Error): void {
    console.error('Wohrx BDC ErrorBoundary:', error);
  }

  render() {
    if (!this.state.hasError) {
      return this.props.children;
    }

    return (
      <div className="min-h-screen bg-[#f5f7fb] flex items-center justify-center p-6">
        <div className="max-w-lg w-full bg-white border border-slate-200/90 rounded-2xl overflow-hidden shadow-xs">
          <div aria-hidden="true" className="h-1.5 w-full wohrx-top-strip" />
          <div className="p-6 space-y-4">
          <div className="flex items-start gap-3">
            <AlertTriangle className="w-5 h-5 text-amber-600 shrink-0 mt-0.5" />
            <div>
              <h1 className="text-base font-semibold text-[#003f9b]">
                {this.state.isPermissionError
                  ? 'No se pudo acceder a los datos compartidos'
                  : this.state.isQuotaError
                    ? 'Se alcanzó el límite diario gratuito de Firestore'
                    : 'Ocurrió un inconveniente al cargar Wohrx BDC'}
              </h1>
              <p className="mt-1.5 text-sm text-slate-600 leading-relaxed">
                {this.state.isPermissionError
                  ? `Verificá que hayas publicado las reglas de seguridad (firestore.rules) en tu proyecto "${FIREBASE_PROJECT_ID}" y que tu correo esté habilitado.`
                  : this.state.isQuotaError
                    ? 'El límite diario del plan gratuito (Spark) se restablece a las 00:00 (hora del Pacífico). Podés revisar el uso en la consola de Firebase.'
                    : 'Recargá la página para volver a intentarlo.'}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => window.location.reload()}
            className="inline-flex items-center gap-2 px-4 py-2 text-sm font-semibold text-white bg-[#003f9b] hover:bg-[#003078] rounded-lg transition-colors"
          >
            <RefreshCw className="w-4 h-4" />
            <span>Recargar aplicación</span>
          </button>
          </div>
        </div>
      </div>
    );
  }
}
