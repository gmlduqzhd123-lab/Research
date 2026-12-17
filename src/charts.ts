import { chartSize, type ChartSpec } from './research';

/** Pixels a millimetre at about 250 dpi, sharp enough in print and small in the file. */
const scale = 10;
const colors = { before: '#9aa7bd', after: '#2f5bd3', text: '#1c2433', axis: '#5b6577', grid: '#e3e8f2' };
const font = '"Noto Sans KR", "Malgun Gothic", "Apple SD Gothic Neo", sans-serif';

/** A round axis top a little above the largest value (a percentage stops at 100). */
export function axisTop(values: readonly number[], unit: string) {
  const largest = Math.max(...values, 0);
  if (unit === '%' && largest <= 100) return 100;
  if (largest <= 0) return 1;
  const step = 10 ** Math.floor(Math.log10(largest));
  // Tops that split into four even grid steps; a little room above for the value labels.
  return [1, 2, 3, 4, 5, 6, 8, 10].map(factor => factor * step).find(value => value >= largest * 1.08) ?? 10 * step;
}

const number = (value: number) => (Number.isInteger(value) ? String(value) : String(Number(value.toFixed(2))));

/** Draws the chart on a canvas: grouped bars, value labels, the standard deviation when known. */
export function drawChart(spec: ChartSpec, canvas: HTMLCanvasElement = document.createElement('canvas')) {
  const width = chartSize.width * scale;
  const height = chartSize.height * scale;
  canvas.width = width;
  canvas.height = height;
  const context = canvas.getContext('2d');
  if (!context) throw new Error('이 브라우저에서 그래프를 그릴 수 없습니다.');
  context.fillStyle = '#ffffff';
  context.fillRect(0, 0, width, height);
  const left = 110;
  const right = width - 30;
  const top = 70;
  const bottom = height - 110;
  const values = spec.bars.flatMap(bar => [bar.before + (bar.sd?.[0] ?? 0), bar.after + (bar.sd?.[1] ?? 0)]);
  const max = axisTop(values, spec.unit);
  const y = (value: number) => bottom - (Math.max(0, value) / max) * (bottom - top);

  // Grid and axis labels.
  context.font = `26px ${font}`;
  context.textAlign = 'right';
  context.textBaseline = 'middle';
  for (let i = 0; i <= 4; i++) {
    const value = (max / 4) * i;
    context.strokeStyle = i === 0 ? colors.axis : colors.grid;
    context.lineWidth = i === 0 ? 3 : 2;
    context.beginPath();
    context.moveTo(left, y(value));
    context.lineTo(right, y(value));
    context.stroke();
    context.fillStyle = colors.axis;
    context.fillText(number(value), left - 14, y(value));
  }
  context.save();
  context.translate(30, (top + bottom) / 2);
  context.rotate(-Math.PI / 2);
  context.textAlign = 'center';
  context.fillText(`(${spec.unit})`, 0, 0);
  context.restore();

  // Legend.
  context.textAlign = 'left';
  context.font = `28px ${font}`;
  [
    ['사전', colors.before],
    ['사후', colors.after],
  ].forEach(([label, color], i) => {
    const x = right - 260 + i * 130;
    context.fillStyle = color;
    context.fillRect(x, 22, 28, 28);
    context.fillStyle = colors.text;
    context.fillText(label, x + 38, 37);
  });

  // Bars.
  const slot = (right - left) / spec.bars.length;
  const barWidth = Math.min(110, slot * 0.3);
  spec.bars.forEach((bar, i) => {
    const center = left + slot * (i + 0.5);
    (
      [
        ['before', bar.before, bar.sd?.[0]],
        ['after', bar.after, bar.sd?.[1]],
      ] as const
    ).forEach(([key, value, sd], j) => {
      const x = center + (j === 0 ? -barWidth - 6 : 6);
      context.fillStyle = colors[key];
      context.fillRect(x, y(value), barWidth, bottom - y(value));
      if (sd) {
        context.strokeStyle = colors.text;
        context.lineWidth = 2;
        const mid = x + barWidth / 2;
        context.beginPath();
        context.moveTo(mid, y(value + sd));
        context.lineTo(mid, y(Math.max(0, value - sd)));
        context.moveTo(mid - 10, y(value + sd));
        context.lineTo(mid + 10, y(value + sd));
        context.stroke();
      }
      context.fillStyle = colors.text;
      context.font = `bold 26px ${font}`;
      context.textAlign = 'center';
      context.textBaseline = 'bottom';
      // Above the error bar when there is one, so the two never cross.
      context.fillText(number(value), x + barWidth / 2, y(value + (sd ?? 0)) - 8);
    });
    context.font = `28px ${font}`;
    context.textBaseline = 'top';
    context.fillText(bar.label.length > 16 ? `${bar.label.slice(0, 15)}…` : bar.label, center, bottom + 18);
  });
  if (spec.bars.some(bar => bar.sd)) {
    context.font = `22px ${font}`;
    context.textAlign = 'left';
    context.fillStyle = colors.axis;
    context.fillText('오차 막대: 표준편차', left, bottom + 66);
  }
  return canvas;
}

/** The chart as JPEG, the image format the HWPX and DOCX writers place. */
export function chartJpeg(spec: ChartSpec): Promise<Blob> {
  const canvas = drawChart(spec);
  return new Promise((resolve, reject) =>
    canvas.toBlob(blob => (blob ? resolve(blob) : reject(new Error('그래프를 만들지 못했습니다.'))), 'image/jpeg', 0.92),
  );
}

/** Every chart of the report by its block id. */
export async function chartImages(specs: readonly ChartSpec[]) {
  return new Map(await Promise.all(specs.map(async spec => [spec.id, await chartJpeg(spec)] as const)));
}
