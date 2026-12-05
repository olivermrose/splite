import { getClientScale } from "./dom";
import { warnOnce } from "./dev";
import {
	isCollapsedTabset,
	LENGTH_UNITS,
	parseLength,
	type TabsetNode,
	type WorkspaceNode,
} from "./model/index";

interface Axes<Value> {
	height: Value;
	width: Value;
}

/**
 * Pixels.
 */
export type Size = Axes<number>;

type Applies = Axes<boolean>;

type Axis = keyof Axes<unknown>;

function byAxis<Value>(along: Axis, alongValue: Value, acrossValue: Value): Axes<Value> {
	return along === "width"
		? { width: alongValue, height: acrossValue }
		: { height: alongValue, width: acrossValue };
}

interface SizeLimitSources {
	getChromeSize: (tabsetId: string) => Size | undefined;
	getCollapsedSize: (tabsetId: string) => number | undefined;
	getContentMaximumSize: (tabset: TabsetNode) => Size;
	getContentMinimumSize: (tabset: TabsetNode) => Size;
	getSeparatorsSize: (splitId: string) => number | undefined;
}

export interface SizeLimits {
	maximumSizes: Map<string, Size>;
	minimumSizes: Map<string, Size>;
}

interface NodeSizeLimits {
	max: Size;
	min: Size;
}

/**
 * The minimum and maximum pixel sizes of every node (`Infinity` for no
 * maximum). Along a split, children's limits add up (plus separators); across
 * it, the largest minimum and smallest maximum apply. Maximums are dropped
 * where nothing else could take the rest of the space.
 */
export function calculateSizeLimits(
	root: WorkspaceNode,
	{
		getChromeSize,
		getCollapsedSize,
		getContentMaximumSize,
		getContentMinimumSize,
		getSeparatorsSize,
	}: SizeLimitSources,
): SizeLimits {
	const contentMaximumSizes = new Map<string, Size>();
	const maximumSizes = new Map<string, Size>();
	const minimumSizes = new Map<string, Size>();

	function visit(node: WorkspaceNode): NodeSizeLimits {
		let max: Size;
		let min: Size;

		if (node.type === "tabset") {
			const chrome = getChromeSize(node.id) ?? { height: 0, width: 0 };
			const contentMin = getContentMinimumSize(node);
			const contentMax = getContentMaximumSize(node);
			contentMaximumSizes.set(node.id, contentMax);

			min = {
				height: contentMin.height + chrome.height,
				width: contentMin.width + chrome.width,
			};
			max = {
				height: contentMax.height + chrome.height,
				width: contentMax.width + chrome.width,
			};
		} else {
			const along = node.orientation === "horizontal" ? "width" : "height";
			const across = along === "width" ? "height" : "width";
			const separators = getSeparatorsSize(node.id) ?? 0;

			let minAlong = 0;
			let minAcross = 0;
			let maxAlong = 0;
			let maxAcross = Infinity;

			for (const child of node.children) {
				const sizes = visit(child);

				if (isCollapsedTabset(child)) {
					const collapsedSize = getCollapsedSize(child.id) ?? 0;
					minAlong += collapsedSize;
					maxAlong += collapsedSize;
					maxAcross = Math.min(maxAcross, sizes.max[across]);
				} else {
					minAlong += sizes.min[along];
					minAcross = Math.max(minAcross, sizes.min[across]);
					maxAlong += sizes.max[along];
					maxAcross = Math.min(maxAcross, sizes.max[across]);
				}
			}

			min = byAxis(along, minAlong + separators, minAcross);
			max = byAxis(along, maxAlong + separators, maxAcross);
		}

		minimumSizes.set(node.id, min);
		maximumSizes.set(node.id, max);

		return { max, min };
	}

	function apply(node: WorkspaceNode, applies: Applies) {
		const size = maximumSizes.get(node.id)!;

		if (node.type === "tabset") {
			const content = contentMaximumSizes.get(node.id)!;
			for (const key of ["height", "width"] as const) {
				if (!applies[key] && Number.isFinite(content[key])) {
					warnOnce(
						`Tabset "${node.id}" can't be limited to its ${key === "height" ? "maxHeight" : "maxWidth"}, since nothing else can take up the rest of the space (e.g. every other tabset in its split has a maximum ${key}, or it fills the workspace)`,
					);
				}
			}
		} else {
			const along = node.orientation === "horizontal" ? "width" : "height";
			const across = along === "width" ? "height" : "width";

			const unlimitedIds = node.children
				.filter(
					(child) =>
						!isCollapsedTabset(child) &&
						!Number.isFinite(maximumSizes.get(child.id)![along]),
				)
				.map(({ id }) => id);

			for (const child of node.children) {
				const hasUnlimitedSibling = unlimitedIds.some((id) => id !== child.id);

				apply(child, byAxis(along, hasUnlimitedSibling || applies[along], applies[across]));
			}
		}

		maximumSizes.set(node.id, {
			height: applies.height ? size.height : Infinity,
			width: applies.width ? size.width : Infinity,
		});
	}

	visit(root);
	apply(root, { height: false, width: false });

	return { maximumSizes, minimumSizes };
}

/**
 * Size of a tabset's chrome (everything but its panels), in layout pixels.
 */
export function measureChromeSize(tabsetElement: HTMLElement, panelsElement: HTMLElement): Size {
	const tabsetRect = tabsetElement.getBoundingClientRect();
	const panelsRect = panelsElement.getBoundingClientRect();

	// Exact sizes, rounded after scaling: a difference of rounded offset sizes can flicker by a pixel during a resize,
	// which would change the tabset's minimum size and interrupt the drag
	return {
		height: Math.max(
			0,
			Math.round(
				(tabsetRect.height - panelsRect.height) / getClientScale(tabsetElement, "vertical"),
			),
		),
		width: Math.max(
			0,
			Math.round(
				(tabsetRect.width - panelsRect.width) / getClientScale(tabsetElement, "horizontal"),
			),
		),
	};
}

/**
 * Converts a tabset's min or max width or height to pixels; `em`, `rem`, `vh`,
 * and `vw` need an element, and percentages are rejected.
 */
export function sizeToPixels(
	value: string | undefined,
	element: HTMLElement | null,
): number | undefined {
	if (value === undefined) {
		return undefined;
	}

	if (typeof value !== "string") {
		warnOnce(
			`Workspace tabset sizes (e.g. minWidth or maxWidth) must be strings with units (e.g. "200px"); received ${String(value)}`,
		);
		return undefined;
	}

	const length = parseLength(value);
	if (!length) {
		warnOnce(
			`Workspace tabset sizes (e.g. minWidth or maxWidth) must use absolute units (${LENGTH_UNITS.join(", ")}); received "${value}". Use "vw" or "vh" for sizes relative to the viewport.`,
		);
		return undefined;
	}

	if (length.unit === "px") {
		return length.value;
	}

	if (!element) {
		return undefined;
	}

	const win = element.ownerDocument.defaultView ?? window;

	switch (length.unit) {
		case "rem":
			return (
				length.value *
				parseFloat(win.getComputedStyle(element.ownerDocument.documentElement).fontSize)
			);
		case "em":
			return length.value * parseFloat(win.getComputedStyle(element).fontSize);
		case "vh":
			return (length.value / 100) * win.innerHeight;
		case "vw":
			return (length.value / 100) * win.innerWidth;
	}
}
