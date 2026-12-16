import type { RealityEntry } from '../domain/types';

export interface FlowChain {
  type: 'distraction-cascade' | 'flow-state';
  entries: RealityEntry[];
  totalMins: number;
  length: number;
}

const MIN_MS = 60_000;

export function buildChain(
  startIndex: number,
  reality: RealityEntry[]
): FlowChain {
  const first = reality[startIndex];
  const polarity = first.planned;

  const entries: RealityEntry[] = [];
  let i = startIndex;
  while (i < reality.length && reality[i].planned === polarity) {
    entries.push(reality[i]);
    i++;
  }

  const totalMins = entries.reduce(
    (sum, e) => sum + (e.endTimestamp - e.startTimestamp) / MIN_MS,
    0
  );

  return {
    type: polarity ? 'flow-state' : 'distraction-cascade',
    entries,
    totalMins,
    length: entries.length,
  };
}

export function generateFlowChains(reality: RealityEntry[]): FlowChain[] {
  if (reality.length === 0) return [];

  const chains: FlowChain[] = [];
  let i = 0;
  while (i < reality.length) {
    const chain = buildChain(i, reality);
    if (chain.length >= 2) chains.push(chain);
    i += chain.length;
  }

  return chains;
}