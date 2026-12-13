export interface PlanItem {
  time: string;          // "8:00 AM"
  label: string;
  durationMins: number;
  startMins: number;     // minutes since 8:00 AM base
}

export interface RealityEntry {
  text: string;
  startTime: string;     // "8:00 AM"
  endTime: string;
  startMins: number;
  endMins: number;
  durationMins: number;
  type: string;          // "planned" | "unplanned" | "break"
  planned: boolean;
  subcat: string;        // "deep-work" | "emails" | "notifications" | "social"
}

export interface Completions {
  [planItemIndex: number]: boolean;
}

export interface Settings {
  [key: string]: unknown;
}

export interface AppState {
  date: string;
  plan: PlanItem[];
  reality: RealityEntry[];
  completions: Completions;
  settings: Settings;
}