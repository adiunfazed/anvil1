import { canAddTemplates } from '../ui/Premium';
import { useState } from 'react';
import { PROGRAMS, programTemplates, type Program } from '../lib/programs';
import { getState, putDoc, saveSettings, useStore } from '../store/store';
import { Button, Sheet, toast } from '../ui/kit';
import { back } from '../ui/nav';
import { setUI, useUI } from '../ui/uiState';
import { ProgramCard } from './Onboarding';

export function ProgramSheet() {
  const open = useUI((u) => u.programSheet);
  const current = useStore((s) => s.settings.schedule.programName);
  const [pick, setPick] = useState<Program | null>(null);
  return (
    <Sheet
      open={open}
      onOpenChange={(v) => setUI({ programSheet: v })}
      title="Ready-made splits"
      tall
      footer={
        <Button
          kind="primary"
          size="lg"
          className="w-full"
          disabled={!pick}
          onClick={() => {
            const { templates, schedule } = programTemplates(pick!, getState().settings.gear);
            if (!canAddTemplates(templates.length)) return;
            for (const t of templates) putDoc('templates', t);
            saveSettings({ schedule, weeklyTarget: Math.max(1, schedule.week.filter(Boolean).length) });
            back();
            setUI({ tab: 'train' });
            toast(`${pick!.name} is your split now`);
            setPick(null);
          }}
        >
          {pick ? `Use ${pick.name}` : 'Pick a split'}
        </Button>
      }
    >
      <p className="text-[15px] text-muted mb-4">Adds its workouts and puts them on your week. You can change any of it after. Nothing you have gets deleted.</p>
      <div className="flex flex-col gap-2.5">
        {PROGRAMS.map((p) => (
          <ProgramCard key={p.key} p={p} selected={pick?.key === p.key} badge={current === p.name ? 'Current' : undefined} onPick={() => setPick(p)} inSheet />
        ))}
      </div>
    </Sheet>
  );
}
