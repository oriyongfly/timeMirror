// src/charts/shareCard.ts
import type { DailySummary } from '../domain/types';
import { t } from '../i18n';

const CARD_W = 600;
const CARD_H = 400;
const PRIMARY_COLOR = '#2481cc';

/** Read the Telegram button color variable if available, else the default. */
function primaryColor(): string {
  if (typeof getComputedStyle === 'function' && typeof document !== 'undefined') {
    const value = getComputedStyle(document.documentElement)
      .getPropertyValue('--tg-button-color')
      .trim();
    if (value) return value;
  }
  return PRIMARY_COLOR;
}

/** Format a dateKey (YYYY-MM-DD) as a readable date. */
function formatDate(dateKey: string): string {
  const parts = dateKey.split('-').map(Number);
  if (parts.length !== 3 || parts.some((n) => Number.isNaN(n))) return dateKey;
  const [y, m, d] = parts;
  const date = new Date(Date.UTC(y, m - 1, d));
  return date.toLocaleDateString(undefined, {
    weekday: 'long',
    year: 'numeric',
    month: 'long',
    day: 'numeric',
    timeZone: 'UTC',
  });
}

/**
 * Generate a 600×400 PNG share card for a day's summary.
 *
 * Only aggregate metrics are drawn — no raw activity descriptions are
 * included. If `summary` is null, a "No data logged today" card is produced.
 */
export function generateShareCard(
  summary: DailySummary | null,
  dateKey: string
): Promise<Blob> {
  return new Promise((resolve, reject) => {
    try {
      const canvas = document.createElement('canvas');
      canvas.width = CARD_W;
      canvas.height = CARD_H;

      const ctx = canvas.getContext('2d');
      if (!ctx) {
        reject(new Error('Canvas 2D context unavailable'));
        return;
      }

      // Background
      ctx.fillStyle = primaryColor();
      ctx.fillRect(0, 0, CARD_W, CARD_H);

      // Date heading
      ctx.fillStyle = '#ffffff';
      ctx.font = 'bold 28px sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'top';
      ctx.fillText(formatDate(dateKey), CARD_W / 2, 32);

      if (summary === null) {
        // No-data card
        ctx.font = '24px sans-serif';
        ctx.textBaseline = 'middle';
        ctx.fillText(t('chart.shareCard.noData'), CARD_W / 2, CARD_H / 2);
      } else {
        // Three metric blocks across the middle
        const metrics: Array<{ label: string; value: string }> = [
          {
            label: t('chart.shareCard.metricPlanFidelity'),
            value: `${summary.planFidelity.toFixed(0)}%`,
          },
          {
            label: t('chart.shareCard.metricLongestFocusRun'),
            value: t('chart.common.mins', { mins: summary.longestFocusRun }),
          },
          {
            label: t('chart.shareCard.metricInterruptions'),
            value: String(summary.interruptionCount),
          },
        ];

        const blockW = CARD_W / metrics.length;

        metrics.forEach((metric, i) => {
          const cx = blockW * i + blockW / 2;

          ctx.fillStyle = '#ffffff';
          ctx.font = 'bold 40px sans-serif';
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.fillText(metric.value, cx, CARD_H / 2 - 10);

          ctx.font = '16px sans-serif';
          ctx.fillStyle = 'rgba(255, 255, 255, 0.85)';
          ctx.fillText(metric.label, cx, CARD_H / 2 + 34);
        });
      }

      // Footer
      ctx.fillStyle = 'rgba(255, 255, 255, 0.8)';
      ctx.font = '14px sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'bottom';
      ctx.fillText(t('chart.shareCard.footer'), CARD_W / 2, CARD_H - 16);

      // Export to PNG blob
      canvas.toBlob((blob) => {
        if (blob) resolve(blob);
        else reject(new Error('canvas.toBlob returned null'));
      }, 'image/png');
    } catch (err) {
      reject(err instanceof Error ? err : new Error(String(err)));
    }
  });
}

/**
 * Share the blob via the Web Share API when available, otherwise fall back to
 * downloading it as a file.
 */
export async function shareOrDownload(
  blob: Blob,
  filename: string
): Promise<void> {
  const file = new File([blob], filename, { type: 'image/png' });

  if (
    typeof navigator !== 'undefined' &&
    typeof navigator.share === 'function' &&
    typeof navigator.canShare === 'function' &&
    navigator.canShare({ files: [file] })
  ) {
    try {
      await navigator.share({
        files: [file],
        title: t('chart.shareCard.shareTitle'),
      });
      return;
    } catch {
      // User cancelled or share failed — fall through to download.
    }
  }

  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}