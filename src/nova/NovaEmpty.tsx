/**
 * Empty lists: Nova with one helpful line, instead of a blank space. When the
 * owner has turned Nova off, a plain icon stands in.
 */
import type { LucideIcon } from 'lucide-react';
import { useEffect, useState, type ReactNode } from 'react';
import { novaOn, onPrefs } from './live';
import { NovaFace, type Mood } from './NovaFace';

export function NovaEmpty({ mood = 'happy', icon: Icon, text, action }: { mood?: Mood; icon: LucideIcon; text: string; action?: ReactNode }) {
  const [on, setOn] = useState(novaOn);
  useEffect(() => onPrefs(() => setOn(novaOn())), []);
  return (
    <div className="nova-empty">
      {on ? (
        <NovaFace size={64} mood={mood} className="nova-empty__face" />
      ) : (
        <span className="empty__icon">
          <Icon size={26} strokeWidth={2} aria-hidden="true" />
        </span>
      )}
      <p className="nova-empty__text">{text}</p>
      {action && <div className="nova-empty__action">{action}</div>}
    </div>
  );
}
