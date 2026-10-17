import { Component, type ReactNode } from 'react';

/**
 * If any screen crashes, show a way back instead of a blank page. Training data lives in
 * storage, not in the screen, so reloading never loses anything.
 */
export class ErrorBoundary extends Component<{ children: ReactNode }, { error: Error | null }> {
  state = { error: null as Error | null };
  static getDerivedStateFromError(error: Error) {
    return { error };
  }
  componentDidCatch(error: Error) {
    console.error('ANVIL crashed', error);
  }
  render() {
    if (!this.state.error) return this.props.children;
    return (
      <div className="h-[100dvh] flex flex-col items-center justify-center text-center px-8 bg-ground">
        <div className="display text-[22px] text-ink">Something went wrong</div>
        <p className="text-[15px] text-muted mt-2 max-w-[300px]">Your training is saved. Reload to carry on.</p>
        <button onClick={() => location.reload()} className="btn btn-primary mt-6 h-12 px-6 rounded-[14px] font-semibold">
          Reload
        </button>
        <p className="text-[12px] text-dim mt-6 max-w-[320px] break-words">{String(this.state.error.message).slice(0, 200)}</p>
      </div>
    );
  }
}
