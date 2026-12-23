export type Priority = 'must-do' | 'should-do' | 'nice-to-have';
export type TimeFormat = '12h' | '24h';
export type Theme = 'light' | 'dark' | 'system';
export type EntrySource = 'manual' | 'timer';

export interface PlanBlock {
  id: string;
  dateKey: string;
  startTimestamp: number;
  durationMins: number;
  label: string;
  category: string;
  priority: Priority;
  mustDo: boolean;
  estimatedMins?: number;
  templateOrigin?: string;
}

export type UnplannedReason =
  | 'PEER_PRESSURE'
  | 'CARELESSNESS'
  | 'FORGOT_TO_CHECK_PAGE'
  | 'FATIGUE'
  | 'EMERGENCY'
  | 'PROCRASTINATION'
  | 'DISTRACTION'
  | 'OTHER';

export interface RealityEntry {
  id: string;
  dateKey: string;
  startTimestamp: number;
  endTimestamp: number;
  description: string;
  planned: boolean;
  category: string;
  linkedPlanBlockId?: string;
  must?: boolean;
  unplannedReason?: UnplannedReason;
  unplannedReasonNote?: string;
  source: EntrySource;
}

export interface Completion {
  planBlockId: string;
  completed: boolean;
  completedAt?: number;
}

export interface TemplateBlock {
  offsetMins: number;
  durationMins: number;
  label: string;
  category: string;
  priority: Priority;
  mustDo: boolean;
  estimatedMins?: number;
}

export interface Template {
  id: string;
  name: string;
  weekdayHint?: number;
  blocks: TemplateBlock[];
}

export interface Settings {
  timeFormat: TimeFormat;
  dayStartHour: number;
  theme: Theme;
  reminderMorningTime?: string;
  reminderEveningTime?: string;
  quietHoursStart?: string;
  quietHoursEnd?: string;
}

export interface SchemaMeta {
  version: number;
  createdAt: number;
  lastMigratedAt: number;
}

export interface Day {
  dateKey: string;
  timezone: string;
  dayStartHour: number;
  notes?: string;
}

export interface ActiveTimer {
  startTimestamp: number;
  description: string;
  category: string;
  planned: boolean;
}

export interface DailySummary {
  dateKey: string;
  planFidelity: number;
  interruptionCount: number;
  interruptionCost: number;
  longestFocusRun: number;
  contextSwitches: number;
  unaccountedMins: number;
  avgBlockExecution: number;
  bestFocusHour: number | null;
  highestFailureHour: number | null;
  totalPlannedMins: number;
  totalRealityMins: number;
  planCoverage?: number;
  planAdherence?: number;
  performanceScore?: number;
  captureCompleteness?: number;
  performanceComponents?: {
    planAdherence: number;
    captureCompleteness: number;
    unplannedControl: number;
    consistency: number;
  };
}

export type ExperimentMetric =
  | 'planFidelity'
  | 'distractionCost'
  | 'longestFocusRun';

export interface ExperimentResult {
  beforeAvg: number;
  afterAvg: number;
  daysCompared: number;
}

export interface Experiment {
  id: string;
  title: string;
  metric: ExperimentMetric;
  startedAt: number;
  startedDateKey: string;
  targetDays: number;
  status: 'active' | 'completed' | 'cancelled';
  result?: ExperimentResult;
}

export interface AppState {
  plan: PlanBlock[];
  reality: RealityEntry[];
  completions: Completion[];
  templates: Template[];
  days: Day[];
  settings: Settings;
  meta: SchemaMeta;
  currentView: string;
  activeTimer: ActiveTimer | null;
  summaries: DailySummary[];
  activeExperiment: Experiment | null;
  experiments: Experiment[];
  selectedDateKey: string;
  editOverride: boolean;
}