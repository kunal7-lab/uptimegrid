import { useId, useRef, useState } from 'react';
import toast from 'react-hot-toast';
import { AlertCircle, ImageOff, ImagePlus, RefreshCw, Trash2, UploadCloud } from 'lucide-react';
import { mediaApi } from '../../services/api';
import { Button } from '../ui/Button';

const MAX_IMAGE_BYTES = 5 * 1024 * 1024;
const ALLOWED_TYPES = new Set(['image/jpeg', 'image/png', 'image/webp']);

export function ImageUploadGallery({
  images = [],
  onChange,
  category = 'SPARE_PART',
  targetType,
  targetId,
  maxImages = 4,
  label = 'Industrial Component Photos',
  hint = 'JPEG, PNG, or WebP up to 5 MB. Automatically optimized via Cloudinary.',
  readOnly = false,
  onUploadingChange,
}) {
  const inputId = useId();
  const replaceInputRef = useRef(null);
  const [replaceTargetPublicId, setReplaceTargetPublicId] = useState(null);
  const [uploading, setUploading] = useState(false);
  const [progress, setProgress] = useState(0);
  const [previewUrl, setPreviewUrl] = useState(null);
  const [localError, setLocalError] = useState(null);
  const [deletingId, setDeletingId] = useState(null);
  const [failedUrls, setFailedUrls] = useState({});

  const validateClientFile = (file) => {
    if (!file) return 'No file selected';
    if (!ALLOWED_TYPES.has(file.type)) {
      return 'Unsupported format. Please select a JPEG, PNG, or WebP image.';
    }
    if (file.size > MAX_IMAGE_BYTES || file.size <= 0) {
      return 'Image must be between 1 byte and 5 MB.';
    }
    return null;
  };

  const handleUploadFile = async (file, replacePublicId = null) => {
    const validationError = validateClientFile(file);
    if (validationError) {
      setLocalError(validationError);
      toast.error(validationError);
      return;
    }

    if (!replacePublicId && images.length >= maxImages) {
      const msg = `Maximum of ${maxImages} images allowed`;
      setLocalError(msg);
      toast.error(msg);
      return;
    }

    let objectUrl;
    try {
      objectUrl = typeof URL.createObjectURL === 'function' ? URL.createObjectURL(file) : null;
    } catch {
      objectUrl = null;
    }
    setPreviewUrl(objectUrl);
    setLocalError(null);
    setUploading(true);
    onUploadingChange?.(true);
    setProgress(5);

    try {
      const { data } = await mediaApi.uploadImage({
        file,
        category,
        targetType,
        targetId,
        replacePublicId: replacePublicId || undefined,
        onUploadProgress: (pct) => setProgress(pct),
      });

      const uploaded = data?.image;
      if (uploaded) {
        const nextList = replacePublicId
          ? images.map((img) => (img.publicId === replacePublicId ? uploaded : img))
          : [...images.filter((img) => img.publicId !== uploaded.publicId), uploaded];
        onChange?.(nextList.slice(0, maxImages));
        toast.success(replacePublicId ? 'Image replaced' : 'Image uploaded and optimized');
      }
    } catch (err) {
      const msg = err?.message || 'Image upload failed';
      setLocalError(msg);
      toast.error(msg);
    } finally {
      if (objectUrl && typeof URL.revokeObjectURL === 'function') {
        try {
          URL.revokeObjectURL(objectUrl);
        } catch {
          // Ignore revoke errors
        }
      }
      setPreviewUrl(null);
      setUploading(false);
      onUploadingChange?.(false);
      setProgress(0);
      setReplaceTargetPublicId(null);
    }
  };

  const handleRemove = async (img) => {
    setDeletingId(img.publicId);
    setLocalError(null);
    try {
      await mediaApi.deleteImage({
        publicId: img.publicId,
        targetType,
        targetId,
      });
      onChange?.(images.filter((item) => item.publicId !== img.publicId));
      toast.success('Image deleted');
    } catch (err) {
      const msg = err?.message || 'Failed to delete image';
      setLocalError(msg);
      toast.error(msg);
    } finally {
      setDeletingId(null);
    }
  };

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <span className="block text-xs font-medium uppercase tracking-wider text-(--ug-text-muted)">
            {label}
          </span>
          {!readOnly && <p className="text-[11px] text-(--ug-text-muted)">{hint}</p>}
        </div>

        {!readOnly && images.length < maxImages && (
          <label
            htmlFor={inputId}
            className={`inline-flex items-center gap-1.5 border border-(--ug-border-strong) bg-(--ug-surface-elevated) px-3 py-1.5 text-xs font-medium text-(--ug-text) transition-colors hover:border-(--ug-accent) cursor-pointer ${
              uploading ? 'pointer-events-none opacity-60' : ''
            }`}
          >
            <ImagePlus className="h-3.5 w-3.5 text-(--ug-accent)" />
            <span>{uploading ? `Uploading ${progress}%` : 'Upload Image'}</span>
            <input
              id={inputId}
              type="file"
              accept="image/jpeg,image/png,image/webp,.jpg,.jpeg,.png,.webp"
              disabled={uploading}
              onChange={(e) => {
                const f = e.target.files?.[0];
                e.target.value = '';
                if (f) handleUploadFile(f);
              }}
              className="sr-only"
            />
          </label>
        )}
      </div>

      {/* Hidden input for replacing an existing Cloudinary asset */}
      {!readOnly && (
        <input
          ref={replaceInputRef}
          type="file"
          aria-label="Replace image file"
          accept="image/jpeg,image/png,image/webp,.jpg,.jpeg,.png,.webp"
          onChange={(e) => {
            const f = e.target.files?.[0];
            e.target.value = '';
            if (f && replaceTargetPublicId) {
              handleUploadFile(f, replaceTargetPublicId);
            }
          }}
          className="sr-only"
        />
      )}

      {localError && (
        <div
          role="alert"
          className="flex items-center gap-2 border border-(--ug-emergency)/50 bg-(--ug-emergency-soft) p-2.5 text-xs text-(--ug-emergency)"
        >
          <AlertCircle className="h-4 w-4 shrink-0" />
          <span>{localError}</span>
        </div>
      )}

      {uploading && (
        <div className="flex items-center gap-3 border border-(--ug-border) bg-(--ug-surface-elevated) p-2.5">
          {previewUrl && (
            <img
              src={previewUrl}
              alt="Uploading preview"
              className="h-12 w-12 shrink-0 border border-(--ug-border) object-cover"
            />
          )}
          <div className="min-w-0 flex-1 space-y-1.5">
            <div className="flex items-center justify-between font-mono text-[11px]">
              <span className="inline-flex items-center gap-1.5 text-(--ug-accent)">
                <UploadCloud className="h-3.5 w-3.5" />
                Uploading &amp; optimizing...
              </span>
              <span>{progress}%</span>
            </div>
            <div className="h-1.5 w-full bg-(--ug-bg)">
              <div
                className="h-full bg-(--ug-accent) transition-all duration-150"
                style={{ width: `${Math.max(progress, 8)}%` }}
              />
            </div>
          </div>
        </div>
      )}

      {images.length > 0 && (
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          {images.map((img) => (
            <div
              key={img.publicId}
              className="group relative border border-(--ug-border) bg-(--ug-surface-elevated) p-1.5"
            >
              <a
                href={img.url}
                target="_blank"
                rel="noreferrer"
                className="flex h-24 w-full items-center justify-center overflow-hidden bg-(--ug-bg)"
              >
                {failedUrls[img.url] ? (
                  <div className="flex flex-col items-center gap-1 text-center font-mono text-[10px] text-(--ug-text-muted)">
                    <ImageOff className="h-4 w-4 text-(--ug-emergency)" />
                    <span>Unavailable</span>
                  </div>
                ) : (
                  <img
                    src={img.url}
                    alt={img.caption || `${img.category || 'Component'} photo`}
                    loading="lazy"
                    onError={() =>
                      setFailedUrls((prev) => ({
                        ...prev,
                        [img.url]: true,
                      }))
                    }
                    className="h-24 w-full object-cover transition-transform duration-200 group-hover:scale-105"
                  />
                )}
              </a>
              <div className="mt-1.5 flex items-center justify-between gap-1 font-mono text-[10px] text-(--ug-text-muted)">
                <span>{img.format ? img.format.toUpperCase() : 'IMG'}</span>
                {!readOnly && (
                  <div className="flex items-center gap-1">
                    <Button
                      type="button"
                      size="sm"
                      variant="ghost"
                      title="Replace image"
                      aria-label={`Replace ${img.publicId}`}
                      disabled={uploading || deletingId === img.publicId}
                      onClick={() => {
                        setReplaceTargetPublicId(img.publicId);
                        replaceInputRef.current?.click();
                      }}
                    >
                      <RefreshCw className="h-3 w-3" />
                    </Button>
                    <Button
                      type="button"
                      size="sm"
                      variant="ghost"
                      title="Delete image"
                      aria-label={`Delete ${img.publicId}`}
                      loading={deletingId === img.publicId}
                      disabled={uploading}
                      onClick={() => handleRemove(img)}
                    >
                      <Trash2 className="h-3 w-3 text-(--ug-emergency)" />
                    </Button>
                  </div>
                )}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
