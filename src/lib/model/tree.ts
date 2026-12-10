import type {
	Container,
	LayoutNode,
	SplitNode,
	StackLocation,
	StackNode,
	WorkspaceLayout,
} from "./types.js";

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

export function findStack(layout: WorkspaceLayout, id: string): StackLocation | undefined {
	for (const location of stacks(layout)) {
		if (location.stack.id === id) {
			return location;
		}
	}

	return undefined;
}

export function findTab(layout: WorkspaceLayout, tab: string): StackLocation | undefined {
	for (const location of stacks(layout)) {
		if (location.stack.tabs.includes(tab)) {
			return location;
		}
	}

	return undefined;
}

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

export function containerKey(container: Container) {
	return container.type === "dock" ? "dock" : `${container.type}:${container.id}`;
}

// A tab whose key changes renders in a new element, so its content must be parked
// before the old element goes away.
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

export function dockedStacks(layout: WorkspaceLayout): StackNode[] {
	const result: StackNode[] = [];

	for (const { node } of walk(layout.root)) {
		if (node.type === "stack") {
			result.push(node);
		}
	}

	return result;
}
