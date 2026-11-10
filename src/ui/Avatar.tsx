/** Your profile picture, or the first letter of your name on ANVIL orange when there is none. */
import { useState } from 'react';
import { cx } from './kit';
import { useStore } from '../store/store';

export function Avatar({ size = 40, photo, name, className }: { size?: number; photo?: string | null; name?: string; className?: string }) {
  const p = useStore((s) => s.profile);
  const src = photo === undefined ? p.photo : photo;
  const [broken, setBroken] = useState<string | null>(null);
  const letter = ((name ?? p.name) || 'A').trim().slice(0, 1).toUpperCase();
  const style = { width: size, height: size, borderRadius: Math.round(size * 0.3) };
  if (src && broken !== src)
    return <img src={src} alt="" width={size} height={size} onError={() => setBroken(src)} className={cx('object-cover shrink-0 bg-sunk', className)} style={style} />;
  return (
    <span className={cx('btn-primary display flex items-center justify-center shrink-0', className)} style={{ ...style, fontSize: Math.round(size * 0.5) }} aria-hidden>
      {letter}
    </span>
  );
}

/**
 * A picked image as a profile picture: honours the photo's rotation, crops the centre square,
 * scales to 256 px and re-encodes as JPEG (which also drops location and other metadata).
 */
export async function avatarFromFile(file: File): Promise<string> {
  if (!file.type.startsWith('image/')) throw new Error('not an image');
  let src: CanvasImageSource & { width: number; height: number };
  try {
    src = await createImageBitmap(file, { imageOrientation: 'from-image' } as ImageBitmapOptions);
  } catch {
    src = await new Promise<HTMLImageElement>((res, rej) => {
      const img = new Image();
      const url = URL.createObjectURL(file);
      img.onload = () => (URL.revokeObjectURL(url), res(img));
      img.onerror = () => (URL.revokeObjectURL(url), rej(new Error('not an image')));
      img.src = url;
    });
  }
  const side = Math.min(src.width, src.height);
  if (!side) throw new Error('empty image');
  const out = 256;
  const c = document.createElement('canvas');
  c.width = out;
  c.height = out;
  const ctx = c.getContext('2d')!;
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(src, (src.width - side) / 2, (src.height - side) / 2, side, side, 0, 0, out, out);
  for (const q of [0.85, 0.75, 0.6]) {
    const url = c.toDataURL('image/jpeg', q);
    if (url.length <= 110_000) return url;
  }
  throw new Error('too large');
}
