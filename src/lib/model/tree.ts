import { isLeading, isMergeTarget, orientationOf } from "./sides";
import { isCollapsedTabset } from "./sizes";
import type {
	DragNode,
	FloatingTabsetNode,
	SplitNode,
	TabDropTarget,
	TabNode,
	TabsetNode,
	WorkspaceDropEdge,
	WorkspaceModel,
	WorkspaceNode,
} from "./types";

/**
 * Tabsets in tree (and document) order.
 */
export function getAllTabsets<T, S>(node: WorkspaceNode<T, S>): TabsetNode<T, S>[] {
	return node.type === "tabset" ? [node] : node.children.flatMap((child) => getAllTabsets(child));
}

/**
 * The layout's tabsets in tree order, then the floating tabsets in stacking
 * order.
 */
export function getModelTabsets<T, S>(model: WorkspaceModel<T, S>): TabsetNode<T, S>[] {
	const tabsets = getAllTabsets(model.root);
	return model.floating ? [...tabsets, ...model.floating] : tabsets;
}

/**
 * Searches the layout and the floating tabsets.
 */
export function findTabset<T, S>(
	model: WorkspaceModel<T, S>,
	tabsetId: string | undefined,
): TabsetNode<T, S> | undefined {
	return getModelTabsets(model).find(({ id }) => id === tabsetId);
}

/**
 * Searches the layout and the floating tabsets.
 */
export function findTabsetContainingTab<T, S>(
	model: WorkspaceModel<T, S>,
	tabId: string,
): TabsetNode<T, S> | undefined {
	return getModelTabsets(model).find(({ tabs }) => tabs.some(({ id }) => id === tabId));
}

export function findTab<T, S>(model: WorkspaceModel<T, S>, tabId: string): TabNode<T> | undefined {
	return findTabsetContainingTab(model, tabId)?.tabs.find(({ id }) => id === tabId);
}

/**
 * Searches the layout only; floating tabsets have no parent.
 */
export function findParent<T, S>(
	node: WorkspaceNode<T, S>,
	id: string,
): SplitNode<T, S> | undefined {
	if (node.type !== "split") {
		return undefined;
	}

	for (const child of node.children) {
		if (child.id === id) {
			return node;
		}

		const match = findParent(child, id);
		if (match) {
			return match;
		}
	}

	return undefined;
}

export function findSplit<T, S>(
	node: WorkspaceNode<T, S>,
	id: string,
): SplitNode<T, S> | undefined {
	if (node.type !== "split") {
		return undefined;
	}

	if (node.id === id) {
		return node;
	}

	for (const child of node.children) {
		const match = findSplit(child, id);
		if (match) {
			return match;
		}
	}

	return undefined;
}

export function isFloatingTabset<T, S>(
	model: WorkspaceModel<T, S>,
	tabset: TabsetNode<T, S>,
): tabset is TabsetNode<T, S> & FloatingTabsetNode<T, S> {
	return !!model.floating?.includes(tabset as FloatingTabsetNode<T, S>);
}

/**
 * Whether a layout tabset can collapse: it allows it, and a sibling stays open
 * to take the space.
 */
export function canCollapseTabset(parent: SplitNode | undefined, tabset: TabsetNode) {
	return (
		!!tabset.collapsible &&
		!!parent &&
		parent.children.some((child) => child.id !== tabset.id && !isCollapsedTabset(child))
	);
}

/**
 * Whether moving the tabset to this edge would change nothing: it's the root,
 * or the root split's first or last child that way.
 */
export function isAtWorkspaceEdge(
	root: WorkspaceNode,
	tabset: TabsetNode,
	edge: WorkspaceDropEdge,
): boolean {
	if (root.type === "tabset") {
		return root.id === tabset.id;
	}

	if (root.orientation !== orientationOf(edge)) {
		return false;
	}

	const child = isLeading(edge) ? root.children[0] : root.children.at(-1);
	return child?.id === tabset.id;
}

/**
 * The most recently selected other tab, if the tabset tracks them; otherwise
 * the next tab, or the previous one.
 */
export function getReplacementTabId(tabset: TabsetNode, tabId: string) {
	const recentTabId = tabset.recentTabIds?.find(
		(id) => id !== tabId && tabset.tabs.some((tab) => tab.id === id),
	);
	if (recentTabId !== undefined) {
		return recentTabId;
	}

	const index = tabset.tabs.findIndex(({ id }) => id === tabId);
	return (tabset.tabs[index + 1] ?? tabset.tabs[index - 1])?.id;
}

export interface ModelIndex {
	/**
	 * Floating tabsets are in `tabsetsById` too, but never in `parentsById`.
	 */
	floatingTabsetIds: Set<string>;
	nodeIds: Set<string>;
	parentsById: Map<string, SplitNode>;
	tabsetsById: Map<string, TabsetNode>;
	tabsetsByTabId: Map<string, TabsetNode>;
	tabsById: Map<string, TabNode>;
}

const indexes = new WeakMap<WorkspaceModel, ModelIndex>();

/**
 * A model's nodes by id, worked out once per model, since operations return new
 * models rather than changing them.
 */
export function getModelIndex(model: WorkspaceModel): ModelIndex {
	let index = indexes.get(model);
	if (!index) {
		index = indexModel(model);
		indexes.set(model, index);
	}

	return index;
}

function indexModel(model: WorkspaceModel): ModelIndex {
	const index: ModelIndex = {
		floatingTabsetIds: new Set(),
		nodeIds: new Set(),
		parentsById: new Map(),
		tabsetsById: new Map(),
		tabsetsByTabId: new Map(),
		tabsById: new Map(),
	};

	function visit(node: WorkspaceNode) {
		index.nodeIds.add(node.id);
		if (node.type === "tabset") {
			index.tabsetsById.set(node.id, node);
			for (const tab of node.tabs) {
				index.tabsetsByTabId.set(tab.id, node);
				index.tabsById.set(tab.id, tab);
			}

			return;
		}

		for (const child of node.children) {
			index.parentsById.set(child.id, node);
			visit(child);
		}
	}

	visit(model.root);
	for (const tabset of model.floating ?? []) {
		index.floatingTabsetIds.add(tabset.id);
		visit(tabset);
	}

	return index;
}

/**
 * The tabs in `prev` that aren't in `next`, in tree order.
 */
export function getRemovedTabs<T, S>(
	prev: WorkspaceModel<T, S>,
	next: WorkspaceModel<T, S>,
): TabNode<T>[] {
	const nextTabsById = getModelIndex(next).tabsById;

	return [...getModelIndex(prev).tabsById.values()].filter(
		(tab) => !nextTabsById.has(tab.id),
	) as TabNode<T>[];
}

/**
 * Whether a node dropped in from another workspace reuses an id in this model;
 * ids are kept across workspaces, so such drops are rejected. A tabset's own id
 * counts only where it's inserted whole (an edge, or an edge region).
 */
export function hasConflictingIds(model: WorkspaceModel, node: DragNode, target: TabDropTarget) {
	const { nodeIds, tabsetsByTabId } = getModelIndex(model);

	function isTaken(id: string) {
		return nodeIds.has(id) || tabsetsByTabId.has(id);
	}

	if (node.type === "tab") {
		return isTaken(node.tab.id);
	}

	return (
		(!isMergeTarget(target) && isTaken(node.tabset.id)) ||
		node.tabset.tabs.some(({ id }) => isTaken(id))
	);
}

/**
 * A random id; `crypto.randomUUID()` is only available in secure contexts.
 */
export function createId() {
	const values = crypto.getRandomValues(new Uint8Array(16));
	return Array.from(values, (byte) => byte.toString(16).padStart(2, "0")).join("");
}
