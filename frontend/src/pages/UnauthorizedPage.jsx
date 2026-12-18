import { Link } from 'react-router-dom';
import { ShieldOff } from 'lucide-react';
import { PublicNavbar } from '../components/layout/PublicNavbar';
import { Button } from '../components/ui/Button';
import { Card } from '../components/ui/Card';

export function UnauthorizedPage() {
  return (
    <div className="min-h-screen bg-[var(--ug-bg)] text-[var(--ug-text)]">
      <PublicNavbar />
      <main className="mx-auto max-w-lg px-4 py-20 text-center">
        <Card className="p-8">
          <ShieldOff className="mx-auto mb-4 h-12 w-12 text-[var(--ug-emergency)]" aria-hidden="true" />
          <h1 className="font-display text-2xl font-bold">Access Restricted (403)</h1>
          <p className="mt-2 text-sm text-[var(--ug-text-muted)]">
            Your assigned operational role does not have permission to open this workspace module.
          </p>
          <div className="mt-6 flex justify-center gap-3">
            <Link to="/app">
              <Button>Return to Workspace</Button>
            </Link>
            <Link to="/">
              <Button variant="outline">Landing Page</Button>
            </Link>
          </div>
        </Card>
      </main>
    </div>
  );
}
