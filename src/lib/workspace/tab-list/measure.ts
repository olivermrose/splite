import { getClientScale, isHTMLElement, ownElements } from "../dom";

// Screen positions aren't rounded, so tabs within a pixel of the edge count as fully visible
const TOLERANCE = 1;

/**
 * Ids of tabs entirely out of view, and of tabs at least partly out of view
 * (including the hidden ones), in display order.
 */
export interface TabListOverflowState {
	hidden: string[];
	hiddenOrClipped: string[];
}

/**
 * A child at one end of a list's content, and its screen position there.
 */
interface ContentEdge {
	element: HTMLElement;
	position: number;
}

interface TabListScrollport {
	end: number;
	scale: number;
	start: number;
}

/**
 * Which of a tab list's tabs are outside its scrollport; lists equal to
 * `prev`'s are reused, so they can be compared by reference.
 */
export function measureTabListOverflow(
	element: HTMLElement,
	prev?: TabListOverflowState,
): TabListOverflowState {
	const isVertical = element.dataset.orientation === "vertical";

	if (element.getClientRects().length === 0) {
		return reuse({ hidden: [], hiddenOrClipped: [] }, prev);
	}

	const scrollport = getTabListScrollport(element);

	const hidden: string[] = [];
	const hiddenOrClipped: string[] = [];

	for (const tab of ownElements(element, "[data-tab][data-tab-id]", "[data-tab-list]")) {
		if (tab.getClientRects().length === 0) {
			continue;
		}

		const tabId = tab.dataset.tabId!;

		if (!scrollport) {
			hidden.push(tabId);
			hiddenOrClipped.push(tabId);
			continue;
		}

		const tabRect = tab.getBoundingClientRect();
		const [start, end] = isVertical
			? [tabRect.top, tabRect.bottom]
			: [tabRect.left, tabRect.right];

		if (end <= scrollport.start + TOLERANCE || start >= scrollport.end - TOLERANCE) {
			hidden.push(tabId);
			hiddenOrClipped.push(tabId);
		} else if (start < scrollport.start - TOLERANCE || end > scrollport.end + TOLERANCE) {
			hiddenOrClipped.push(tabId);
		}
	}

	return reuse({ hidden, hiddenOrClipped }, prev);
}

function reuse(
	next: TabListOverflowState,
	prev: TabListOverflowState | undefined,
): TabListOverflowState {
	return {
		hidden: prev && isSameIds(prev.hidden, next.hidden) ? prev.hidden : next.hidden,
		hiddenOrClipped:
			prev && isSameIds(prev.hiddenOrClipped, next.hiddenOrClipped)
				? prev.hiddenOrClipped
				: next.hiddenOrClipped,
	};
}

function isSameIds(a: string[], b: string[]): boolean {
	return a.length === b.length && a.every((id, index) => id === b[index]);
}

/**
 * Space (in layout pixels, along the list) the tabs don't use; negative once
 * they overflow. Once the list can't shrink further, the header's own overflow
 * (from children on the list's line) is subtracted too.
 */
export function measureTabListFreeSpace(element: HTMLElement): number {
	const isVertical = element.dataset.orientation === "vertical";
	const header = element.parentElement;

	// A 0px-wide list can't be measured for scale, so use the header when there is one
	const scale = getClientScale(
		header && isHTMLElement(header) ? header : element,
		isVertical ? "vertical" : "horizontal",
	);

	const tabs = Array.from(element.children).filter(
		(child): child is HTMLElement => isHTMLElement(child) && child.offsetParent !== null,
	);
	const list = measureContent(element, tabs, isVertical, scale);

	let headerOverflow = 0;

	if (header) {
		const listRect = element.getBoundingClientRect();
		const [lineStart, lineEnd] = isVertical
			? [listRect.left, listRect.right]
			: [listRect.top, listRect.bottom];

		const children = getLayoutChildren(header).filter((child) => {
			if (child === element) {
				return true;
			}

			const rect = child.getBoundingClientRect();
			const [start, end] = isVertical ? [rect.left, rect.right] : [rect.top, rect.bottom];

			return lineEnd > lineStart
				? start < lineEnd && end > lineStart
				: start <= lineStart && end >= lineStart;
		});

		headerOverflow = Math.max(0, -measureContent(header, children, isVertical, scale));
	}

	return Math.round(list - headerOverflow);
}

function measureContent(
	element: Element,
	children: HTMLElement[],
	isVertical: boolean,
	scale: number,
): number {
	function getStyle(target: Element) {
		return target.ownerDocument.defaultView?.getComputedStyle(target);
	}

	function read(target: CSSStyleDeclaration | undefined, property: string) {
		return parseFloat(target?.getPropertyValue(property) ?? "") || 0;
	}

	const [startSide, endSide] = isVertical ? ["top", "bottom"] : ["left", "right"];
	const style = getStyle(element);
	const rect = element.getBoundingClientRect();

	const size =
		(isVertical ? rect.height : rect.width) / scale -
		read(style, `border-${startSide}-width`) -
		read(style, `border-${endSide}-width`) -
		read(style, `padding-${startSide}`) -
		read(style, `padding-${endSide}`);

	let start: ContentEdge | undefined;
	let end: ContentEdge | undefined;

	for (const child of children) {
		const childRect = child.getBoundingClientRect();
		const childStart = isVertical ? childRect.top : childRect.left;
		const childEnd = isVertical ? childRect.bottom : childRect.right;

		if (!start || childStart < start.position) {
			start = { element: child, position: childStart };
		}

		if (!end || childEnd > end.position) {
			end = { element: child, position: childEnd };
		}
	}

	if (!start || !end) return size;

	const margins =
		read(getStyle(start.element), `margin-${startSide}`) +
		read(getStyle(end.element), `margin-${endSide}`);

	return size - margins - (end.position - start.position) / scale;
}

/**
 * Scrolls only the tab list, the least it can, to show the whole tab (or its
 * start, if it's longer than the list). Scrolls by a measured distance, so RTL
 * lists work.
 */
export function scrollTabIntoView(list: HTMLElement, tab: HTMLElement) {
	const isVertical = list.dataset.orientation === "vertical";

	const scrollport = getTabListScrollport(list);
	if (!scrollport) return;

	const tabRect = tab.getBoundingClientRect();
	const [start, end] = isVertical ? [tabRect.top, tabRect.bottom] : [tabRect.left, tabRect.right];

	let delta = 0;

	if (start < scrollport.start) {
		delta = start - scrollport.start;
	} else if (end > scrollport.end) {
		delta = Math.min(end - scrollport.end, start - scrollport.start);
	}

	if (Math.abs(delta) < 1) return;

	list.scrollBy(
		isVertical ? { top: delta / scrollport.scale } : { left: delta / scrollport.scale },
	);
}

/**
 * A tab list's scrollport along the list (inside its border), in screen pixels,
 * plus the screen-to-layout scale; `undefined` if it has no size.
 */
function getTabListScrollport(list: HTMLElement): TabListScrollport | undefined {
	const isVertical = list.dataset.orientation === "vertical";

	const layoutSize = isVertical ? list.offsetHeight : list.offsetWidth;
	if (layoutSize === 0) {
		return undefined;
	}

	const rect = list.getBoundingClientRect();
	const scale = getClientScale(list, isVertical ? "vertical" : "horizontal");

	const style = list.ownerDocument.defaultView?.getComputedStyle(list);

	function read(property: string) {
		return (parseFloat(style?.getPropertyValue(property) ?? "") || 0) * scale;
	}

	const [startSide, endSide] = isVertical ? ["top", "bottom"] : ["left", "right"];

	return {
		end: (isVertical ? rect.bottom : rect.right) - read(`border-${endSide}-width`),
		scale,
		start: (isVertical ? rect.top : rect.left) + read(`border-${startSide}-width`),
	};
}

/**
 * An element's children as its layout sees them: `display: contents` children
 * are replaced by theirs, and out-of-flow children are skipped.
 */
function getLayoutChildren(element: Element): HTMLElement[] {
	const children: HTMLElement[] = [];

	for (const child of element.children) {
		if (!isHTMLElement(child)) {
			continue;
		}

		const style = child.ownerDocument.defaultView?.getComputedStyle(child);

		if (style?.display === "contents") {
			children.push(...getLayoutChildren(child));
		} else if (
			child.offsetParent !== null &&
			style?.position !== "absolute" &&
			style?.position !== "fixed"
		) {
			children.push(child);
		}
	}

	return children;
}
