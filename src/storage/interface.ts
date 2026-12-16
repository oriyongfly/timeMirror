import type { AppState, PlanBlock, RealityEntry } from '../domain/types';

export interface DateRange {
  from: string; // ISO date "YYYY-MM-DD"
  to: string;   // ISO date "YYYY-MM-DD"
}

export interface StorageAdapter {
  readAll(dateRange?: DateRange): Promise<AppState>;
  writeEntry(entry: RealityEntry): Promise<void>;
  deleteEntry(id: string): Promise<void>;
  writePlanBlock(block: PlanBlock): Promise<void>;
  deletePlanBlock(id: string): Promise<void>;
  replaceAll(state: AppState): Promise<void>;
  clear(): Promise<void>;
}