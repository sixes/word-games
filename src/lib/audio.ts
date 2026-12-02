let context: AudioContext | null = null;
let enabled = true;

export function setSound(on: boolean) {
	enabled = on;
}

function ctx(): AudioContext | null {
	if (!enabled || typeof window === 'undefined') return null;
	try {
		context ??= new AudioContext();
		if (context.state === 'suspended') void context.resume();
		return context;
	} catch {
		return null;
	}
}

function tone(freq: number, start: number, length: number, type: OscillatorType = 'sine', gain = 0.12) {
	const audio = ctx();
	if (!audio) return;
	const osc = audio.createOscillator();
	const amp = audio.createGain();
	const t = audio.currentTime + start;
	osc.type = type;
	osc.frequency.setValueAtTime(freq, t);
	amp.gain.setValueAtTime(0.0001, t);
	amp.gain.exponentialRampToValueAtTime(gain, t + 0.015);
	amp.gain.exponentialRampToValueAtTime(0.0001, t + length);
	osc.connect(amp).connect(audio.destination);
	osc.start(t);
	osc.stop(t + length + 0.02);
}

const SCALE = [261.63, 293.66, 329.63, 392.0, 440.0, 523.25, 587.33, 659.25, 783.99];

export const sfx = {
	pick(step: number) {
		tone(SCALE[Math.min(step, SCALE.length - 1)], 0, 0.16, 'triangle', 0.1);
	},
	unpick() {
		tone(220, 0, 0.08, 'sine', 0.05);
	},
	found(length: number) {
		for (let i = 0; i < Math.min(length, 6); i++) tone(SCALE[i + 2], i * 0.06, 0.28, 'triangle', 0.1);
	},
	bonus() {
		tone(987.77, 0, 0.09, 'square', 0.04);
		tone(1318.5, 0.08, 0.2, 'square', 0.04);
	},
	miss() {
		tone(150, 0, 0.18, 'sawtooth', 0.05);
	},
	tap() {
		tone(520, 0, 0.05, 'sine', 0.05);
	},
	right() {
		tone(659.25, 0, 0.12, 'triangle', 0.1);
		tone(987.77, 0.09, 0.24, 'triangle', 0.1);
	},
	wrong() {
		tone(196, 0, 0.14, 'sawtooth', 0.05);
		tone(155.56, 0.11, 0.26, 'sawtooth', 0.05);
	},
	win() {
		[523.25, 659.25, 783.99, 1046.5, 783.99, 1046.5, 1318.5].forEach((f, i) =>
			tone(f, i * 0.11, 0.5, 'triangle', 0.11)
		);
	}
};

export function canSpeak(): boolean {
	return typeof window !== 'undefined' && 'speechSynthesis' in window;
}

export function speak(text: string) {
	if (!canSpeak()) return;
	const utterance = new SpeechSynthesisUtterance(text);
	utterance.lang = 'en-US';
	utterance.rate = 0.88;
	speechSynthesis.cancel();
	speechSynthesis.speak(utterance);
}

export function buzz(pattern: number | number[]) {
	if (enabled && typeof navigator !== 'undefined' && 'vibrate' in navigator) navigator.vibrate(pattern);
}
