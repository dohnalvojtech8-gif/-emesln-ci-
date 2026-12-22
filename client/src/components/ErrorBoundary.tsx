import { Component, type ReactNode } from 'react';
import { ErrorState } from './States';

/** Chyba v jedné stránce nesmí shodit celou aplikaci na prázdnou obrazovku. Přechodem jinam (resetKey) zmizí. */
export class ErrorBoundary extends Component<{ children: ReactNode; resetKey?: string }, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  componentDidUpdate(before: { resetKey?: string }) {
    if (this.state.failed && before.resetKey !== this.props.resetKey) this.setState({ failed: false });
  }
  render() {
    if (!this.state.failed) return this.props.children;
    return <ErrorState title={navigator.onLine ? 'Tahle stránka se nepovedla otevřít' : 'Jsi bez připojení k internetu'} onRetry={() => window.location.reload()} />;
  }
}
