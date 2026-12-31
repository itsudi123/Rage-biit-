import { Component, type ReactNode } from 'react';

interface State {
  hasError: boolean;
  message: string;
}

export class ErrorBoundary extends Component<{ children: ReactNode }, State> {
  state: State = { hasError: false, message: '' };

  static getDerivedStateFromError(error: Error): State {
    return { hasError: true, message: error.message || 'Something went wrong.' };
  }

  componentDidCatch(error: Error) {
    console.error('Arena ErrorBoundary caught:', error);
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="flex min-h-screen items-center justify-center bg-[#070709] p-6 text-center text-zinc-100">
          <div className="max-w-md rounded-2xl border border-white/10 bg-[#0f1014] p-8">
            <h1 className="font-display text-3xl font-extrabold text-[#ff1e3c]">Arena Reset Needed</h1>
            <p className="mt-2 text-xs text-zinc-400">{this.state.message}</p>
            <button
              onClick={() => window.location.reload()}
              className="mt-5 rounded-lg bg-[#ff1e3c] px-5 py-2.5 text-xs font-semibold text-white hover:bg-[#e11834]"
            >
              Reload Arena
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}
