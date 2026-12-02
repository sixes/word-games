/** Shared with the background canvas: gameplay pushes energy in, the waves spend it. */
export const fx = { energy: 0, hue: 172 };

export function pulse(amount = 1) {
	fx.energy = Math.min(3, fx.energy + amount);
}
