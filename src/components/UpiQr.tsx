import qrcode from 'qrcode-generator';
import { useMemo } from 'react';

/** A scannable UPI QR for an exact payment link (pay to, name, amount). Drawn on the device. */
export function UpiQr({ link, size = 232, label }: { link: string; size?: number; label: string }) {
  const qr = useMemo(() => {
    const q = qrcode(0, 'M');
    q.addData(link);
    q.make();
    const n = q.getModuleCount();
    let d = '';
    for (let r = 0; r < n; r++) for (let c = 0; c < n; c++) if (q.isDark(r, c)) d += `M${c} ${r}h1v1h-1z`;
    return { d, n };
  }, [link]);
  return (
    <svg className="upi-qr" width={size} height={size} viewBox={`-3 -3 ${qr.n + 6} ${qr.n + 6}`} role="img" aria-label={label} data-upi={link} shapeRendering="crispEdges">
      <rect x={-3} y={-3} width={qr.n + 6} height={qr.n + 6} rx={2.5} fill="#fff" />
      <path d={qr.d} fill="#000" />
    </svg>
  );
}
