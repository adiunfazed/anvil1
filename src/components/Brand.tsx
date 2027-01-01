import { useId } from 'react';
import { RUPYA_GLYPH_PATH } from './brandPath';

/**
 * Rupya mark: the rupee sign (₹) and dollar sign ($) blended into one glyph,
 * on the near-black tile from the original logo. Same in light and dark
 * themes, so the brand always reads the same way.
 */
export function BrandMark({ size = 28 }: { size?: number }) {
  const id = useId();
  return (
    <svg className="brand__mark" width={size} height={size} viewBox="-80 0 680 680" aria-hidden="true" focusable="false">
      <defs>
        <linearGradient id={id} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#7CFF6B" />
          <stop offset=".55" stopColor="#3DDC4A" />
          <stop offset="1" stopColor="#0E9A47" />
        </linearGradient>
      </defs>
      <rect x="-80" width="680" height="680" rx="150" fill="#030504" />
      <path fill={`url(#${id})`} d={RUPYA_GLYPH_PATH} />
    </svg>
  );
}
