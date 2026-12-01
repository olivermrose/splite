import { normalize } from "./normalize";
import { isCollapsedTabset, scaleSizes } from "./sizes";
import { createId, findParent, getReplacementTabId, isFloatingTabset } from "./tree";
import type {
	FloatingTabsetNode,
	FloatingTabsetRect,
	TabNode,
	TabsetNode,
	WorkspaceModel,
	WorkspaceNode,
} from "./types";

/**
 * Changes a copy of a model: `recipe` edits the copy's splits, tabsets and tabs
 * in place (never their data), and the result is normalized. The recipe returns
 * `false` to leave the model as it is, or a model to carry on from when it
 * replaced the copy. A change that leaves everything as it was returns the
 * model itself, so callers can tell nothing changed.
 */
export function edit<T, S>(
	model: WorkspaceModel<T, S>,
	recipe: (draft: WorkspaceModel<T, S>) => WorkspaceModel<T, S> | false | void,
): WorkspaceModel<T, S> {
	const draft: WorkspaceModel<T, S> = { ...model, root: copyNode(model.root) };

	if (model.floating) {
		draft.floating = model.floating.map(copyNode);
	}

	const result = recipe(draft);
	if (result === false) return model;

	const next = normalize(result ?? draft);
	return isSameStructure(next, model) ? model : next;
}

/**
 * Compares models field by field, except tab and tabset `data`, which belongs
 * to the app and is compared by identity.
 */
function isSameStructure(a: unknown, b: unknown): boolean {
	if (Object.is(a, b)) {
		return true;
	}

	if (typeof a !== "object" || typeof b !== "object" || a === null || b === null) {
		return false;
	}

	if (Array.isArray(a) !== Array.isArray(b)) {
		return false;
	}

	const keys = Object.keys(a).filter((key) => (a as Record<string, unknown>)[key] !== undefined);
	const otherKeys = Object.keys(b).filter(
		(key) => (b as Record<string, unknown>)[key] !== undefined,
	);

	if (keys.length !== otherKeys.length) {
		return false;
	}

	return keys.every((key) => {
		const value = (a as Record<string, unknown>)[key];
		const other = (b as Record<string, unknown>)[key];

		return key === "data" ? Object.is(value, other) : isSameStructure(value, other);
	});
}

export function copyNode<Node extends WorkspaceNode>(node: Node): Node {
	return node.type === "split"
		? { ...node, children: node.children.map(copyNode) }
		: { ...node, tabs: node.tabs.map((tab) => ({ ...tab })) };
}

export function createTabset<T, S>(tabs: TabNode<T>[]): TabsetNode<T, S> {
	return { id: createId(), selectedId: tabs[0]?.id, tabs, type: "tabset" };
}

/**
 * Takes a tab out of its tabset, selecting another if it was selected.
 */
export function removeTab(tabset: TabsetNode, tabId: string) {
	const index = tabset.tabs.findIndex(({ id }) => id === tabId);
	if (index < 0) return;

	if (tabset.selectedId === tabId) {
		tabset.selectedId = getReplacementTabId(tabset, tabId);
	}

	tabset.tabs.splice(index, 1);
}

/**
 * Expands a collapsed tabset of a normalized draft, shrinking its open siblings
 * to make room.
 */
export function expand(draft: WorkspaceModel, tabset: TabsetNode) {
	delete tabset.collapsed;

	const size = tabset.size;
	const open =
		findParent(draft.root, tabset.id)?.children.filter(
			(child) => child !== tabset && !isCollapsedTabset(child),
		) ?? [];

	if (typeof size === "number" && size < 100) {
		scaleSizes(open, 100 - size);
	}
}

/**
 * Takes a tabset out of the layout or the floating tabsets, as a layout tabset;
 * `undefined` for the root.
 */
export function detach<T, S>(
	draft: WorkspaceModel<T, S>,
	tabset: TabsetNode<T, S>,
): TabsetNode<T, S> | undefined {
	if (isFloatingTabset(draft, tabset)) {
		draft.floating!.splice(draft.floating!.indexOf(tabset), 1);
		return withoutRect(tabset);
	}

	const parent = findParent(draft.root, tabset.id);
	if (!parent) return undefined;

	parent.children.splice(parent.children.indexOf(tabset), 1);

	return tabset;
}

/**
 * A layout tabset as a floating one at `rect`, without what only layout tabsets
 * have.
 */
export function toFloating<T, S>(
	tabset: TabsetNode<T, S>,
	rect: FloatingTabsetRect,
): FloatingTabsetNode<T, S> {
	const { collapsed: _collapsed, collapsible: _collapsible, size: _size, ...rest } = tabset;

	return { ...rest, ...rect };
}

export function withoutRect<Value extends Partial<FloatingTabsetRect>>(
	value: Value,
): Omit<Value, keyof FloatingTabsetRect> {
	const { height: _height, width: _width, x: _x, y: _y, ...rest } = value;

	return rest;
}
