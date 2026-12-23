// src/charts/radialGauge.ts

export type RadialGaugeTone = 'good' | 'warn' | 'bad' | 'neutral';

export interface RadialGaugeOptions {
  value: number;
  label: string;
  caption?: string;
  tone?: RadialGaugeTone;
  size?: number;
}

/**
 * Renders a radial progress gauge into `container`.
 * The caller is responsible for clearing the container before each call.
 */
export function drawRadialGauge(
  container: HTMLElement,
  options: RadialGaugeOptions
): void {
  const value = Math.min(1, Math.max(0, options.value));
  const tone: RadialGaugeTone = options.tone ?? 'neutral';
  const size = options.size ?? 120;
  const strokeWidth = size / 12;

  const radius = (size - strokeWidth) / 2;
  const cx = size / 2;
  const cy = size / 2;
  const circumference = 2 * Math.PI * radius;
  const dashOffset = circumference * (1 - value);

  const percent = Math.round(value * 100);
  const ariaLabel =
    options.caption !== undefined && options.caption !== ''
      ? `${options.label}: ${percent}% ${options.caption}`
      : `${options.label}: ${percent}%`;

  const svgNS = 'http://www.w3.org/2000/svg';
  const svg = document.createElementNS(svgNS, 'svg');
  svg.setAttribute('viewBox', `0 0 ${size} ${size}`);
  svg.setAttribute('width', String(size));
  svg.setAttribute('height', String(size));
  svg.setAttribute('role', 'img');
  svg.setAttribute('aria-label', ariaLabel);
  svg.setAttribute('class', `radial-gauge radial-gauge--${tone}`);

  // Background track
  const track = document.createElementNS(svgNS, 'circle');
  track.setAttribute('cx', String(cx));
  track.setAttribute('cy', String(cy));
  track.setAttribute('r', String(radius));
  track.setAttribute('fill', 'none');
  track.setAttribute('stroke-width', String(strokeWidth));
  track.setAttribute('class', 'radial-gauge__track');
  svg.appendChild(track);

  // Foreground progress arc
  const progress = document.createElementNS(svgNS, 'circle');
  progress.setAttribute('cx', String(cx));
  progress.setAttribute('cy', String(cy));
  progress.setAttribute('r', String(radius));
  progress.setAttribute('fill', 'none');
  progress.setAttribute('stroke-width', String(strokeWidth));
  progress.setAttribute('stroke-linecap', 'round');
  progress.setAttribute('stroke-dasharray', String(circumference));
  progress.setAttribute('stroke-dashoffset', String(dashOffset));
  progress.setAttribute('class', 'radial-gauge__progress');
  // Rotate so the arc starts at 12 o'clock.
  progress.setAttribute('transform', `rotate(-90 ${cx} ${cy})`);
  svg.appendChild(progress);

  // Center percentage text
  const text = document.createElementNS(svgNS, 'text');
  text.setAttribute('x', String(cx));
  text.setAttribute('y', String(cy));
  text.setAttribute('text-anchor', 'middle');
  text.setAttribute('dominant-baseline', 'central');
  text.setAttribute('font-size', String(Math.round(size * 0.22)));
  text.setAttribute('class', 'radial-gauge__value');
  text.textContent = `${percent}%`;
  svg.appendChild(text);

  container.appendChild(svg);
}