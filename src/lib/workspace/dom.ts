import type { Orientation } from "./model/index";

/**
 * Ratio of an element's size on screen to its layout size
 * (`offsetWidth`/`offsetHeight`); not 1 under CSS `zoom` or a scale transform.
 */
export function getClientScale(element: HTMLElement, orientation: Orientation) {
	const layoutSize = orientation === "horizontal" ? element.offsetWidth : element.offsetHeight;
	if (layoutSize === 0) {
		return 1;
	}

	const rect = element.getBoundingClientRect();
	const clientSize = orientation === "horizontal" ? rect.width : rect.height;
	if (clientSize <= 0) {
		return 1;
	}

	// Layout sizes are rounded to integers, so sub-pixel differences are rounding, not scaling.
	if (Math.abs(clientSize - layoutSize) < 1) {
		return 1;
	}

	return clientSize / layoutSize;
}

/**
 * Reads the element's computed direction, since only part of a page may be
 * right to left.
 */
export function isRightToLeft(element: Element | null | undefined) {
	return element?.ownerDocument.defaultView?.getComputedStyle(element).direction === "rtl";
}

/**
 * Checks the node type rather than `instanceof`, which fails for elements from
 * a popout window.
 */
export function isHTMLElement(value: unknown): value is HTMLElement {
	return (
		value !== null &&
		typeof value === "object" &&
		"nodeType" in value &&
		value.nodeType === Node.ELEMENT_NODE
	);
}

/**
 * The elements in `container` matching `selector` that belong to it rather than
 * to a nested one like it: their closest `owner` is `container` itself.
 * Workspaces and tabsets can be nested inside tabs.
 */
export function ownElements(container: Element, selector: string, owner: string): HTMLElement[] {
	return [...container.querySelectorAll<HTMLElement>(selector)].filter(
		(element) => element.closest(owner) === container,
	);
}

const CONTROLS = [
	"a[href]",
	"button",
	"input",
	"select",
	"textarea",
	'[contenteditable]:not([contenteditable="false"])',
	"[tabindex]",
	"[role=button]",
	"[role=checkbox]",
	"[role=combobox]",
	"[role=listbox]",
	"[role=radio]",
	"[role=searchbox]",
	"[role=slider]",
	"[role=spinbutton]",
	"[role=switch]",
	"[role=textbox]",
	"[data-tab-ignore]",
].join(", ");

/**
 * Whether a press on `target` landed on a control inside `element`, like a
 * tab's close button, rather than on `element` itself.
 */
export function isControlWithin(element: Element, target: EventTarget | null): boolean {
	if (!isHTMLElement(target) || !element.contains(target)) {
		return false;
	}

	for (
		let node: HTMLElement | null = target;
		node && node !== element;
		node = node.parentElement
	) {
		if (node.matches(CONTROLS)) {
			return true;
		}
		if (node.localName === "label" && (node as HTMLLabelElement).control) {
			return true;
		}
	}

	return false;
}

/**
 * The closest ancestor matching `selector` that belongs to this workspace,
 * skipping those of workspaces nested in tabs.
 */
export function ownerOf(
	element: Element,
	selector: string,
	rootElement: HTMLElement,
): HTMLElement | undefined {
	for (
		let match = element.closest<HTMLElement>(selector);
		match;
		match = match.parentElement?.closest<HTMLElement>(selector) ?? null
	) {
		if (match.closest("[data-workspace]") === rootElement) {
			return match;
		}
	}

	return undefined;
}
