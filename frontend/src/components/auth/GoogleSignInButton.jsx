import { useEffect, useRef, useState } from 'react';
import toast from 'react-hot-toast';
import { env } from '../../config/env';
import { useTheme } from '../../hooks/useTheme';
import { Button } from '../ui/Button';

const GIS_SCRIPT_SRC = 'https://accounts.google.com/gsi/client';

let gsiScriptPromise = null;

function loadGoogleIdentityScript() {
  if (typeof window === 'undefined') {
    return Promise.reject(new Error('Window is unavailable'));
  }
  if (window.google?.accounts?.id) {
    return Promise.resolve(window.google);
  }
  if (gsiScriptPromise) {
    return gsiScriptPromise;
  }

  gsiScriptPromise = new Promise((resolve, reject) => {
    const existing = document.querySelector(`script[src="${GIS_SCRIPT_SRC}"]`);
    if (existing) {
      existing.addEventListener('load', () => resolve(window.google), { once: true });
      existing.addEventListener('error', () => reject(new Error('Failed to load Google Identity Services')), {
        once: true,
      });
      return;
    }

    const script = document.createElement('script');
    script.src = GIS_SCRIPT_SRC;
    script.async = true;
    script.defer = true;
    script.onload = () => {
      if (window.google?.accounts?.id) {
        resolve(window.google);
      } else {
        gsiScriptPromise = null;
        reject(new Error('Google Identity Services unavailable after script load'));
      }
    };
    script.onerror = () => {
      gsiScriptPromise = null;
      reject(new Error('Failed to load Google Identity Services'));
    };
    document.head.appendChild(script);
  });

  return gsiScriptPromise;
}

function GoogleMark() {
  return (
    <svg className="h-4 w-4 shrink-0" viewBox="0 0 24 24" aria-hidden="true">
      <path
        fill="#EA4335"
        d="M12 10.2v3.9h5.4c-.2 1.3-1.5 3.8-5.4 3.8-3.3 0-5.9-2.7-5.9-6s2.6-6 5.9-6c1.9 0 3.1.8 3.8 1.5l2.6-2.5C16.7 3.3 14.6 2.4 12 2.4 6.7 2.4 2.4 6.7 2.4 12s4.3 9.6 9.6 9.6c5.5 0 9.2-3.9 9.2-9.4 0-.6-.1-1.1-.2-1.6H12z"
      />
    </svg>
  );
}

export function GoogleSignInButton({
  onCredential,
  loading = false,
  disabled = false,
  clientId = env.GOOGLE_CLIENT_ID,
  label = 'Continue with Google',
}) {
  const { resolvedTheme } = useTheme();
  const containerRef = useRef(null);
  const onCredentialRef = useRef(onCredential);
  const [gisReady, setGisReady] = useState(false);

  useEffect(() => {
    onCredentialRef.current = onCredential;
  }, [onCredential]);

  useEffect(() => {
    if (!clientId) return undefined;
    let cancelled = false;

    loadGoogleIdentityScript()
      .then(() => {
        if (cancelled || !window.google?.accounts?.id || !containerRef.current) return;

        window.google.accounts.id.initialize({
          client_id: clientId,
          callback: (response) => {
            if (response?.credential) {
              onCredentialRef.current?.(response.credential);
            } else {
              toast.error('Google authentication did not return an ID token');
            }
          },
        });

        containerRef.current.innerHTML = '';
        const parentWidth = containerRef.current.parentElement?.offsetWidth || 0;
        const measuredWidth = containerRef.current.offsetWidth || parentWidth || 280;
        const width = Math.min(Math.max(measuredWidth, 200), 400);
        window.google.accounts.id.renderButton(containerRef.current, {
          type: 'standard',
          theme: resolvedTheme === 'dark' ? 'filled_black' : 'outline',
          size: 'large',
          text: 'continue_with',
          shape: 'rectangular',
          width,
        });
        setGisReady(true);
      })
      .catch(() => {
        if (!cancelled) setGisReady(false);
      });

    return () => {
      cancelled = true;
    };
  }, [clientId, resolvedTheme]);

  const handleFallbackClick = () => {
    if (!clientId) {
      toast.error('Configure VITE_GOOGLE_CLIENT_ID in frontend/.env to enable Google Sign-In');
      return;
    }
    if (window.google?.accounts?.id) {
      window.google.accounts.id.prompt();
    } else {
      toast.error('Google Identity Services could not be loaded');
    }
  };

  return (
    <div className="space-y-2">
      {clientId && (
        <div
          ref={containerRef}
          className={`flex min-h-11 w-full max-w-full items-center justify-center overflow-hidden ${
            gisReady ? '' : 'hidden'
          } ${loading || disabled ? 'pointer-events-none opacity-60' : ''}`}
        />
      )}

      {!gisReady && (
        <Button
          type="button"
          variant="outline"
          size="lg"
          className="w-full"
          disabled={disabled || loading}
          onClick={handleFallbackClick}
        >
          <GoogleMark />
          <span>{label}</span>
        </Button>
      )}
    </div>
  );
}
