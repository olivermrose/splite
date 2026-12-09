import { commands } from "vite-plus/test/browser";

function center(el: Element) {
	const r = el.getBoundingClientRect();
	return { x: r.left + r.width / 2, y: r.top + r.height / 2 };
}

export async function press(el: Element, at = center(el)) {
	await commands.mouseMove(at.x, at.y, 1);
	await commands.mouseDown();
}

export async function moveTo(x: number, y: number, steps = 8) {
	await commands.mouseMove(x, y, steps);
	await frame();
}

export async function release() {
	await commands.mouseUp();
	await frame();
}

export async function drag(el: Element, to: { x: number; y: number }, from = center(el)) {
	await press(el, from);
	await moveTo(from.x + Math.sign(to.x - from.x) * 6, from.y + Math.sign(to.y - from.y) * 6, 2);
	await moveTo(to.x, to.y);
	await release();
}

export function frame() {
	return new Promise<void>((resolve) =>
		requestAnimationFrame(() => requestAnimationFrame(() => resolve())),
	);
}

export { center };
