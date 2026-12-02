import type { Puzzle } from './types.ts';

export interface ShareInfo {
	title: string;
	subtitle: string;
	stats: string[];
	puzzle: Puzzle;
	hue: number;
}

function shape(puzzle: Puzzle) {
	const cells = new Set<string>();
	let rows = 0;
	let cols = 0;
	for (const [word, r, c, d] of puzzle.g) {
		for (let i = 0; i < word.length; i++) {
			const rr = d ? r + i : r;
			const cc = d ? c : c + i;
			cells.add(rr + ',' + cc);
			rows = Math.max(rows, rr + 1);
			cols = Math.max(cols, cc + 1);
		}
	}
	return { cells, rows, cols };
}

/** The grid outline without any letters, so sharing never spoils the puzzle. */
export function shareText(info: ShareInfo): string {
	const { cells, rows, cols } = shape(info.puzzle);
	const lines: string[] = [];
	for (let r = 0; r < rows; r++) {
		let line = '';
		for (let c = 0; c < cols; c++) line += cells.has(r + ',' + c) ? '🟦' : '⬛';
		lines.push(line);
	}
	return [info.title + ' · ' + info.subtitle, info.stats.join(' · '), ...lines, location.origin].join('\n');
}

export function shareCard(info: ShareInfo): Promise<Blob | null> {
	const width = 720;
	const height = 960;
	const canvas = document.createElement('canvas');
	canvas.width = width;
	canvas.height = height;
	const g = canvas.getContext('2d');
	if (!g) return Promise.resolve(null);
	const font =
		'ui-rounded, system-ui, -apple-system, "PingFang SC", "Microsoft YaHei", "Noto Sans CJK SC", sans-serif';

	const sky = g.createLinearGradient(0, 0, 0, height);
	sky.addColorStop(0, '#0d1132');
	sky.addColorStop(1, '#060817');
	g.fillStyle = sky;
	g.fillRect(0, 0, width, height);
	const glow = g.createRadialGradient(120, 60, 0, 120, 60, 560);
	glow.addColorStop(0, `hsla(${info.hue}, 85%, 50%, 0.45)`);
	glow.addColorStop(1, 'transparent');
	g.fillStyle = glow;
	g.fillRect(0, 0, width, height);

	for (let line = 0; line < 4; line++) {
		g.strokeStyle = `hsla(${info.hue + line * 25}, 90%, 65%, 0.28)`;
		g.lineWidth = 3;
		g.beginPath();
		for (let x = 0; x <= width; x += 8) {
			const p = x / width;
			const y = 760 + line * 34 + Math.sin(p * Math.PI * (3 + line) + line) * 26 * Math.sin(p * Math.PI);
			if (x === 0) g.moveTo(x, y);
			else g.lineTo(x, y);
		}
		g.stroke();
	}

	const accent = g.createLinearGradient(0, 0, width, 0);
	accent.addColorStop(0, `hsl(${info.hue}, 88%, 60%)`);
	accent.addColorStop(1, `hsl(${info.hue + 70}, 92%, 68%)`);

	g.textAlign = 'center';
	g.fillStyle = accent;
	g.font = `800 64px ${font}`;
	g.fillText(info.title, width / 2, 118);
	g.fillStyle = '#9aa3d0';
	g.font = `600 30px ${font}`;
	g.fillText(info.subtitle, width / 2, 168);

	const { cells, rows, cols } = shape(info.puzzle);
	const cell = Math.min(60, 460 / cols, 420 / rows);
	const gap = cell * 0.12;
	const left = (width - cols * cell) / 2;
	const top = 220 + (440 - rows * cell) / 2;
	g.fillStyle = accent;
	for (const key of cells) {
		const [r, c] = key.split(',').map(Number);
		g.beginPath();
		g.roundRect(left + c * cell + gap / 2, top + r * cell + gap / 2, cell - gap, cell - gap, cell * 0.2);
		g.fill();
	}

	g.fillStyle = '#eef1ff';
	g.font = `700 34px ${font}`;
	g.fillText(info.stats.join('   ·   '), width / 2, 720);
	g.fillStyle = '#6670a3';
	g.font = `600 24px ${font}`;
	g.fillText(location.host, width / 2, 915);

	return new Promise((resolve) => canvas.toBlob(resolve, 'image/png'));
}

/** The async clipboard only exists on HTTPS pages, so fall back to the selection-based copy. */
export async function copyText(text: string): Promise<boolean> {
	try {
		await navigator.clipboard.writeText(text);
		return true;
	} catch {
		const area = document.createElement('textarea');
		area.value = text;
		area.setAttribute('readonly', '');
		area.style.cssText = 'position:fixed;top:0;left:0;opacity:0';
		document.body.append(area);
		area.select();
		area.setSelectionRange(0, text.length);
		let copied = false;
		try {
			copied = document.execCommand('copy');
		} catch {
			copied = false;
		}
		area.remove();
		return copied;
	}
}
