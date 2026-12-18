import { Component } from 'react';
import { AlertOctagon, RotateCcw } from 'lucide-react';
import { Button } from './Button';

export class ErrorBoundary extends Component {
  constructor(props) {
    super(props);
    this.state = { hasError: false };
  }

  static getDerivedStateFromError() {
    return { hasError: true };
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="flex min-h-[60vh] flex-col items-center justify-center p-6 text-center">
          <AlertOctagon className="mb-4 h-12 w-12 text-[var(--ug-emergency)]" aria-hidden="true" />
          <h2 className="font-display text-xl font-bold text-[var(--ug-text)]">
            Operational Interface Error
          </h2>
          <p className="mt-2 max-w-md text-sm text-[var(--ug-text-muted)]">
            An unexpected rendering issue occurred. Reload the interface to continue safely.
          </p>
          <Button
            className="mt-6"
            onClick={() => {
              this.setState({ hasError: false });
              window.location.reload();
            }}
          >
            <RotateCcw className="h-4 w-4" aria-hidden="true" />
            Reload Interface
          </Button>
        </div>
      );
    }

    return this.props.children;
  }
}
