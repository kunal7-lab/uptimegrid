import { useState } from 'react';
import { Cpu } from 'lucide-react';

/**
 * Normalizes stored image objects or URL strings into a safe renderable URL.
 * Rejects empty or unsafe schemes while preserving valid Cloudinary/HTTP(S)/relative paths.
 */
function resolveImageUrl(images, src) {
  const candidate =
    typeof src === 'string' && src.trim()
      ? src.trim()
      : Array.isArray(images) && typeof images[0]?.url === 'string'
        ? images[0].url.trim()
        : '';

  if (!candidate) return null;
  if (/^(https?:\/\/|\/|data:image\/)/i.test(candidate)) {
    return candidate;
  }
  return null;
}

/**
 * Renders an uploaded part/supplier thumbnail with graceful non-photo fallback
 * when no image exists or if a remote asset fails to load.
 */
export function PartThumbnail({
  images,
  src,
  alt = 'Industrial part',
  className = 'h-12 w-12',
  iconClassName = 'h-5 w-5 text-(--ug-accent)',
  hideWhenEmpty = false,
}) {
  const [failedUrl, setFailedUrl] = useState(null);
  const url = resolveImageUrl(images, src);
  const canShowImage = Boolean(url) && failedUrl !== url;

  if (!canShowImage && hideWhenEmpty) {
    return null;
  }

  return (
    <div
      className={`flex shrink-0 items-center justify-center overflow-hidden border border-(--ug-border) bg-(--ug-bg) ug-blueprint-grid ${className}`}
    >
      {canShowImage ? (
        <img
          src={url}
          alt={alt}
          loading="lazy"
          onError={() => setFailedUrl(url)}
          className="h-full w-full object-cover"
        />
      ) : (
        <Cpu className={iconClassName} aria-hidden="true" />
      )}
    </div>
  );
}
