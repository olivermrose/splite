import { getClientScale } from "../dom";

interface Origin {
	scaleX: number;
	scaleY: number;
	x: number;
	y: number;
}

interface ClientPoint {
	clientX: number;
	clientY: number;
}

const origins = new WeakMap<HTMLElement, Origin>();

/**
 * Moves a drag preview to a point; measures its untranslated origin once per
 * element, so a transformed ancestor doesn't break it.
 */
export function positionPreview(element: HTMLElement | null, point: ClientPoint) {
	if (!element) return;

	let origin = origins.get(element);

	if (!origin) {
		// The preview's own offsets (e.g. translate: -50% -100%) are excluded
		// from the origin so they're preserved
		const { margin, translate } = element.style;

		element.style.margin = "0";
		element.style.transform = "none";
		element.style.translate = "none";

		const rect = element.getBoundingClientRect();

		origin = {
			scaleX: getClientScale(element, "horizontal"),
			scaleY: getClientScale(element, "vertical"),
			x: rect.left,
			y: rect.top,
		};

		origins.set(element, origin);

		element.style.margin = margin;
		element.style.translate = translate;
	}

	const x = (point.clientX - origin.x) / origin.scaleX;
	const y = (point.clientY - origin.y) / origin.scaleY;

	element.style.transform = `translate(${x}px, ${y}px)`;
}
