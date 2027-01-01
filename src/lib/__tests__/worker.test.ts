import { describe, expect, it } from 'vitest';
// @ts-ignore plain JS worker
import { ACTIONS, buildMessages, chatOut, NO_ACTIONS } from '../../../coach-worker/worker.js';

describe('coach worker: chat that can act', () => {
  const body = { context: 'Saved workouts: "Push Day": Bench Press 4x6.', messages: [{ role: 'user', text: 'add face pulls to push day' }] };
  it('apps that can act get the action rules; older apps are told never to claim a change', () => {
    expect(buildMessages({ ...body, tools: true })[0].content).toContain(ACTIONS);
    const old = buildMessages(body)[0].content;
    expect(old).toContain(NO_ACTIONS);
    expect(old).not.toContain('"actions"');
  });
  it('turns the model JSON into a reply and actions, and survives bad output', () => {
    expect(chatOut('{"reply":"Added face pulls.","actions":[{"type":"edit_workout","workout":"Push Day","exercises":[]},"junk",{"no":"type"}]}')).toEqual({ reply: 'Added face pulls.', actions: [{ type: 'edit_workout', workout: 'Push Day', exercises: [] }] });
    expect(chatOut('Just plain text')).toEqual({ reply: 'Just plain text', actions: [] });
    expect(chatOut('{"actions":[{"type":"add_water","ml":250}]}').reply).toBe('Done.');
    expect(chatOut(JSON.stringify({ reply: 'x', actions: Array.from({ length: 40 }, () => ({ type: 'add_water', ml: 1 })) })).actions).toHaveLength(12);
  });
});
