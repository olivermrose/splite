import type {
	Container,
	LayoutNode,
	SplitNode,
	StackLocation,
	StackNode,
	WorkspaceLayout,
} from "./types.js";

/**
 * Gets each node in a tree. A parent comes before its children (depth-first pre-order). Each result
 * also gives the splits that contain the node, from the root down.
 *
 * @param node The root of the tree.
 * @param ancestors The splits that contain `node`. Usually you do not set this value.
 */
export function* walk(
	node: LayoutNode | null,
	ancestors: SplitNode[] = [],
): Generator<{ node: LayoutNode; ancestors: SplitNode[] }> {
	if (!node) {
		return;
	}

	yield { node, ancestors };

	if (node.type === "split") {
		for (const child of node.children) {
			yield* walk(child, [...ancestors, node]);
		}
	}
}

/**
 * Gets each group in a layout and its location. Docked groups come first, in tree order. Then come
 * the groups in floating windows, and then the groups in browser windows.
 */
export function* stacks(layout: WorkspaceLayout): Generator<StackLocation> {
	for (const { node, ancestors } of walk(layout.root)) {
		if (node.type !== "stack") {
			continue;
		}

		const parent = ancestors.at(-1) ?? null;

		yield {
			stack: node,
			container: { type: "dock" },
			parent,
			index: parent ? parent.children.indexOf(node) : 0,
			ancestors,
		};
	}

	for (const window of layout.floating) {
		yield {
			stack: window.stack,
			container: { type: "floating", id: window.id },
			parent: null,
			index: 0,
			ancestors: [],
		};
	}

	for (const window of layout.popouts) {
		yield {
			stack: window.stack,
			container: { type: "popout", id: window.id },
			parent: null,
			index: 0,
			ancestors: [],
		};
	}
}

/**
 * Finds the group with the ID `id`, in the docked layout or in a window. Returns `undefined` if no
 * group has this ID.
 */
export function findStack(layout: WorkspaceLayout, id: string): StackLocation | undefined {
	for (const location of stacks(layout)) {
		if (location.stack.id === id) {
			return location;
		}
	}

	return undefined;
}

/**
 * Finds the group that contains the tab `tab`. Returns `undefined` if no group contains it.
 */
export function findTab(layout: WorkspaceLayout, tab: string): StackLocation | undefined {
	for (const location of stacks(layout)) {
		if (location.stack.tabs.includes(tab)) {
			return location;
		}
	}

	return undefined;
}

/**
 * Finds the docked node with the ID `id`, and the split that contains it. Groups in windows are not
 * in the docked tree, so this function does not find them. Use `findStack` for them.
 */
export function findNode(
	layout: WorkspaceLayout,
	id: string,
): { node: LayoutNode; parent: SplitNode | null } | undefined {
	for (const { node, ancestors } of walk(layout.root)) {
		if (node.id === id) {
			return { node, parent: ancestors.at(-1) ?? null };
		}
	}

	return undefined;
}

/**
 * Returns a string that identifies a container, for use as a map key.
 */
export function containerKey(container: Container) {
	return container.type === "dock" ? "dock" : `${container.type}:${container.id}`;
}

/**
 * Returns a key for each tab. The key identifies the element in which the tab renders.
 *
 * When the key of a tab changes, the tab renders in a new element. The workspace must move the tab
 * content out of the old element before Svelte removes that element. If it does not, the content
 * loses its state.
 */
export function tabLocations(layout: WorkspaceLayout) {
	const keys = new Map<string, string>();

	for (const { stack, container, ancestors } of stacks(layout)) {
		const dock = container.type === "dock";

		const scope =
			dock && layout.maximized
				? `max:${layout.maximized}`
				: [containerKey(container), ...ancestors.map((split) => split.id)].join("/");

		for (const tab of stack.tabs) {
			keys.set(tab, `${scope}/${stack.id}`);
		}
	}

	return keys;
}

/**
 * Returns the IDs of all nodes, groups, and windows in a layout. The result does not include tab
 * IDs.
 */
export function allIds(layout: WorkspaceLayout) {
	const ids = new Set<string>();

	for (const { node } of walk(layout.root)) {
		ids.add(node.id);
	}

	for (const window of [...layout.floating, ...layout.popouts]) {
		ids.add(window.id);
		ids.add(window.stack.id);
	}

	return ids;
}

/**
 * Returns a function that makes IDs that the layout does not use. Each ID has the form `prefix-n`.
 * The function records each ID that it makes, so it does not make the same ID two times.
 */
export function createIds(layout: WorkspaceLayout) {
	const taken = allIds(layout);

	return (prefix: string) => {
		let n = 1;

		while (taken.has(`${prefix}-${n}`)) {
			n++;
		}

		const id = `${prefix}-${n}`;
		taken.add(id);

		return id;
	};
}

/**
 * Returns the groups in the docked tree, in tree order. The result does not include groups in
 * windows.
 */
export function dockedStacks(layout: WorkspaceLayout): StackNode[] {
	const result: StackNode[] = [];

	for (const { node } of walk(layout.root)) {
		if (node.type === "stack") {
			result.push(node);
		}
	}

	return result;
}
