import { useState } from 'react';
import { PROGRAMS, programTemplates, type Program } from '../lib/programs';
import { putDoc, saveSettings, useStore } from '../store/store';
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
      title="Programs"
      tall
      footer={
        <Button
          kind="primary"
          size="lg"
          className="w-full"
          disabled={!pick}
          onClick={() => {
            const { templates, schedule } = programTemplates(pick!);
            for (const t of templates) putDoc('templates', t);
            saveSettings({ schedule });
            back();
            setUI({ tab: 'train' });
            toast(`${pick!.name} is your plan now`);
            setPick(null);
          }}
        >
          {pick ? `Use ${pick.name}` : 'Pick a program'}
        </Button>
      }
    >
      <p className="text-[15px] text-muted mb-4">Adds the workouts and sets your week. Nothing you have gets deleted.</p>
      <div className="flex flex-col gap-2.5">
        {PROGRAMS.map((p) => (
          <ProgramCard key={p.key} p={p} selected={pick?.key === p.key} badge={current === p.name ? 'Current' : undefined} onPick={() => setPick(p)} inSheet />
        ))}
      </div>
    </Sheet>
  );
}
