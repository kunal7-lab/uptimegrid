import { Link } from 'react-router-dom';
import { Compass } from 'lucide-react';
import { PublicNavbar } from '../components/layout/PublicNavbar';
import { Button } from '../components/ui/Button';
import { Card } from '../components/ui/Card';

export function NotFoundPage() {
  return (
    <div className="min-h-screen bg-[var(--ug-bg)] text-[var(--ug-text)]">
      <PublicNavbar />
      <main className="mx-auto max-w-lg px-4 py-20 text-center">
        <Card className="p-8">
          <Compass className="mx-auto mb-4 h-12 w-12 text-[var(--ug-accent)]" aria-hidden="true" />
          <h1 className="font-display text-2xl font-bold">Route Not Found (404)</h1>
          <p className="mt-2 text-sm text-[var(--ug-text-muted)]">
            The requested operational screen does not exist.
          </p>
          <div className="mt-6 flex justify-center gap-3">
            <Link to="/">
              <Button>Back to Home</Button>
            </Link>
            <Link to="/search">
              <Button variant="outline">Search Spare Parts</Button>
            </Link>
          </div>
        </Card>
      </main>
    </div>
  );
}
