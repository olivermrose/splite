import { getClientScale } from "../dom";
import { DEFAULT_FLOATING_SIZE, type FloatingTabsetRect } from "../model/index";

interface FloatingHeaderBox {
	height: number;
	// Relative to the floating tabset
	left: number;
	top: number;
	width: number;
}

interface FloatingPosition {
	x: number;
	y: number;
}

interface LayoutSize {
	height: number;
	width: number;
}

/**
 * Where a floating tabset is shown so its header stays within the layout (the
 * rest may hang outside). Positions are unchanged while the layout has no size;
 * a header larger than the layout keeps its start inside.
 */
export function clampFloatingPosition(
	position: FloatingPosition,
	header: FloatingHeaderBox,
	layout: LayoutSize,
): FloatingPosition {
	if (layout.width <= 0 || layout.height <= 0) {
		return position;
	}

	return {
		x: clampAxis(position.x, header.left, header.width, layout.width),
		y: clampAxis(position.y, header.top, header.height, layout.height),
	};
}

function clampAxis(start: number, offset: number, length: number, size: number) {
	return Math.max(0 - offset, Math.min(start, size - length - offset));
}

/**
 * Where a floating tabset's header is within it, for keeping the header inside
 * the layout.
 */
export function measureHeaderBox(
	frame: HTMLElement,
	header: HTMLElement | undefined,
): FloatingHeaderBox {
	const frameRect = frame.getBoundingClientRect();
	const headerRect = header?.getBoundingClientRect() ?? frameRect;

	return {
		left: headerRect.left - frameRect.left,
		top: headerRect.top - frameRect.top,
		width: headerRect.width,
		height: headerRect.height,
	};
}

/**
 * How far a floated tabset is put from where it was.
 */
const FLOATING_TABSET_OFFSET = 24;

/**
 * The rect for floating a tab or tabset when it isn't given: its tabset's rect
 * offset down and right, fit within the layout (a collapsed tabset gives only
 * its position). Given fields win. Without elements, a default size at the
 * layout's top left is used.
 */
export function getDefaultFloatingRect(
	layoutElement: HTMLElement | null,
	tabsetElement: HTMLElement | null | undefined,
	rect: Partial<FloatingTabsetRect> = {},
): FloatingTabsetRect {
	let defaults: FloatingTabsetRect = {
		...DEFAULT_FLOATING_SIZE,
		x: FLOATING_TABSET_OFFSET,
		y: FLOATING_TABSET_OFFSET,
	};

	if (layoutElement) {
		const layoutWidth = layoutElement.offsetWidth;
		const layoutHeight = layoutElement.offsetHeight;

		if (tabsetElement) {
			const scaleX = getClientScale(layoutElement, "horizontal");
			const scaleY = getClientScale(layoutElement, "vertical");

			const layoutRect = layoutElement.getBoundingClientRect();
			const tabsetRect = tabsetElement.getBoundingClientRect();

			if (tabsetRect.width > 0 && tabsetRect.height > 0) {
				const isCollapsed = tabsetElement.hasAttribute("data-tabset-collapsed");

				defaults = {
					height: isCollapsed ? defaults.height : tabsetRect.height / scaleY,
					width: isCollapsed ? defaults.width : tabsetRect.width / scaleX,
					x: (tabsetRect.left - layoutRect.left) / scaleX + FLOATING_TABSET_OFFSET,
					y: (tabsetRect.top - layoutRect.top) / scaleY + FLOATING_TABSET_OFFSET,
				};
			}
		}

		const width = rect.width ?? Math.min(defaults.width, layoutWidth || defaults.width);
		const height = rect.height ?? Math.min(defaults.height, layoutHeight || defaults.height);

		if (layoutWidth > 0 && layoutHeight > 0) {
			defaults = {
				height,
				width,
				x: Math.max(0, Math.min(defaults.x, layoutWidth - width)),
				y: Math.max(0, Math.min(defaults.y, layoutHeight - height)),
			};
		}
	}

	return { ...defaults, ...definedFields(rect) };
}

function definedFields(rect: Partial<FloatingTabsetRect>) {
	const fields: Partial<FloatingTabsetRect> = {};

	for (const key of ["height", "width", "x", "y"] as const) {
		if (typeof rect[key] === "number") {
			fields[key] = rect[key];
		}
	}

	return fields;
}
