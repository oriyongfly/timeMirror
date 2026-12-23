// src/charts/radialGauge.ts

export interface RadialGaugeOptions {
  size?: number;
  strokeWidth?: number;
  trackColor?: string;
  labelColor?: string;
}

function colorForFraction(fraction: number): string {
  if (fraction >= 0.9) return '#2e7d32'; // green
  if (fraction >= 0.5) return '#f9a825'; // amber
  return '#c62828'; // red
}

/**
 * Renders a radial progress gauge into `container`.
 * The caller is responsible for clearing the container before each call.
 */
export function renderRadialGauge(
  container: HTMLElement,
  fraction: number,
  options: RadialGaugeOptions = {}
): void {
  const clamped = Math.min(1, Math.max(0, fraction));
  const size = options.size ?? 120;
  const strokeWidth = options.strokeWidth ?? 10;
  const trackColor = options.trackColor ?? 'rgba(255,255,255,0.12)';
  const labelColor = options.labelColor ?? 'currentColor';

  const radius = (size - strokeWidth) / 2;
  const cx = size / 2;
  const cy = size / 2;
  const circumference = 2 * Math.PI * radius;
  const dashOffset = circumference * (1 - clamped);

  const svgNS = 'http://www.w3.org/2000/svg';
  const svg = document.createElementNS(svgNS, 'svg');
  svg.setAttribute('viewBox', `0 0 ${size} ${size}`);
  svg.setAttribute('width', String(size));
  svg.setAttribute('height', String(size));
  svg.setAttribute('role', 'img');
  svg.setAttribute(
    'aria-label',
    `Plan completeness: ${Math.round(clamped * 100)}%`
  );

  // Background track
  const track = document.createElementNS(svgNS, 'circle');
  track.setAttribute('cx', String(cx));
  track.setAttribute('cy', String(cy));
  track.setAttribute('r', String(radius));
  track.setAttribute('fill', 'none');
  track.setAttribute('stroke', trackColor);
  track.setAttribute('stroke-width', String(strokeWidth));
  svg.appendChild(track);

  // Foreground progress arc
  const progress = document.createElementNS(svgNS, 'circle');
  progress.setAttribute('cx', String(cx));
  progress.setAttribute('cy', String(cy));
  progress.setAttribute('r', String(radius));
  progress.setAttribute('fill', 'none');
  progress.setAttribute('stroke', colorForFraction(clamped));
  progress.setAttribute('stroke-width', String(strokeWidth));
  progress.setAttribute('stroke-linecap', 'round');
  progress.setAttribute('stroke-dasharray', String(circumference));
  progress.setAttribute('stroke-dashoffset', String(dashOffset));
  // Rotate so the arc starts at 12 o'clock.
  progress.setAttribute(
    'transform',
    `rotate(-90 ${cx} ${cy})`
  );
  svg.appendChild(progress);

  // Center percentage text
  const text = document.createElementNS(svgNS, 'text');
  text.setAttribute('x', String(cx));
  text.setAttribute('y', String(cy));
  text.setAttribute('text-anchor', 'middle');
  text.setAttribute('dominant-baseline', 'central');
  text.setAttribute('font-size', String(Math.round(size * 0.22)));
  text.setAttribute('fill', labelColor);
  text.textContent = `${Math.round(clamped * 100)}%`;
  svg.appendChild(text);

  container.appendChild(svg);
}