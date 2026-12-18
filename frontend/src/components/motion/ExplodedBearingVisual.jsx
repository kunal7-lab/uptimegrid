import { useRef, useState } from 'react';
import { motion, useReducedMotion, useScroll, useTransform } from 'framer-motion';
import { Layers, RotateCw } from 'lucide-react';

const BALL_ANGLES = [0, 45, 90, 135, 180, 225, 270, 315];

export function ExplodedBearingVisual() {
  const containerRef = useRef(null);
  const prefersReducedMotion = useReducedMotion();
  const [manualExploded, setManualExploded] = useState(true);

  const { scrollYProgress } = useScroll({
    target: containerRef,
    offset: ['start start', 'end start'],
  });

  // Scroll-driven assembly: starts exploded at hero top, compresses gently as user scrolls down
  const scrollOffset = useTransform(scrollYProgress, [0, 0.7], [1, 0.15]);

  const activeFactor = prefersReducedMotion ? (manualExploded ? 1 : 0) : undefined;
  const spread = manualExploded ? 1 : 0.12;

  const layerShift = (basePx) => {
    if (prefersReducedMotion) {
      return activeFactor * basePx;
    }
    return basePx * spread;
  };

  return (
    <div
      ref={containerRef}
      className="relative flex flex-col items-center justify-center border border-[var(--ug-border)] bg-[var(--ug-surface)]/90 p-4 sm:p-6 ug-blueprint-grid overflow-hidden"
    >
      {/* Top Blueprint Telemetry Header */}
      <div className="mb-3 flex w-full items-center justify-between gap-2 border-b border-[var(--ug-border)] pb-2.5">
        <div className="flex items-center gap-2">
          <span className="h-2 w-2 bg-[var(--ug-accent)]" aria-hidden="true" />
          <span className="font-mono text-[11px] uppercase tracking-widest text-[var(--ug-text-muted)]">
            ASSEMBLY // SKF-6205-2Z
          </span>
        </div>
        <button
          type="button"
          onClick={() => setManualExploded((prev) => !prev)}
          className="inline-flex items-center gap-1.5 border border-[var(--ug-border)] bg-[var(--ug-surface-elevated)] px-2.5 py-1 font-mono text-[11px] uppercase tracking-wider text-[var(--ug-text)] transition-colors hover:border-[var(--ug-accent)] hover:text-[var(--ug-accent)]"
        >
          <Layers className="h-3.5 w-3.5" aria-hidden="true" />
          {manualExploded ? 'Assemble' : 'Explode'}
        </button>
      </div>

      {/* Isometric Exploded Bearing SVG Stage */}
      <motion.div
        style={prefersReducedMotion ? undefined : { scale: scrollOffset.get ? undefined : 1 }}
        className="relative flex w-full max-w-[440px] items-center justify-center py-4"
      >
        <svg
          viewBox="0 0 460 320"
          className="h-auto w-full drop-shadow-[0_18px_36px_rgba(0,0,0,0.45)]"
          role="img"
          aria-label="Exploded industrial deep-groove ball bearing mechanical assembly diagram"
        >
          <defs>
            <linearGradient id="ugSteelOuter" x1="0%" y1="0%" x2="100%" y2="100%">
              <stop offset="0%" stopColor="#E2E8F0" />
              <stop offset="45%" stopColor="#64748B" />
              <stop offset="80%" stopColor="#1E293B" />
              <stop offset="100%" stopColor="#94A3B8" />
            </linearGradient>
            <linearGradient id="ugSteelInner" x1="0%" y1="100%" x2="100%" y2="0%">
              <stop offset="0%" stopColor="#334155" />
              <stop offset="50%" stopColor="#CBD5E1" />
              <stop offset="100%" stopColor="#475569" />
            </linearGradient>
            <linearGradient id="ugAmberCage" x1="0%" y1="0%" x2="100%" y2="100%">
              <stop offset="0%" stopColor="#FFE066" />
              <stop offset="55%" stopColor="#FFC400" />
              <stop offset="100%" stopColor="#B45309" />
            </linearGradient>
            <radialGradient id="ugBallChrome" cx="35%" cy="30%" r="65%">
              <stop offset="0%" stopColor="#FFFFFF" />
              <stop offset="40%" stopColor="#CBD5E1" />
              <stop offset="85%" stopColor="#475569" />
              <stop offset="100%" stopColor="#0F172A" />
            </radialGradient>
          </defs>

          {/* Center Coaxial Blueprint Alignment Line */}
          <line
            x1="55"
            y1="220"
            x2="405"
            y2="100"
            stroke="#FFC400"
            strokeWidth="1"
            strokeDasharray="5 5"
            opacity="0.45"
          />

          {/* Layer 1: Rear 2Z Metallic Shield */}
          <motion.g
            animate={{
              x: layerShift(-68),
              y: layerShift(24),
            }}
            transition={{ type: 'spring', stiffness: 120, damping: 18 }}
          >
            <ellipse
              cx="230"
              cy="160"
              rx="64"
              ry="84"
              fill="none"
              stroke="#64748B"
              strokeWidth="8"
              opacity="0.85"
            />
            <ellipse
              cx="230"
              cy="160"
              rx="42"
              ry="56"
              fill="none"
              stroke="#FFC400"
              strokeWidth="1.5"
              strokeDasharray="4 3"
              opacity="0.7"
            />
          </motion.g>

          {/* Layer 2: Outer Race Ring */}
          <motion.g
            animate={{
              x: layerShift(-30),
              y: layerShift(10),
            }}
            transition={{ type: 'spring', stiffness: 120, damping: 18 }}
          >
            <ellipse
              cx="230"
              cy="160"
              rx="78"
              ry="102"
              fill="none"
              stroke="url(#ugSteelOuter)"
              strokeWidth="22"
            />
            <ellipse
              cx="230"
              cy="160"
              rx="89"
              ry="113"
              fill="none"
              stroke="#E2E8F0"
              strokeWidth="1.2"
              opacity="0.45"
            />
          </motion.g>

          {/* Layer 3: Precision Chrome Balls + Brass Cage */}
          <motion.g
            animate={{
              x: 0,
              y: 0,
              rotate: prefersReducedMotion ? 0 : [0, 360],
            }}
            transition={{
              rotate: { repeat: Infinity, duration: 28, ease: 'linear' },
            }}
            style={{ originX: '230px', originY: '160px' }}
          >
            <ellipse
              cx="230"
              cy="160"
              rx="56"
              ry="72"
              fill="none"
              stroke="url(#ugAmberCage)"
              strokeWidth="5"
              strokeDasharray="10 6"
              opacity="0.9"
            />
            {BALL_ANGLES.map((deg) => {
              const rad = (deg * Math.PI) / 180;
              const bx = 230 + Math.cos(rad) * 56;
              const by = 160 + Math.sin(rad) * 72;
              return (
                <circle
                  key={deg}
                  cx={bx}
                  cy={by}
                  r="10.5"
                  fill="url(#ugBallChrome)"
                  stroke="#0F172A"
                  strokeWidth="1"
                />
              );
            })}
          </motion.g>

          {/* Layer 4: Inner Race Ring */}
          <motion.g
            animate={{
              x: layerShift(36),
              y: layerShift(-12),
            }}
            transition={{ type: 'spring', stiffness: 120, damping: 18 }}
          >
            <ellipse
              cx="230"
              cy="160"
              rx="38"
              ry="50"
              fill="none"
              stroke="url(#ugSteelInner)"
              strokeWidth="18"
            />
            <ellipse
              cx="230"
              cy="160"
              rx="28"
              ry="38"
              fill="#080A0C"
              fillOpacity="0.55"
              stroke="#FFC400"
              strokeWidth="1.5"
            />
          </motion.g>

          {/* Layer 5: Front 2Z Dust Seal */}
          <motion.g
            animate={{
              x: layerShift(74),
              y: layerShift(-26),
            }}
            transition={{ type: 'spring', stiffness: 120, damping: 18 }}
          >
            <ellipse
              cx="230"
              cy="160"
              rx="58"
              ry="76"
              fill="none"
              stroke="#94A3B8"
              strokeWidth="6"
              opacity="0.9"
            />
            <ellipse
              cx="230"
              cy="160"
              rx="38"
              ry="50"
              fill="none"
              stroke="#FFC400"
              strokeWidth="1.8"
            />
          </motion.g>
        </svg>
      </motion.div>

      {/* Blueprint Callout Specs */}
      <div className="mt-2 grid w-full grid-cols-2 gap-2 border-t border-[var(--ug-border)] pt-3 sm:grid-cols-4">
        <div className="border border-[var(--ug-border)] bg-[var(--ug-bg)] px-2.5 py-2">
          <div className="font-mono text-[10px] uppercase text-[var(--ug-text-muted)]">Bore (d)</div>
          <div className="font-mono text-xs font-semibold text-[var(--ug-text)]">25 mm</div>
        </div>
        <div className="border border-[var(--ug-border)] bg-[var(--ug-bg)] px-2.5 py-2">
          <div className="font-mono text-[10px] uppercase text-[var(--ug-text-muted)]">Outer (D)</div>
          <div className="font-mono text-xs font-semibold text-[var(--ug-text)]">52 mm</div>
        </div>
        <div className="border border-[var(--ug-border)] bg-[var(--ug-bg)] px-2.5 py-2">
          <div className="font-mono text-[10px] uppercase text-[var(--ug-text-muted)]">Width (B)</div>
          <div className="font-mono text-xs font-semibold text-[var(--ug-text)]">15 mm</div>
        </div>
        <div className="border border-[var(--ug-border)] bg-[var(--ug-bg)] px-2.5 py-2">
          <div className="font-mono text-[10px] uppercase text-[var(--ug-text-muted)]">Seal Type</div>
          <div className="flex items-center gap-1 font-mono text-xs font-semibold text-[var(--ug-accent)]">
            <RotateCw className="h-3 w-3" aria-hidden="true" />
            2Z Shield
          </div>
        </div>
      </div>
    </div>
  );
}
