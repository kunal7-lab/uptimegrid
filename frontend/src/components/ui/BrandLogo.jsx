export function GearLightningMark({ className = 'h-6 w-6' }) {
  return (
    <svg viewBox="0 0 32 32" className={className} fill="none" aria-hidden="true">
      <path
        fill="#F59E0B"
        d="M 14.06,7.01 L 14.47,3.90 L 17.53,3.90 L 17.94,7.01 L 20.99,8.27 L 23.48,6.36 L 25.64,8.52 L 23.73,11.01 L 24.99,14.06 L 28.10,14.47 L 28.10,17.53 L 24.99,17.94 L 23.73,20.99 L 25.64,23.48 L 23.48,25.64 L 20.99,23.73 L 17.94,24.99 L 17.53,28.10 L 14.47,28.10 L 14.06,24.99 L 11.01,23.73 L 8.52,25.64 L 6.36,23.48 L 8.27,20.99 L 7.01,17.94 L 3.90,17.53 L 3.90,14.47 L 7.01,14.06 L 8.27,11.01 L 6.36,8.52 L 8.52,6.36 L 11.01,8.27 Z"
      />
      <circle cx="16" cy="16" r="5.9" fill="#080A0C" />
      <path
        fill="#FFC400"
        stroke="#080A0C"
        strokeWidth="1.6"
        strokeLinejoin="round"
        paintOrder="stroke"
        d="M 17.5,7.2 L 10.6,17.1 L 15.6,17.1 L 14.3,24.8 L 21.4,14.9 L 16.4,14.9 Z"
      />
    </svg>
  );
}

export function BrandLogo({ compact = false, className = '' }) {
  return (
    <span className={`inline-flex items-center gap-2.5 select-none ${className}`}>
      <span
        className="relative inline-flex h-9 w-9 items-center justify-center border border-(--ug-accent) bg-[#080A0C]"
        aria-hidden="true"
      >
        <GearLightningMark className="h-6.5 w-6.5" />
      </span>
      {!compact && (
        <span className="flex flex-col leading-none">
          <span className="font-display text-base font-bold tracking-wider text-(--ug-text)">
            UPTIME<span className="text-(--ug-accent)">GRID</span>
          </span>
          <span className="font-mono text-[10px] uppercase tracking-[0.18em] text-(--ug-text-muted)">
            RECOVERY NETWORK
          </span>
        </span>
      )}
    </span>
  );
}
