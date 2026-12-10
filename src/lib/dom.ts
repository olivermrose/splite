import type { Rect } from "./model/index.js";

export const MAIN = "main";

export function clientOrigin(view: Window) {
	const border = Math.max(0, (view.outerWidth - view.innerWidth) / 2);
	return {
		x: view.screenX + border,
		y: view.screenY + Math.max(0, view.outerHeight - view.innerHeight - border),
	};
}

export function relativeRect(rect: Rect, to: Element): Rect {
	const box = to.getBoundingClientRect();
	return { x: rect.x - box.left, y: rect.y - box.top, width: rect.width, height: rect.height };
}

export function domRect(el: Element): Rect {
	const box = el.getBoundingClientRect();
	return { x: box.left, y: box.top, width: box.width, height: box.height };
}

export function isEditable(target: EventTarget | null) {
	// oxlint-disable-next-line typescript/no-unsafe-type-assertion -- `?.` covers non-elements
	const el = target as HTMLElement | null;

	return Boolean(
		el?.closest?.("input, textarea, select, [contenteditable]:not([contenteditable='false'])"),
	);
}

export function isInside(w: Window, px: number, py: number) {
	return px >= 0 && py >= 0 && px <= w.innerWidth && py <= w.innerHeight;
}
