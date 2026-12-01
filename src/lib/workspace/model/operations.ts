import { warnOnce } from "../dev";
import { createTabset, detach, edit, expand, removeTab, toFloating, withoutRect } from "./draft";
import { isCollapsedTabset, layoutNumbersEqual, parseSize, scaleSizes, sizesEqual } from "./sizes";
import {
	canCollapseTabset,
	findParent,
	findSplit,
	findTab,
	findTabset,
	findTabsetContainingTab,
	getAllTabsets,
	isFloatingTabset,
} from "./tree";
import type {
	FloatingTabsetRect,
	Layout,
	TabChanges,
	TabRemovalSelectionBehavior,
	TabsetChanges,
	WorkspaceModel,
	WorkspaceNode,
} from "./types";

export function selectTab<T, S>(model: WorkspaceModel<T, S>, tabId: string): WorkspaceModel<T, S> {
	return edit(model, (draft) => {
		const tabset = findTabsetContainingTab(draft, tabId);

		if (!tabset || tabset.selectedId === tabId) {
			return false;
		}

		tabset.selectedId = tabId;
	});
}

export function closeTab<T, S>(model: WorkspaceModel<T, S>, tabId: string): WorkspaceModel<T, S> {
	return edit(model, (draft) => {
		const tabset = findTabsetContainingTab(draft, tabId);
		if (!tabset) return false;

		removeTab(tabset, tabId);
	});
}

/**
 * Empties the tabset so normalizing removes it; a root tabset stays, empty.
 */
export function closeTabset<T, S>(
	model: WorkspaceModel<T, S>,
	tabsetId: string,
): WorkspaceModel<T, S> {
	return edit(model, (draft) => {
		const tabset = findTabset(draft, tabsetId);
		if (!tabset) return false;

		tabset.tabs = [];
		tabset.selectedId = undefined;
		delete tabset.keepWhenEmpty;
	});
}

/**
 * The tabset keeps its size to expand to; its siblings share the rest. Floating
 * tabsets can always be collapsed.
 */
export function collapseTabset<T, S>(
	model: WorkspaceModel<T, S>,
	tabsetId: string,
): WorkspaceModel<T, S> {
	return edit(model, (draft) => {
		const tabset = findTabset(draft, tabsetId);

		if (
			!tabset ||
			tabset.collapsed ||
			!(
				isFloatingTabset(draft, tabset) ||
				canCollapseTabset(findParent(draft.root, tabsetId), tabset)
			)
		) {
			return false;
		}

		tabset.collapsed = true;
	});
}

export function expandTabset<T, S>(
	model: WorkspaceModel<T, S>,
	tabsetId: string,
): WorkspaceModel<T, S> {
	return edit(model, (draft) => {
		const tabset = findTabset(draft, tabsetId);
		if (!tabset?.collapsed) return false;

		expand(draft, tabset);
	});
}

/**
 * The root tabset and floating tabsets can't be maximized.
 */
export function maximizeTabset<T, S>(
	model: WorkspaceModel<T, S>,
	tabsetId: string,
): WorkspaceModel<T, S> {
	if (
		model.maximizedTabsetId === tabsetId ||
		model.root.id === tabsetId ||
		!getAllTabsets(model.root).some(({ id }) => id === tabsetId)
	) {
		return model;
	}

	return { ...model, maximizedTabsetId: tabsetId };
}

export function restoreTabset<T, S>(model: WorkspaceModel<T, S>): WorkspaceModel<T, S> {
	if (model.maximizedTabsetId === undefined) {
		return model;
	}

	const { maximizedTabsetId: _, ...next } = model;
	return next;
}

/**
 * Moves a tab into a new floating tabset on top of the others; the new tabset
 * doesn't inherit the old one's data or flags. The only tab of a floating
 * tabset (not kept when empty) stays put, since moving it would change nothing.
 */
export function floatTab<T, S>(
	model: WorkspaceModel<T, S>,
	tabId: string,
	rect: FloatingTabsetRect,
): WorkspaceModel<T, S> {
	return edit(model, (draft) => {
		const source = findTabsetContainingTab(draft, tabId);
		const tab = source?.tabs.find(({ id }) => id === tabId);

		if (
			!source ||
			!tab ||
			(isFloatingTabset(draft, source) && source.tabs.length === 1 && !source.keepWhenEmpty)
		) {
			return false;
		}

		removeTab(source, tabId);
		draft.floating = [...(draft.floating ?? []), toFloating(createTabset<T, S>([tab]), rect)];
	});
}

/**
 * Moves a layout tabset to float on top of the others, expanded and restored if
 * maximized; the root tabset stays put.
 */
export function floatTabset<T, S>(
	model: WorkspaceModel<T, S>,
	tabsetId: string,
	rect: FloatingTabsetRect,
): WorkspaceModel<T, S> {
	return edit(model, (draft) => {
		const tabset = findTabset(draft, tabsetId);
		const detached = tabset && !isFloatingTabset(draft, tabset) && detach(draft, tabset);
		if (!detached) return false;

		draft.floating = [...(draft.floating ?? []), toFloating(detached, rect)];

		if (draft.maximizedTabsetId === tabsetId) {
			delete draft.maximizedTabsetId;
		}
	});
}

/**
 * Moves a floating tabset to the end of `floating` (the top).
 */
export function raiseFloatingTabset<T, S>(
	model: WorkspaceModel<T, S>,
	tabsetId: string,
): WorkspaceModel<T, S> {
	const floating = model.floating;
	const index = floating?.findIndex(({ id }) => id === tabsetId) ?? -1;

	if (!floating || index < 0 || index === floating.length - 1) {
		return model;
	}

	return {
		...model,
		floating: [...floating.slice(0, index), ...floating.slice(index + 1), floating[index]],
	};
}

/**
 * Swaps a tab with its neighbour (-1 or 1), without changing the selection; a
 * no-op at either end.
 */
export function reorderTab<T, S>(
	model: WorkspaceModel<T, S>,
	tabId: string,
	offset: -1 | 1,
): WorkspaceModel<T, S> {
	return edit(model, (draft) => {
		const tabset = findTabsetContainingTab(draft, tabId);
		const index = tabset?.tabs.findIndex(({ id }) => id === tabId) ?? -1;
		const next = index + offset;

		if (!tabset || index < 0 || next < 0 || next >= tabset.tabs.length) {
			return false;
		}

		[tabset.tabs[index], tabset.tabs[next]] = [tabset.tabs[next], tabset.tabs[index]];
	});
}

/**
 * `data` is replaced, not merged.
 */
export function updateTab<T, S>(
	model: WorkspaceModel<T, S>,
	tabId: string,
	changes: TabChanges<T>,
): WorkspaceModel<T, S> {
	return edit(model, (draft) => {
		const tab = findTab(draft, tabId);
		if (!tab) return false;

		Object.assign(tab, changes);
	});
}

/**
 * Rect fields apply only to floating tabsets; turning off `keepWhenEmpty` can
 * remove an empty tabset.
 */
export function updateTabset<T, S>(
	model: WorkspaceModel<T, S>,
	tabsetId: string,
	changes: TabsetChanges<S>,
): WorkspaceModel<T, S> {
	return edit(model, (draft) => {
		const tabset = findTabset(draft, tabsetId);
		if (!tabset) return false;

		Object.assign(tabset, isFloatingTabset(draft, tabset) ? changes : withoutRect(changes));
	});
}

/**
 * Child id to size, as a percentage or a string with a length unit.
 */
interface SplitSizes {
	[childId: string]: number | string;
}

/**
 * Sets the sizes of a split's children by id; unlisted open children share the
 * rest in proportion. Returns the same model if no size changed (comparing
 * numbers to 3 decimals).
 */
export function resizeSplit<T, S>(
	model: WorkspaceModel<T, S>,
	splitId: string,
	sizes: SplitSizes,
): WorkspaceModel<T, S> {
	const target = findSplit(model.root, splitId);

	if (!target) {
		warnOnce(`Split "${splitId}" not found in workspace model`);
		return model;
	}

	for (const childId of Object.keys(sizes)) {
		if (!target.children.some((child) => child.id === childId)) {
			warnOnce(`Split "${splitId}" has no child "${childId}"`);
		}
	}

	const next = edit(model, (draft) => {
		const split = findSplit(draft.root, splitId)!;
		const shared: WorkspaceNode[] = [];

		let given = 0;

		for (const child of split.children) {
			const size = Object.hasOwn(sizes, child.id) ? sizes[child.id] : undefined;

			if (size === undefined) {
				if (!isCollapsedTabset(child) && typeof child.size === "number") {
					shared.push(child);
				}

				continue;
			}

			const parsed = parseSize(size);
			if (parsed === undefined) continue;

			child.size = parsed;

			if (typeof parsed === "number" && !isCollapsedTabset(child)) {
				given += parsed;
			}
		}

		const rest = Math.max(0, 100 - given);
		const total = shared.reduce((sum, { size }) => sum + (size as number), 0);

		if (!layoutNumbersEqual(total, rest)) {
			scaleSizes(shared, rest);
		}
	});

	const resized = findSplit(next.root, splitId);
	const unchanged =
		resized?.children.length === target.children.length &&
		resized.children.every((child, index) =>
			sizesEqual(child.size, target.children[index].size),
		);

	return unchanged ? model : next;
}

/**
 * Applies a split's layout after a person resizes it, collapsing and expanding
 * tabsets per `collapsedIds`. A layout whose keys don't match the split's
 * children is ignored.
 */
export function setSplitLayout<T, S>(
	model: WorkspaceModel<T, S>,
	splitId: string,
	layout: Layout,
	collapsedIds?: Set<string>,
): WorkspaceModel<T, S> {
	return edit(model, (draft) => {
		const split = findSplit(draft.root, splitId);

		if (
			!split ||
			split.children.length !== Object.keys(layout).length ||
			split.children.some(({ id }) => layout[id] === undefined)
		) {
			return false;
		}

		for (const child of split.children) {
			const isCollapsed =
				child.type === "tabset" &&
				(collapsedIds ? collapsedIds.has(child.id) : !!child.collapsed);

			if (child.type === "tabset" && isCollapsed !== !!child.collapsed) {
				if (isCollapsed) {
					child.collapsed = true;
				} else {
					delete child.collapsed;
				}
			}

			if (!isCollapsed) {
				child.size = layout[child.id] ?? child.size;
			}
		}
	});
}

/**
 * Why a person's resize of a split changed it: one that collapses a tabset
 * while expanding another is an `"expand"`.
 */
export function getResizeReason(
	children: WorkspaceNode[],
	collapsedIds: Set<string>,
): "collapse" | "expand" | "resize" {
	let isAnyCollapsed = false;

	for (const child of children) {
		if (child.type !== "tabset") {
			continue;
		}

		const isCollapsed = collapsedIds.has(child.id);

		if (isCollapsed === !!child.collapsed) {
			continue;
		}

		if (!isCollapsed) {
			return "expand";
		}

		isAnyCollapsed = true;
	}

	return isAnyCollapsed ? "collapse" : "resize";
}

/**
 * Records each tabset's selected tab as its most recent (`"recent"`), or drops
 * the lists (`"adjacent"`); returns the same model if nothing changed.
 */
export function updateRecentTabIds<M extends WorkspaceModel>(
	model: M,
	behavior: TabRemovalSelectionBehavior,
): M {
	const root = updateRecentInNode(model.root, behavior);
	const floating = model.floating?.map(
		(tabset) => updateRecentInNode(tabset as WorkspaceNode, behavior) as typeof tabset,
	);
	const isFloatingChanged = !!floating?.some(
		(tabset, index) => tabset !== model.floating?.[index],
	);

	if (root === model.root && !isFloatingChanged) {
		return model;
	}

	return isFloatingChanged ? { ...model, floating, root } : { ...model, root };
}

function updateRecentInNode<Node extends WorkspaceNode>(
	node: Node,
	behavior: TabRemovalSelectionBehavior,
): Node {
	if (node.type === "split") {
		const children = node.children.map((child) => updateRecentInNode(child, behavior));

		return children.every((child, index) => child === node.children[index])
			? node
			: { ...node, children };
	}

	const previous = node.recentTabIds;
	const selectedId = node.selectedId;

	if (behavior === "adjacent" || selectedId === undefined) {
		if (previous === undefined) {
			return node;
		}

		const { recentTabIds: _, ...rest } = node;
		return rest as Node;
	}

	if (previous?.[0] === selectedId) {
		return node;
	}

	return {
		...node,
		recentTabIds: [selectedId, ...(previous ?? []).filter((id) => id !== selectedId)],
	};
}
