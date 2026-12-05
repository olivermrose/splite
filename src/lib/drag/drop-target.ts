import { getClientScale, isRightToLeft, ownElements, ownerOf } from "../dom";
import {
	getModelIndex,
	moveSource,
	orientationOf,
	toModelSides,
	type DragSource,
	type Side,
	type TabDropRegion,
	type TabDropTarget,
	type TabsetNode,
	type WorkspaceDropEdge,
	type WorkspaceModel,
} from "../model/index";

/**
 * How close to the layout's edge, in layout pixels, a drag drops at the
 * workspace's edge.
 */
const WORKSPACE_EDGE_THRESHOLD = 16;

/**
 * How close to a tabset's edge, as a fraction of its panels, a drag splits it.
 */
const REGION_THRESHOLD = 0.25;

/**
 * Rounding, like at fractional display scaling, can leave a tabset that lines
 * an edge a fraction of a pixel inside it.
 */
const EDGE_TOLERANCE = 1;

/**
 * Each tabset's elements, for hit testing without searching the document.
 */
export interface TabsetElements {
	tabset: HTMLElement;
	header: HTMLElement;
	tabList: HTMLElement | null;
	panels: HTMLElement;
}

/**
 * A point to find a drop target at, and what's dragged there.
 */
interface DropTargetQuery {
	clientX: number;
	clientY: number;
	isExternal?: boolean;

	/**
	 * The element the workspace's splits fill, whose edges take drops at the
	 * workspace's edges.
	 */
	layoutElement: HTMLElement | undefined;

	model: WorkspaceModel;
	rootElement: HTMLElement;
	source?: DragSource | undefined;
	tabsetElements?: ((tabsetId: string) => TabsetElements | undefined) | undefined;
}

/**
 * A point to find a workspace edge at, and the element under it.
 */
interface WorkspaceEdgeQuery {
	clientX: number;
	clientY: number;
	element: Element;
	layoutElement: HTMLElement;
	rootElement: HTMLElement;
}

/**
 * Where a drag at a point would drop in this workspace, in screen sides: a
 * workspace edge (which takes precedence over the tabsets beneath it), a tab
 * list index, or a tabset panel region. Without a `source`, the drag is a new
 * tab. `isExternal` marks a source from another workspace, whose ids don't
 * refer to this model. Targets where the drop would change nothing are left
 * out.
 */
export function getDropTarget({
	clientX,
	clientY,
	isExternal = false,
	layoutElement,
	model,
	rootElement,
	source,
	tabsetElements,
}: DropTargetQuery): TabDropTarget | undefined {
	// In a shadow root, the document only reports the shadow host, so hit test within the root itself.
	const root = rootElement.getRootNode() as Document | ShadowRoot;
	const element = (
		root.nodeType === Node.DOCUMENT_FRAGMENT_NODE ? root : rootElement.ownerDocument
	).elementFromPoint(clientX, clientY);

	if (!element || !rootElement.contains(element)) {
		return undefined;
	}

	const local = isExternal ? undefined : source;
	const modelIndex = getModelIndex(model);
	const edge =
		layoutElement &&
		getEdge(element, rootElement, layoutElement, model, local, clientX, clientY);

	if (layoutElement && edge) {
		const collapsed = getCollapsedTabsetAtEdge(
			rootElement,
			layoutElement,
			model,
			edge,
			local,
			clientX,
			clientY,
		);

		if (!collapsed) return { edge };

		return isOwnTabset(collapsed, local)
			? undefined
			: { index: collapsed.tabs.length, tabsetId: collapsed.id };
	}

	const tabsetElement = ownerOf(element, "[data-tabset-id]", rootElement);
	const tabset = tabsetElement && modelIndex.tabsetsById.get(tabsetElement.dataset.tabsetId!);

	if (!tabsetElement || !tabset) {
		return undefined;
	}

	if (
		model.maximizedTabsetId !== undefined &&
		model.maximizedTabsetId !== tabset.id &&
		!modelIndex.floatingTabsetIds.has(tabset.id)
	) {
		return undefined;
	}

	const registered = tabsetElements?.(tabset.id);
	const { tabList, panels } =
		registered?.tabset === tabsetElement
			? registered
			: {
					tabList: ownElements(tabsetElement, "[data-tab-list]", "[data-tabset-id]")[0],
					panels: ownElements(tabsetElement, "[data-tab-panels]", "[data-tabset-id]")[0],
				};

	// Splitting an empty tabset would remove it, and floating tabsets can't be
	// split, so both only take center drops.
	const isSplittable =
		(tabset.tabs.length > 0 || !!tabset.keepWhenEmpty) &&
		!modelIndex.floatingTabsetIds.has(tabset.id);

	function regionAt(canSplit: boolean): TabDropRegion {
		return canSplit
			? getDropRegion(panels!.getBoundingClientRect(), clientX, clientY)
			: "center";
	}

	if (local?.type === "tabset") {
		if (tabset.id === local.tabsetId) {
			return undefined;
		}

		// A tabset kept when empty can only move whole, so it can't merge into
		// another.
		const isMoveOnly = !!modelIndex.tabsetsById.get(local.tabsetId)?.keepWhenEmpty;

		if (tabList?.contains(element)) {
			return isMoveOnly
				? undefined
				: {
						index: getTabListIndex(tabList, clientX, clientY),
						tabsetId: tabset.id,
					};
		}

		if (!panels?.contains(element)) {
			return undefined;
		}

		const region = regionAt(isSplittable);
		return region === "center" && isMoveOnly ? undefined : { region, tabsetId: tabset.id };
	}

	if (tabList?.contains(element)) {
		return {
			index: getTabListIndex(tabList, clientX, clientY),
			tabsetId: tabset.id,
		};
	}

	if (!panels?.contains(element)) {
		return undefined;
	}

	const isOwn = isOwnTabset(tabset, local);
	const region = regionAt(
		isSplittable && (!!tabset.keepWhenEmpty || !(tabset.tabs.length === 1 && isOwn)),
	);

	return region === "center" && isOwn ? undefined : { region, tabsetId: tabset.id };
}

/**
 * Whether two targets are the same, so a drag doesn't redraw for every move
 * within one.
 */
export function isSameDropTarget(a: TabDropTarget | undefined, b: TabDropTarget | undefined) {
	if (a === undefined || b === undefined) {
		return a === b;
	}

	if ("edge" in a || "edge" in b) {
		return "edge" in a && "edge" in b && a.edge === b.edge;
	}

	if (a.tabsetId !== b.tabsetId) {
		return false;
	}

	if ("index" in a && "index" in b) {
		return a.index === b.index;
	}

	if ("region" in a && "region" in b) {
		return a.region === b.region;
	}

	return false;
}

/**
 * The workspace edge a point is at: within the root's padding, or within 16
 * layout pixels of the layout's edge. Over a tabset header, only the padding
 * counts, so drops between tabs stay precise.
 */
export function getWorkspaceDropEdge({
	clientX,
	clientY,
	element,
	layoutElement,
	rootElement,
}: WorkspaceEdgeQuery): WorkspaceDropEdge | undefined {
	const scaleX = getClientScale(rootElement, "horizontal");
	const scaleY = getClientScale(rootElement, "vertical");

	// The root's border doesn't take drops; border widths are in layout pixels.
	const rootRect = rootElement.getBoundingClientRect();
	const style = rootElement.ownerDocument.defaultView?.getComputedStyle(rootElement);

	function border(side: "Bottom" | "Left" | "Right" | "Top") {
		return parseFloat(style?.[`border${side}Width`] ?? "") || 0;
	}

	if (
		clientX < rootRect.left + border("Left") * scaleX ||
		clientX > rootRect.right - border("Right") * scaleX ||
		clientY < rootRect.top + border("Top") * scaleY ||
		clientY > rootRect.bottom - border("Bottom") * scaleY
	) {
		return undefined;
	}

	const layoutRect = layoutElement.getBoundingClientRect();
	const isOverHeader = !!ownerOf(element, "[data-tabset-header]", rootElement);

	const distances: Record<Side, number> = {
		bottom: layoutRect.bottom - clientY,
		left: clientX - layoutRect.left,
		right: layoutRect.right - clientX,
		top: clientY - layoutRect.top,
	};

	function threshold(side: Side) {
		return isOverHeader
			? 0
			: WORKSPACE_EDGE_THRESHOLD * (orientationOf(side) === "horizontal" ? scaleX : scaleY);
	}

	let closest: Side | undefined;

	for (const side of Object.keys(distances) as Side[]) {
		if (
			distances[side] < threshold(side) &&
			(closest === undefined || distances[side] < distances[closest])
		) {
			closest = side;
		}
	}

	return closest;
}

/**
 * The workspace edge a point is at, unless moving the local source there would
 * change nothing.
 */
function getEdge(
	element: Element,
	rootElement: HTMLElement,
	layoutElement: HTMLElement,
	model: WorkspaceModel,
	local: DragSource | undefined,
	clientX: number,
	clientY: number,
): WorkspaceDropEdge | undefined {
	if (model.maximizedTabsetId !== undefined || model.root.type !== "split") {
		return undefined;
	}

	if (ownerOf(element, "[data-floating-tabset]", rootElement)) {
		return undefined;
	}

	const edge = getWorkspaceDropEdge({ clientX, clientY, element, layoutElement, rootElement });
	if (!edge || !local) return edge;

	const target = toModelSides({ edge }, isRightToLeft(rootElement));
	return moveSource(model, local, target) === model ? undefined : edge;
}

/**
 * The collapsed tabset (like a sidebar strip) that lines a layout edge at a
 * point along it, which a drag at that edge adds to instead. It's found by
 * where it's shown, so it may be nested in other splits; floating and maximized
 * tabsets are rendered outside the layout element, so they're left out. So are
 * empty tabsets, and every tabset for a local tabset kept when empty.
 */
function getCollapsedTabsetAtEdge(
	rootElement: HTMLElement,
	layoutElement: HTMLElement,
	model: WorkspaceModel,
	edge: WorkspaceDropEdge,
	local: DragSource | undefined,
	clientX: number,
	clientY: number,
): TabsetNode | undefined {
	const modelIndex = getModelIndex(model);

	if (local?.type === "tabset" && modelIndex.tabsetsById.get(local.tabsetId)?.keepWhenEmpty) {
		return undefined;
	}

	const layoutRect = layoutElement.getBoundingClientRect();
	const orientation = orientationOf(edge);

	for (const element of layoutElement.querySelectorAll<HTMLElement>(
		"[data-tabset-id][data-tabset-collapsed]",
	)) {
		if (element.closest("[data-workspace]") !== rootElement) {
			continue;
		}

		const tabsetId = element.dataset.tabsetId!;
		if (modelIndex.parentsById.get(tabsetId)?.orientation !== orientation) {
			continue;
		}

		const rect = element.getBoundingClientRect();
		const isAlongEdge =
			orientation === "horizontal"
				? clientY >= rect.top && clientY < rect.bottom
				: clientX >= rect.left && clientX < rect.right;

		if (!isAlongEdge) continue;

		const distance = {
			bottom: layoutRect.bottom - rect.bottom,
			left: rect.left - layoutRect.left,
			right: layoutRect.right - rect.right,
			top: rect.top - layoutRect.top,
		}[edge];

		if (Math.abs(distance) > EDGE_TOLERANCE) {
			continue;
		}

		const tabset = modelIndex.tabsetsById.get(tabsetId);
		return tabset && tabset.tabs.length > 0 ? tabset : undefined;
	}

	return undefined;
}

/**
 * The closest edge region within a quarter of the rect's edge, or else the
 * center.
 */
function getDropRegion(rect: DOMRect, clientX: number, clientY: number): TabDropRegion {
	const x = rect.width > 0 ? (clientX - rect.left) / rect.width : 0.5;
	const y = rect.height > 0 ? (clientY - rect.top) / rect.height : 0.5;

	const distances: Record<Side, number> = {
		bottom: 1 - y,
		left: x,
		right: 1 - x,
		top: y,
	};

	const region = (Object.keys(distances) as Side[]).reduce(
		(closest, side) => (distances[side] < distances[closest] ? side : closest),
		"left",
	);

	return distances[region] < REGION_THRESHOLD ? region : "center";
}

/**
 * The index to insert a dropped tab at, from which tab midpoints the pointer is
 * past (right to left in an RTL horizontal list).
 */
function getTabListIndex(tabList: HTMLElement, clientX: number, clientY: number) {
	const isVertical = tabList.dataset.orientation === "vertical";
	const isReversed = !isVertical && isRightToLeft(tabList);

	const tabs = ownElements(tabList, "[data-tab]", "[data-tab-list]");

	const index = tabs.findIndex((tab) => {
		const rect = tab.getBoundingClientRect();

		if (isVertical) {
			return clientY < rect.top + rect.height / 2;
		}

		const midpoint = rect.left + rect.width / 2;
		return isReversed ? clientX > midpoint : clientX < midpoint;
	});

	return index === -1 ? tabs.length : index;
}

function isOwnTabset(tabset: TabsetNode, local: DragSource | undefined) {
	if (!local) return false;

	return local.type === "tabset"
		? local.tabsetId === tabset.id
		: tabset.tabs.some(({ id }) => id === local.tabId);
}
