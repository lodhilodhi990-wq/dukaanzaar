import { useState, useEffect } from 'react';

// In-memory cache for short-lived Supabase signed download URLs
const signedUrlCache = new Map();

function isDirectUrl(val) {
  if (!val) return false;
  const s = String(val).trim();
  if (s.startsWith('/api/media/download')) return false;
  return s.startsWith('http://') || s.startsWith('https://') || s.startsWith('data:') || s.startsWith('blob:') || s.startsWith('/');
}

/**
 * Renders a product thumbnail from `product.imagePath` (direct URL, data URL, or
 * private Supabase Storage path resolved via authenticated `/api/media/download`),
 * falling back cleanly to 2-letter initials on missing or failed images.
 */
export default function ProductThumbnail({ product, imagePath: imagePathProp, name: nameProp, apiFetch, theme, size = 44 }) {
  const rawPath = String(imagePathProp ?? product?.imagePath ?? '').trim();
  const displayName = String(nameProp ?? product?.name ?? '?');
  const [resolvedSrc, setResolvedSrc] = useState(() => (isDirectUrl(rawPath) ? rawPath : ''));
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    setFailed(false);
    if (!rawPath) {
      setResolvedSrc('');
      return;
    }
    if (isDirectUrl(rawPath)) {
      setResolvedSrc(rawPath);
      return;
    }

    // Handle legacy `/api/media/download?path=...` or raw `tenant/...` storage path
    let storagePath = rawPath;
    if (rawPath.startsWith('/api/media/download')) {
      try {
        const u = new URL(rawPath, 'http://localhost');
        storagePath = u.searchParams.get('path') || '';
      } catch {
        storagePath = '';
      }
    }
    if (!storagePath || !apiFetch) {
      setResolvedSrc('');
      return;
    }

    const cached = signedUrlCache.get(storagePath);
    if (cached && cached.expiresAt > Date.now() + 10_000) {
      setResolvedSrc(cached.url);
      return;
    }

    let cancelled = false;
    apiFetch(`/api/media/download?path=${encodeURIComponent(storagePath)}`)
      .then((res) => {
        if (!cancelled && res?.downloadUrl) {
          const ttlMs = (Number(res.expiresInSeconds || 300) * 1000);
          signedUrlCache.set(storagePath, { url: res.downloadUrl, expiresAt: Date.now() + ttlMs });
          setResolvedSrc(res.downloadUrl);
        }
      })
      .catch(() => {
        if (!cancelled) setFailed(true);
      });

    return () => {
      cancelled = true;
    };
  }, [rawPath, apiFetch]);

  const boxStyle = {
    width: size,
    height: size,
    borderRadius: 8,
    flexShrink: 0,
    border: `1px solid ${theme?.border || '#e2e8f0'}`,
    background: theme?.surfaceAlt || '#f1f5f9'
  };

  if (resolvedSrc && !failed) {
    return (
      <img
        src={resolvedSrc}
        alt={displayName}
        style={{ ...boxStyle, objectFit: 'cover', display: 'block' }}
        onError={() => setFailed(true)}
      />
    );
  }

  return (
    <div
      style={{
        ...boxStyle,
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        fontWeight: 900,
        fontSize: Math.max(12, Math.round(size * 0.34)),
        color: theme?.primary || '#1d4ed8'
      }}
    >
      {displayName.slice(0, 2).toUpperCase()}
    </div>
  );
}

/**
 * Compresses an image File client-side (max 320x320 JPEG) and attempts to upload
 * to Supabase Storage via `/api/media/upload`. Falls back to a compact data URL
 * so photos work seamlessly even offline or without Supabase Storage configured.
 */
export async function uploadOrCompressProductImage(file, apiFetch) {
  const dataUrl = await compressImageToDataUrl(file, 320, 0.82);

  if (apiFetch) {
    try {
      const uploadMeta = await apiFetch('/api/media/upload', {
        method: 'POST',
        body: { fileName: file.name || 'product.jpg', folder: 'products' }
      });
      if (uploadMeta?.signedUrl && uploadMeta?.filePath) {
        const blob = await (await fetch(dataUrl)).blob();
        const putRes = await fetch(uploadMeta.signedUrl, {
          method: 'PUT',
          headers: { 'Content-Type': 'image/jpeg' },
          body: blob
        });
        if (putRes.ok) {
          return { imagePath: uploadMeta.filePath, storage: 'supabase' };
        }
      }
    } catch {
      // Fall back to compact data URL when storage is unavailable or offline
    }
  }

  return { imagePath: dataUrl, storage: 'inline' };
}

function compressImageToDataUrl(file, maxDim = 320, quality = 0.82) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Failed to read image file'));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error('Invalid image file'));
      img.onload = () => {
        const scale = Math.min(1, maxDim / Math.max(img.width || 1, img.height || 1));
        const w = Math.max(1, Math.round((img.width || 1) * scale));
        const h = Math.max(1, Math.round((img.height || 1) * scale));
        const canvas = document.createElement('canvas');
        canvas.width = w;
        canvas.height = h;
        const ctx = canvas.getContext('2d');
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(0, 0, w, h);
        ctx.drawImage(img, 0, 0, w, h);
        resolve(canvas.toDataURL('image/jpeg', quality));
      };
      img.src = String(reader.result || '');
    };
    reader.readAsDataURL(file);
  });
}
