/** Privacy policy, terms and open-source licences, shown inside the app (works offline too). */
import { Sheet } from './kit';

export type LegalDoc = 'privacy' | 'terms' | 'licenses';
const DOCS: Record<LegalDoc, { title: string; src: string }> = {
  privacy: { title: 'Privacy Policy', src: '/legal/privacy.html' },
  terms: { title: 'Terms of Use', src: '/legal/terms.html' },
  licenses: { title: 'Open-source licences', src: '/legal/licenses.txt' },
};

export function LegalSheet({ doc, onClose }: { doc: LegalDoc | null; onClose: () => void }) {
  const d = doc ? DOCS[doc] : null;
  return (
    <Sheet open={!!d} onOpenChange={(v) => !v && onClose()} title={d?.title} tall>
      {d && <iframe title={d.title} src={d.src} className="w-full h-full min-h-[70dvh] -mx-1 rounded-[14px] bg-black border-0" />}
    </Sheet>
  );
}

/** "Privacy · Terms" links in small print. */
export function LegalLinks({ open, className }: { open: (d: LegalDoc) => void; className?: string }) {
  const L = ({ d, children }: { d: LegalDoc; children: string }) => (
    <button type="button" onClick={() => open(d)} className="underline underline-offset-2 decoration-rule-strong active:text-ink">
      {children}
    </button>
  );
  return (
    <span className={className}>
      <L d="privacy">Privacy Policy</L> and <L d="terms">Terms of Use</L>
    </span>
  );
}
