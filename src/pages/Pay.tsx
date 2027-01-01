/**
 * The page behind pay links in WhatsApp messages. Public (customers aren't
 * signed in), reads nothing from the database: everything it shows comes from
 * the link itself, checked before it's shown. On a phone it opens the UPI app
 * straight away with the amount filled in ("Pay with UPI app" does the same if
 * the phone wants a tap first), and the QR code is there for paying from
 * another phone; on a computer, the QR code comes first.
 */
import { Check, Copy } from 'lucide-react';
import qrcode from 'qrcode-generator';
import { useEffect, useMemo, useState } from 'react';
import { parsePayRequest, payNote, upiDeepLink } from '../lib/payments';
import { formatINR } from '../lib/whatsapp';

function QrCode({ text, size = 184 }: { text: string; size?: number }) {
  const path = useMemo(() => {
    const qr = qrcode(0, 'M');
    qr.addData(text);
    qr.make();
    const n = qr.getModuleCount();
    let d = '';
    for (let r = 0; r < n; r++) for (let c = 0; c < n; c++) if (qr.isDark(r, c)) d += `M${c} ${r}h1v1h-1z`;
    return { d, n };
  }, [text]);
  return (
    <svg className="pay__qr" width={size} height={size} viewBox={`-2 -2 ${path.n + 4} ${path.n + 4}`} role="img" aria-label="UPI QR code" shapeRendering="crispEdges">
      <rect x={-2} y={-2} width={path.n + 4} height={path.n + 4} fill="#fff" />
      <path d={path.d} fill="#000" />
    </svg>
  );
}

const isPhone = () => {
  try {
    return matchMedia('(pointer: coarse)').matches;
  } catch {
    return false;
  }
};

export function Pay() {
  // Read straight from the address so this works as its own page and inside the app.
  const req = useMemo(() => parsePayRequest(window.location.search), []);
  const phone = useMemo(isPhone, []);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    document.title = req ? `Pay ${req.payee}` : 'Payment link';
    // never list payment links in search engines
    const meta = document.createElement('meta');
    meta.name = 'robots';
    meta.content = 'noindex';
    document.head.appendChild(meta);
    return () => meta.remove();
  }, [req]);

  // On a phone, go straight to the UPI app (amount filled in) as the page opens, once per link.
  // If the phone doesn't allow that without a tap, the "Pay with UPI app" button is right there.
  useEffect(() => {
    if (!req || !phone) return;
    const key = `rupya:pay-opened:${window.location.search}`;
    try {
      if (sessionStorage.getItem(key)) return;
      sessionStorage.setItem(key, '1');
    } catch {
      // private mode: still try once
    }
    window.location.href = upiDeepLink(req);
  }, [req, phone]);

  if (!req) {
    return (
      <main className="pay">
        <div className="pay__card">
          <h1 className="pay__title">This payment link isn’t valid</h1>
          <p className="pay__note">Ask the shop to send it again.</p>
        </div>
      </main>
    );
  }

  const link = upiDeepLink(req);

  async function copy() {
    try {
      await navigator.clipboard.writeText(req!.upiId);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      // clipboard blocked: the ID is on screen to type
    }
  }

  return (
    <main className="pay">
      <div className="pay__card">
        <p className="pay__eyebrow">Pay</p>
        <h1 className="pay__title">{req.payee}</h1>
        <p className="pay__amount display-num">{formatINR(req.amount)}</p>
        {req.entryId && <p className="pay__note">{payNote(req)}</p>}

        {phone ? (
          <>
            <a href={link} className="btn btn--primary btn--lg btn--block pay__go">
              Pay with UPI app
            </a>
            <div className="pay__scan pay__scan--alt">
              <p className="pay__or">or scan from another phone</p>
              <QrCode text={link} size={148} />
            </div>
          </>
        ) : (
          <div className="pay__scan">
            <QrCode text={link} />
            <p className="pay__note">Scan with any UPI app on your phone.</p>
          </div>
        )}

        <button type="button" className="pay__upi" onClick={copy} aria-label={`Copy UPI ID ${req.upiId}`}>
          <span className="pay__upi-label">UPI ID</span>
          <span className="pay__upi-id">{req.upiId}</span>
          {copied ? <Check size={18} strokeWidth={2.6} aria-hidden="true" /> : <Copy size={17} strokeWidth={2.2} aria-hidden="true" />}
        </button>
        <p className="pay__fine" role="status">
          {copied ? 'Copied' : 'Check the name in your UPI app before you pay.'}
        </p>
      </div>
    </main>
  );
}
