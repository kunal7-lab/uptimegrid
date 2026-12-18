import { Link } from 'react-router-dom';
import { BrandLogo } from '../ui/BrandLogo';

export function Footer() {
  return (
    <footer className="border-t border-[var(--ug-border)] bg-[var(--ug-surface)]">
      <div className="mx-auto grid max-w-7xl gap-8 px-4 py-12 sm:px-6 md:grid-cols-4">
        <div className="md:col-span-2">
          <BrandLogo />
          <p className="mt-3 max-w-md text-sm text-[var(--ug-text-muted)]">
            Industrial Emergency Response &amp; Resource Sharing Network. Built by{' '}
            <span className="font-semibold text-[var(--ug-text)]">Team Apex Squad</span> for
            Junction 2027, Nagpur. Every Minute Matters.
          </p>
          <p className="mt-3 font-mono text-xs text-[var(--ug-text-muted)]">
            Operational recovery focus: MIDC Hingna • MIHAN • Butibori MIDC • Kalmeshwar
          </p>
        </div>

        <div>
          <h3 className="font-display text-xs font-bold uppercase tracking-widest text-[var(--ug-text)]">
            Discovery &amp; Network
          </h3>
          <ul className="mt-3 space-y-2 text-sm text-[var(--ug-text-muted)]">
            <li>
              <Link to="/search" className="hover:text-[var(--ug-accent)]">
                Spare-Part Search
              </Link>
            </li>
            <li>
              <Link to="/suppliers" className="hover:text-[var(--ug-accent)]">
                Supplier Network Map
              </Link>
            </li>
            <li>
              <Link to="/app/resources" className="hover:text-[var(--ug-accent)]">
                Resource Sharing
              </Link>
            </li>
            <li>
              <Link to="/app/emergency/new" className="hover:text-[var(--ug-accent)]">
                Emergency SOS
              </Link>
            </li>
          </ul>
        </div>

        <div>
          <h3 className="font-display text-xs font-bold uppercase tracking-widest text-[var(--ug-text)]">
            Operations Access
          </h3>
          <ul className="mt-3 space-y-2 text-sm text-[var(--ug-text-muted)]">
            <li>
              <Link to="/login" className="hover:text-[var(--ug-accent)]">
                Operator Sign In
              </Link>
            </li>
            <li>
              <Link to="/register" className="hover:text-[var(--ug-accent)]">
                Register Organization
              </Link>
            </li>
            <li>
              <Link to="/app" className="hover:text-[var(--ug-accent)]">
                Mission Control
              </Link>
            </li>
          </ul>
        </div>
      </div>

      <div className="border-t border-[var(--ug-border)] px-4 py-4 sm:px-6">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-2 text-xs text-[var(--ug-text-muted)]">
          <span>UPTIMEGRID • Industrial Operational Recovery Platform</span>
          <span className="font-mono">
            Demonstration seed profiles are clearly labeled synthetic entities.
          </span>
        </div>
      </div>
    </footer>
  );
}
