/**
 * Everything about Spotr in one place: how he sounds (male or female voice, pitch, speed, with a
 * sample to hear), how voice chat behaves, and the guide and tour. Opened from the gear in the
 * Spotr chat, and from You → Spotr.
 */
import { useEffect, useState } from 'react';
import { ChevronRight, Play, Square } from 'lucide-react';
import { Segmented, Sheet, Toggle, cx } from '../ui/kit';
import { play } from '../ui/sound';
import { SpotrFace } from '../ui/SpotrFace';
import { startTour } from '../ui/Tour';
import { isNative } from '../store/native';
import { PITCH, RATE, setVoicePrefs, useVoicePrefs } from '../store/voicePrefs';
import { canTalk, currentPick, hush, listVoices, openVoiceSettings, speak } from '../ui/voiceEngine';
import type { Gender } from '../lib/voicePick';
import { SpotrGuide } from './SpotrGuide';

const SAMPLE = 'Hey, I’m Spotr. Two more sets, then we’re done. You’ve got this.';

export function SpotrSettings({ open, onOpenChange }: { open: boolean; onOpenChange: (v: boolean) => void }) {
  const v = useVoicePrefs();
  const [guide, setGuide] = useState(false);
  const [hearing, setHearing] = useState(false);
  const [, setVoicesKnown] = useState(0);
  const talk = canTalk();

  // the phone's voices, fresh each time (a voice may have been downloaded meanwhile)
  useEffect(() => {
    if (!open) return;
    let live = true;
    void listVoices(true).then(() => live && setVoicesKnown((n) => n + 1));
    return () => {
      live = false;
      hush();
      setHearing(false);
    };
  }, [open]);

  const pick = currentPick();
  const sample = () => {
    if (hearing) {
      hush();
      setHearing(false);
      return;
    }
    play('select');
    setHearing(true);
    speak(SAMPLE, { done: () => setHearing(false) });
  };
  const set = (p: Parameters<typeof setVoicePrefs>[0]) => {
    if (hearing) {
      hush();
      setHearing(false);
    }
    setVoicePrefs(p);
  };

  return (
    <Sheet open={open} onOpenChange={onOpenChange} title="Spotr" tall>
      <div className="flex items-center gap-3.5 pb-1">
        <SpotrFace size={56} mood={hearing ? 'happy' : 'curious'} className="shrink-0" />
        <p className="text-[14px] text-muted leading-snug">Your coach. Type or talk to him about training, food, sleep and recovery.</p>
      </div>

      {talk && (
        <>
          <Heading>Voice</Heading>
          <div className="rounded-[18px] bg-sunk px-4 pt-3.5 pb-4">
            <Segmented<Gender>
              value={v.gender}
              options={[
                { value: 'male', label: 'Male' },
                { value: 'female', label: 'Female' },
              ]}
              onChange={(g) => set({ gender: g })}
              className="bg-ground/60"
            />
            <Slider label="Pitch" value={v.pitch} min={PITCH.min} max={PITCH.max} step={0.05} words={['Deeper', 'Natural', 'Higher']} onChange={(x) => set({ pitch: x })} />
            <Slider label="Speed" value={v.rate} min={RATE.min} max={RATE.max} step={0.05} words={['Slower', 'Normal', 'Faster']} onChange={(x) => set({ rate: x })} mid={1.05} />
            <button onClick={sample} className={cx('btn mt-4 w-full h-11 rounded-[12px] flex items-center justify-center gap-2 text-[14.5px] font-semibold transition-colors', hearing ? 'bg-ink text-ground' : 'bg-surface text-ink border border-rule')}>
              {hearing ? <Square size={14} fill="currentColor" strokeWidth={0} /> : <Play size={15} fill="currentColor" strokeWidth={0} />}
              {hearing ? 'Stop' : 'Hear Spotr'}
            </button>
            {isNative && pick?.approximate && (
              <p className="mt-3 text-[13px] text-dim leading-snug">
                This phone has no {v.gender} voice downloaded, so Spotr uses another voice set {v.gender === 'male' ? 'deeper' : 'higher'}.{' '}
                <button onClick={() => (play('select'), openVoiceSettings())} className="font-semibold text-accent-ink underline underline-offset-2">
                  Get more voices
                </button>
              </p>
            )}
          </div>

          <Heading>Voice chat</Heading>
          <div className="rounded-[18px] bg-sunk px-4 py-1 divide-y divide-rule">
            <Toggle on={v.speak} onChange={(x) => set({ speak: x })} label="Read answers out loud" detail="Off: answers show as text and Spotr keeps listening" />
            <Toggle on={v.bargeIn} onChange={(x) => set({ bargeIn: x })} label="Talk over Spotr" detail="Speak while he talks to cut in. The stop button always works" />
          </div>
        </>
      )}

      <Heading>Help</Heading>
      <div className="rounded-[18px] bg-sunk px-4 py-0.5 divide-y divide-rule">
        <Row label="Meet Spotr" detail="What he does, and every way to play with him" onClick={() => setGuide(true)} />
        <Row label="App tour" detail="Spotr shows you the main controls" onClick={startTour} />
      </div>

      <p className="mt-5 mb-2 px-1 text-[12.5px] text-dim leading-relaxed">
        When you talk, your phone’s own speech service turns your voice into text, and only the text goes to Spotr. Voice settings stay on this phone, because each phone has its own voices.
      </p>
      <SpotrGuide open={guide} onOpenChange={setGuide} />
    </Sheet>
  );
}

function Heading({ children }: { children: React.ReactNode }) {
  return <h3 className="mt-6 mb-2 px-1 text-[13px] font-semibold text-muted">{children}</h3>;
}

function Row({ label, detail, onClick }: { label: string; detail: string; onClick: () => void }) {
  return (
    <button className="w-full flex items-center justify-between gap-3 min-h-[58px] py-2 text-left" onClick={() => (play('select'), onClick())}>
      <span className="min-w-0">
        <span className="block text-[15px] font-medium text-ink">{label}</span>
        <span className="block text-[13px] text-dim mt-0.5">{detail}</span>
      </span>
      <ChevronRight size={20} className="text-dim shrink-0" />
    </button>
  );
}

/** A labelled slider; the word under it says what the value means. */
function Slider({ label, value, min, max, step, words, onChange, mid = 1 }: { label: string; value: number; min: number; max: number; step: number; words: [string, string, string]; onChange: (v: number) => void; mid?: number }) {
  const word = value < mid - 0.07 ? words[0] : value > mid + 0.07 ? words[2] : words[1];
  const pct = ((value - min) / (max - min)) * 100;
  return (
    <label className="block mt-4">
      <span className="flex items-baseline justify-between">
        <span className="text-[14.5px] font-medium text-ink">{label}</span>
        <span className="text-[13px] text-dim">{word}</span>
      </span>
      <input
        type="range"
        min={min}
        max={max}
        step={step}
        value={value}
        aria-valuetext={word}
        onChange={(e) => onChange(Number(e.target.value))}
        className="rng mt-2.5 w-full"
        style={{ ['--pct' as any]: `${pct}%` }}
      />
    </label>
  );
}
