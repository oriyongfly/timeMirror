// src/domain/defaultTemplates.ts
import type { Template, TemplateBlock } from './types';

const DAY_MINS = 1440;

function block(
  offsetMins: number,
  durationMins: number,
  label: string,
  category: string,
  priority: TemplateBlock['priority'] = 'should-do',
  mustDo = false
): TemplateBlock {
  return { offsetMins, durationMins, label, category, priority, mustDo };
}

/**
 * Given the existing blocks (which start at offset 0), prepend a Sleep block
 * and append a Free time filler so the template covers exactly 1440 minutes
 * from offset 0 with no overlap.
 */
function withSleepAndFiller(blocks: TemplateBlock[]): TemplateBlock[] {
  const sleepMins = 480; // 8h
  const shifted = blocks.map((b) => ({ ...b, offsetMins: b.offsetMins + sleepMins }));
  const last = shifted[shifted.length - 1];
  const fillerStart = last.offsetMins + last.durationMins;
  const fillerMins = DAY_MINS - fillerStart;

  const result: TemplateBlock[] = [
    block(0, sleepMins, 'Sleep', 'sleep', 'must-do', true),
    ...shifted,
  ];

  if (fillerMins > 0) {
    result.push(block(fillerStart, fillerMins, 'Free time', 'break'));
  }

  return result;
}

export const DEFAULT_TEMPLATES: Template[] = [
  {
    id: 'tpl-deep-work',
    name: 'Deep Work Day',
    blocks: withSleepAndFiller([
      block(0,   30,  'Exercise',  'exercise',  'must-do', true),
      block(30,  120, 'Deep Work', 'deep-work'),
      block(150, 15,  'Break',     'break'),
      block(165, 90,  'Deep Work', 'deep-work'),
      block(255, 60,  'Lunch',     'lunch'),
      block(315, 60,  'Admin',     'admin'),
      block(375, 30,  'Emails',    'emails'),
      block(405, 60,  'Learning',  'learning'),
    ]),
  },
  {
    id: 'tpl-meetings',
    name: 'Meeting Day',
    blocks: withSleepAndFiller([
      block(0,   30,  'Exercise', 'exercise',  'must-do', true),
      block(30,  30,  'Planning', 'planning'),
      block(60,  120, 'Meetings', 'meetings'),
      block(180, 60,  'Lunch',    'lunch'),
      block(240, 60,  'Admin',    'admin'),
      block(300, 60,  'Emails',   'emails'),
      block(360, 30,  'Review',   'admin'),
    ]),
  },
  {
    id: 'tpl-light',
    name: 'Light Day',
    blocks: withSleepAndFiller([
      block(0,   30,  'Exercise', 'exercise',  'must-do', true),
      block(30,  30,  'Emails',   'emails'),
      block(60,  60,  'Lunch',    'lunch'),
      block(120, 60,  'Admin',    'admin'),
      block(180, 60,  'Learning', 'learning'),
    ]),
  },
];