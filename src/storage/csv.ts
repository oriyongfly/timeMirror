// src/storage/csv.ts
import type { PlanBlock, RealityEntry } from '../domain/types';

/**
 * Wrap a field in double quotes when it contains a comma, a double quote,
 * or a newline; embedded quotes are doubled. Otherwise return it verbatim.
 */
export function escapeCsvField(value: string): string {
  const needsQuoting =
    value.includes(',') || value.includes('"') || value.includes('\n');
  if (!needsQuoting) return value;
  return `"${value.replace(/"/g, '""')}"`;
}

function toRow(fields: Array<string | number | boolean>): string {
  return fields.map((f) => escapeCsvField(String(f))).join(',');
}

function minutesBetween(startMs: number, endMs: number): number {
  return Math.round((endMs - startMs) / 60_000);
}

export function realityToCsv(reality: RealityEntry[]): string {
  const header =
    'date,start,end,minutes,planned,category,description,source,must,linkedPlanBlockId,unplannedReason,unplannedReasonNote';
  const rows = [...reality]
    .sort((a, b) => a.startTimestamp - b.startTimestamp)
    .map((entry) =>
      toRow([
        entry.dateKey,
        new Date(entry.startTimestamp).toISOString(),
        new Date(entry.endTimestamp).toISOString(),
        minutesBetween(entry.startTimestamp, entry.endTimestamp),
        entry.planned,
        entry.category,
        entry.description,
        entry.source,
        entry.must === true ? 'true' : '',
        entry.linkedPlanBlockId ?? '',
        entry.unplannedReason ?? '',
        entry.unplannedReasonNote ?? '',
      ])
    );
  return [header, ...rows].join('\n') + '\n';
}

export function planToCsv(plan: PlanBlock[]): string {
  const header = 'date,start,minutes,category,label,priority,mustDo';
  const rows = [...plan]
    .sort((a, b) => a.startTimestamp - b.startTimestamp)
    .map((block) =>
      toRow([
        block.dateKey,
        new Date(block.startTimestamp).toISOString(),
        block.durationMins,
        block.category,
        block.label,
        block.priority,
        block.mustDo,
      ])
    );
  return [header, ...rows].join('\n') + '\n';
}