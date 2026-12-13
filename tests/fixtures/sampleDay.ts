import type { PlanItem, RealityEntry, Completions } from '../../src/domain/types';

// Prototype DEFAULT_PLAN — 5 blocks, 8:00 AM base.
export const SAMPLE_PLAN: PlanItem[] = [
  { time: '8:00 AM',  label: 'Exercise',   durationMins: 30,  startMins: 0   },
  { time: '8:30 AM',  label: 'Deep Work',  durationMins: 120, startMins: 30  },
  { time: '10:30 AM', label: 'Emails',     durationMins: 30,  startMins: 150 },
  { time: '11:00 AM', label: 'Lunch',      durationMins: 60,  startMins: 180 },
  { time: '12:00 PM', label: 'Admin',      durationMins: 60,  startMins: 240 },
];

// Hand-crafted reality: planned work, unplanned distractions, and a break.
export const SAMPLE_REALITY: RealityEntry[] = [
  { text: 'Exercise',      startTime: '8:00 AM',  endTime: '8:30 AM',  startMins: 0,   endMins: 30,  durationMins: 30,  type: 'planned',   planned: true,  subcat: 'exercise'      },
  { text: 'Deep Work',     startTime: '8:30 AM',  endTime: '10:15 AM', startMins: 30,  endMins: 135, durationMins: 105, type: 'planned',   planned: true,  subcat: 'deep-work'     },
  { text: 'Notifications', startTime: '10:15 AM', endTime: '10:30 AM', startMins: 135, endMins: 150, durationMins: 15,  type: 'unplanned', planned: false, subcat: 'notifications' },
  { text: 'Emails',        startTime: '10:30 AM', endTime: '11:00 AM', startMins: 150, endMins: 180, durationMins: 30,  type: 'planned',   planned: true,  subcat: 'emails'        },
  { text: 'Social media',  startTime: '11:00 AM', endTime: '11:20 AM', startMins: 180, endMins: 200, durationMins: 20,  type: 'unplanned', planned: false, subcat: 'social'        },
  { text: 'Lunch',         startTime: '11:20 AM', endTime: '12:00 PM', startMins: 200, endMins: 240, durationMins: 40,  type: 'break',     planned: false, subcat: 'lunch'         },
  { text: 'Admin',         startTime: '12:00 PM', endTime: '12:45 PM', startMins: 240, endMins: 285, durationMins: 45,  type: 'planned',   planned: true,  subcat: 'admin'         },
  { text: 'Notifications', startTime: '12:45 PM', endTime: '1:00 PM',  startMins: 285, endMins: 300, durationMins: 15,  type: 'unplanned', planned: false, subcat: 'notifications' },
];

// Exercise (index 0) and Emails (index 2) marked done.
export const SAMPLE_COMPLETIONS: Completions = { 0: true, 2: true };