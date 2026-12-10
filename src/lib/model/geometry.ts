import type { Rect, Side, Size } from "./types.js";

export function toPixels(size: Size, total: number, rem = 16): number {
	if (typeof size === "number") {
		return (size / 100) * total;
	}

	const value = Number.parseFloat(size);

	if (size.endsWith("px")) {
		return value;
	}

	if (size.endsWith("rem")) {
		return value * rem;
	}

	return (value / 100) * total;
}

export function toPercent(size: Size, total: number, rem = 16): number {
	return total > 0 ? (toPixels(size, total, rem) / total) * 100 : 0;
}

export function bodyZone(rect: Rect, x: number, y: number, edge = 0.28): Side | "center" {
	const distances: [Side, number][] = [
		["left", (x - rect.x) / rect.width],
		["right", (rect.x + rect.width - x) / rect.width],
		["top", (y - rect.y) / rect.height],
		["bottom", (rect.y + rect.height - y) / rect.height],
	];

	const [side, distance] = distances.reduce((a, b) => (b[1] < a[1] ? b : a));

	return distance < edge ? side : "center";
}

export function insertIndex(tabs: { left: number; right: number }[], x: number, rtl = false) {
	let index = 0;

	for (const tab of tabs) {
		const middle = (tab.left + tab.right) / 2;

		if (rtl ? x < middle : x > middle) {
			index++;
		}
	}

	return index;
}

export function sideRect(rect: Rect, side: Side | "center", share = 0.5): Rect {
	switch (side) {
		case "left":
			return {
				...rect,
				width: rect.width * share,
			};
		case "right":
			return {
				...rect,
				x: rect.x + rect.width * (1 - share),
				width: rect.width * share,
			};
		case "top":
			return {
				...rect,
				height: rect.height * share,
			};
		case "bottom":
			return {
				...rect,
				y: rect.y + rect.height * (1 - share),
				height: rect.height * share,
			};
		default:
			return rect;
	}
}

export function contains(rect: Rect, x: number, y: number) {
	return x >= rect.x && x <= rect.x + rect.width && y >= rect.y && y <= rect.y + rect.height;
}

export function edgeAt(rect: Rect, x: number, y: number, reach: number): Side | null {
	if (!contains(rect, x, y)) {
		return null;
	}

	const distances: [Side, number][] = [
		["left", x - rect.x],
		["right", rect.x + rect.width - x],
		["top", y - rect.y],
		["bottom", rect.y + rect.height - y],
	];

	const [side, distance] = distances.reduce((a, b) => (b[1] < a[1] ? b : a));

	return distance <= reach ? side : null;
}

// Sizes, snap points and threshold are all percentages.
export function snapLayout(
	previous: number[],
	next: number[],
	snaps: number[][],
	threshold: number,
): number[] {
	if (next.length < 2 || snaps.every((points) => points.length === 0)) {
		return next;
	}

	function edges(sizes: number[]) {
		let sum = 0;

		return sizes.slice(0, -1).map((size) => (sum += size));
	}

	const before = edges(previous);
	const after = edges(next);

	let changed = false;

	for (let k = 0; k < after.length; k++) {
		if (
			Math.abs(after[k] - (before[k] ?? after[k])) < 1e-6 &&
			previous.length === next.length
		) {
			continue;
		}

		const start = k === 0 ? 0 : after[k - 1];
		const end = k + 1 < after.length ? after[k + 1] : 100;

		let best: number | null = null;

		for (const point of snaps[k] ?? []) {
			const at = start + point;

			if (
				Math.abs(at - after[k]) <= threshold &&
				(best === null || Math.abs(at - after[k]) < Math.abs(best - after[k]))
			) {
				best = at;
			}
		}

		for (const point of snaps[k + 1] ?? []) {
			const at = end - point;

			if (
				Math.abs(at - after[k]) <= threshold &&
				(best === null || Math.abs(at - after[k]) < Math.abs(best - after[k]))
			) {
				best = at;
			}
		}

		if (best !== null && best > start && best < end && Math.abs(best - after[k]) > 1e-6) {
			after[k] = best;
			changed = true;
		}
	}

	if (!changed) {
		return next;
	}

	return next.map((_, i) => (i < after.length ? after[i] : 100) - (i === 0 ? 0 : after[i - 1]));
}

export function clampRect(rect: Rect, bounds: Rect, visible = 48): Rect {
	const width = Math.min(rect.width, bounds.width);
	const height = Math.min(rect.height, bounds.height);

	return {
		width,
		height,
		x: Math.min(
			Math.max(rect.x, bounds.x - width + visible),
			bounds.x + bounds.width - visible,
		),
		y: Math.min(Math.max(rect.y, bounds.y), bounds.y + bounds.height - visible),
	};
}
