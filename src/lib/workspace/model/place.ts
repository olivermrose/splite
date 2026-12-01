import { warnOnce } from "../dev";
import { copyNode, createTabset, detach, edit, expand, removeTab, withoutRect } from "./draft";
import { normalize } from "./normalize";
import { selectTab } from "./operations";
import { isLeading, isMergeTarget, orientationOf, type TabsetDropTarget } from "./sides";
import { hasPercentageSizes, isCollapsedTabset, parseSize, scaleSizes } from "./sizes";
import {
	createId,
	findParent,
	findTab,
	findTabset,
	findTabsetContainingTab,
	getAllTabsets,
	isAtWorkspaceEdge,
	isFloatingTabset,
} from "./tree";
import type {
	DragSource,
	Side,
	SplitNode,
	TabDropTarget,
	TabNode,
	TabsetNode,
	WorkspaceDropEdge,
	WorkspaceModel,
	WorkspaceNode,
} from "./types";

export interface AddTabOptions {
	/**
	 * Where in the tabset to put it; the end by default.
	 */
	index?: number | undefined;

	/**
	 * Whether to select it; `true` by default.
	 */
	select?: boolean | undefined;

	/**
	 * The size of a new tabset made by `target`, like `30` or `"240px"`.
	 */
	size?: number | string | undefined;

	/**
	 * Which tabset to add it to: in a workspace, the active one by default, and
	 * otherwise the first one.
	 */
	tabsetId?: string | undefined;

	/**
	 * Where to put it instead: a tabset's index, a side of a tabset, or an edge
	 * of the workspace.
	 */
	target?: TabDropTarget | undefined;
}

/**
 * Adds a tab to a tabset, or in a new tabset at a `target` (which takes
 * precedence over `tabsetId` and `index`). An existing tab id selects that tab
 * instead, without changing its data. `size` sizes a new tabset within its
 * split.
 */
export function addTab<T, S>(
	model: WorkspaceModel<T, S>,
	tab: TabNode<T>,
	{ index, select = true, size, tabsetId, target }: AddTabOptions = {},
): WorkspaceModel<T, S> {
	if (findTab(model, tab.id)) {
		return selectTab(model, tab.id);
	}

	return edit(model, (draft) => {
		if (target !== undefined) {
			const destination = "edge" in target ? undefined : findTabset(draft, target.tabsetId);
			const resolved = destination
				? onFloating(draft, destination, target as TabsetDropTarget)
				: target;

			if ("edge" in resolved || (destination && !isMergeTarget(resolved))) {
				const inserted = createTabset<T, S>([{ ...tab }]);
				const placed = place(draft, inserted, resolved);
				return (
					placed && resizeInserted(normalize(placed), inserted.id, size, destination?.id)
				);
			}

			if (destination && "index" in resolved) {
				index = resolved.index;
			}

			tabsetId = resolved.tabsetId;
		}

		let tabset = findTabset(draft, tabsetId);
		if (!tabset) {
			if (tabsetId !== undefined) {
				warnOnce(
					`Tabset "${tabsetId}" not found in workspace model; adding tab to the first tabset instead`,
				);
			}

			tabset = getAllTabsets(draft.root)[0];
		}

		const position = index === undefined ? tabset.tabs.length : clampIndex(index, tabset);
		tabset.tabs.splice(position, 0, { ...tab });

		if (select || tabset.selectedId === undefined) {
			tabset.selectedId = tab.id;
		}
	});
}

/**
 * Inserts a tab dropped in from another workspace; a missing destination is a
 * no-op.
 */
export function insertTab<T, S>(
	model: WorkspaceModel<T, S>,
	tab: TabNode<T>,
	target: TabDropTarget,
): WorkspaceModel<T, S> {
	return edit(model, (draft) => place(draft, createTabset([{ ...tab }]), target));
}

/**
 * A tabset from another workspace, which may be floating there.
 */
interface DroppedTabset<T, S> extends TabsetNode<T, S> {
	x?: number;
}

/**
 * Inserts a tabset dropped in from another workspace, without its size or rect;
 * a missing destination is a no-op.
 */
export function insertTabset<T, S>(
	model: WorkspaceModel<T, S>,
	tabset: TabsetNode<T, S>,
	target: TabDropTarget,
): WorkspaceModel<T, S> {
	return edit(model, (draft) => {
		const inserted = withoutRect(copyNode(tabset) as DroppedTabset<T, S>);
		delete inserted.size;

		return place(draft, inserted, target);
	});
}

/**
 * Moves a tab to a target; a drop into another tabset selects it, and
 * reordering within a collapsed tabset leaves it collapsed.
 */
export function moveTab<T, S>(
	model: WorkspaceModel<T, S>,
	tabId: string,
	target: TabDropTarget,
): WorkspaceModel<T, S> {
	return edit(model, (draft) => {
		const source = findTabsetContainingTab(draft, tabId);
		if (!source) {
			return false;
		}

		const from = source.tabs.findIndex(({ id }) => id === tabId);
		const tab = source.tabs[from];
		const isOnlyTab = source.tabs.length === 1 && !source.keepWhenEmpty;

		if ("edge" in target) {
			if (isOnlyTab && isAtWorkspaceEdge(draft.root, source, target.edge)) {
				return false;
			}
			removeTab(source, tabId);

			return place(draft, createTabset([tab]), target);
		}

		const destination = findTabset(draft, target.tabsetId);
		if (!destination) {
			return false;
		}

		const resolved = onFloating(draft, destination, target);
		if (source === destination) {
			if (!isMergeTarget(resolved)) {
				if (isOnlyTab) {
					return false;
				}
			} else {
				// The target index counts positions before the tab is taken out.
				const end =
					"index" in resolved ? clampIndex(resolved.index, source) : source.tabs.length;
				const to = end > from ? end - 1 : end;
				if (to === from && source.selectedId === tabId) {
					return false;
				}

				source.tabs.splice(from, 1);
				source.tabs.splice(to, 0, tab);
				source.selectedId = tabId;

				return;
			}
		}

		removeTab(source, tabId);

		return place(draft, createTabset([tab]), resolved);
	});
}

/**
 * Edges and edge regions move the tabset beside the target (docking a floating
 * one); other targets merge its tabs into the target, and the emptied source is
 * removed unless it's kept when empty.
 */
export function moveTabset<T, S>(
	model: WorkspaceModel<T, S>,
	tabsetId: string,
	target: TabDropTarget,
): WorkspaceModel<T, S> {
	return edit(model, (draft) => {
		const source = findTabset(draft, tabsetId);
		if (!source) {
			return false;
		}

		if ("edge" in target) {
			if (isAtWorkspaceEdge(draft.root, source, target.edge)) {
				return false;
			}

			const detached = detach(draft, source);
			return detached ? place(draft, detached, target) : false;
		}

		const destination = findTabset(draft, target.tabsetId);
		if (!destination || source === destination) {
			return false;
		}

		const resolved = onFloating(draft, destination, target);
		if (isMergeTarget(resolved)) {
			if (source.tabs.length === 0) {
				return false;
			}

			const inserted = { ...source };
			source.tabs = [];
			source.selectedId = undefined;

			return place(draft, inserted, resolved);
		}

		const detached = detach(draft, source);
		return detached ? place(draft, detached, resolved) : false;
	});
}

/**
 * Moves what a drag source names to a target, in model order.
 */
export function moveSource<T, S>(
	model: WorkspaceModel<T, S>,
	source: DragSource,
	target: TabDropTarget,
): WorkspaceModel<T, S> {
	return source.type === "tab"
		? moveTab(model, source.tabId, target)
		: moveTabset(model, source.tabsetId, target);
}

/**
 * Puts a tabset that isn't in the draft at a target, in model order: at a
 * workspace edge, beside a tabset (splitting it), or into a tabset's tabs,
 * which selects the inserted tabset's selected tab and expands a collapsed
 * destination. Returns the draft to carry on from, or `false` if there's
 * nowhere to put it.
 */
function place<T, S>(
	draft: WorkspaceModel<T, S>,
	inserted: TabsetNode<T, S>,
	target: TabDropTarget,
): WorkspaceModel<T, S> | false {
	if ("edge" in target) {
		return placeAtEdge(draft, inserted, target.edge);
	}

	const destination = findTabset(draft, target.tabsetId);
	if (!destination) {
		return false;
	}
	const resolved = onFloating(draft, destination, target);

	if (!isMergeTarget(resolved)) {
		delete inserted.collapsed;
		draft.root = splitTabset(draft.root, destination, inserted, resolved.region as Side);
		if (draft.maximizedTabsetId === destination.id) {
			draft.maximizedTabsetId = undefined;
		}

		return draft;
	}

	if (inserted.tabs.length === 0) {
		return false;
	}

	const index =
		"index" in resolved ? clampIndex(resolved.index, destination) : destination.tabs.length;
	destination.tabs.splice(index, 0, ...inserted.tabs);
	destination.selectedId = inserted.selectedId ?? inserted.tabs[0].id;
	if (inserted.recentTabIds) {
		destination.recentTabIds = [...(destination.recentTabIds ?? []), ...inserted.recentTabIds];
	}

	if (!destination.collapsed) {
		return draft;
	}

	const normalized = normalize(draft);
	const collapsed = findTabset(normalized, destination.id);
	if (collapsed?.collapsed) {
		expand(normalized, collapsed);
	}

	return normalized;
}

/**
 * Floating tabsets can't be split, so an edge region on one becomes its center.
 */
function onFloating<T, S>(
	draft: WorkspaceModel<T, S>,
	destination: TabsetNode<T, S>,
	target: TabsetDropTarget,
): TabsetDropTarget {
	return !isMergeTarget(target) && isFloatingTabset(draft, destination)
		? { region: "center", tabsetId: target.tabsetId }
		: target;
}

/**
 * It takes an equal share of a root split in the same direction (the others
 * give up space in proportion), or else wraps the root in a new split, half and
 * half.
 */
function placeAtEdge<T, S>(
	draft: WorkspaceModel<T, S>,
	inserted: TabsetNode<T, S>,
	edge: WorkspaceDropEdge,
): WorkspaceModel<T, S> {
	const orientation = orientationOf(edge);
	delete inserted.collapsed;

	const normalized = normalize(draft);
	const { root } = normalized;
	if (root.type === "split" && root.orientation === orientation) {
		const open = root.children.filter((child) => !isCollapsedTabset(child));
		inserted.size = hasPercentageSizes(open) ? 100 / open.length : undefined;
		if (isLeading(edge)) {
			root.children.unshift(inserted);
		} else {
			root.children.push(inserted);
		}

		return normalized;
	}

	root.size = 50;
	inserted.size = 50;
	normalized.root = {
		children: isLeading(edge) ? [inserted, root] : [root, inserted],
		id: createId(),
		orientation,
		type: "split",
	};

	return normalized;
}

/**
 * Puts a tabset beside the target, sharing its space; returns the root, which
 * changes when the root tabset is split.
 */
function splitTabset<Node extends WorkspaceNode>(
	root: Node,
	target: TabsetNode,
	inserted: TabsetNode,
	side: Side,
): Node {
	const orientation = orientationOf(side);
	const parent = findParent(root, target.id);
	if (parent && parent.orientation === orientation) {
		const index = parent.children.indexOf(target);
		if (typeof target.size === "number") {
			target.size /= 2;
			inserted.size = target.size;
		} else {
			inserted.size = undefined;
		}

		parent.children.splice(isLeading(side) ? index : index + 1, 0, inserted);

		return root;
	}

	const split: SplitNode = {
		children: isLeading(side) ? [inserted, target] : [target, inserted],
		id: createId(),
		orientation,
		size: target.size,
		type: "split",
	};

	target.size = 50;
	inserted.size = 50;
	if (!parent) {
		return split as Node;
	}

	parent.children[parent.children.indexOf(target)] = split;

	return root;
}

/**
 * Gives a new tabset (in a normalized draft) its requested share of its split.
 * A tabset it split from gives up the space if it has enough, otherwise the
 * open siblings shrink in proportion. Sizes with units are stored as they are.
 */
function resizeInserted<T, S>(
	draft: WorkspaceModel<T, S>,
	tabsetId: string,
	size: number | string | undefined,
	splitFromId: string | undefined,
): WorkspaceModel<T, S> {
	if (size === undefined) {
		return draft;
	}

	const parent = findParent(draft.root, tabsetId);
	const inserted = parent?.children.find(({ id }) => id === tabsetId);
	if (!parent || !inserted) {
		return draft;
	}

	const parsed = parseSize(size);
	if (typeof parsed !== "number") {
		if (parsed !== undefined) {
			inserted.size = parsed;
		}

		return draft;
	}
	const percentage = parsed;

	const siblings = parent.children.filter(
		(child) => child !== inserted && !isCollapsedTabset(child),
	);

	if (typeof inserted.size === "number" && hasPercentageSizes(siblings)) {
		const splitFrom = siblings.find(({ id }) => id === splitFromId);
		const shared = splitFrom ? splitFrom.size + inserted.size : 0;
		if (splitFrom && shared >= percentage) {
			splitFrom.size = shared - percentage;
		} else {
			scaleSizes(siblings, 100 - percentage);
		}
	}

	inserted.size = percentage;

	return draft;
}

function clampIndex(index: number, tabset: TabsetNode) {
	return Math.max(0, Math.min(index, tabset.tabs.length));
}
