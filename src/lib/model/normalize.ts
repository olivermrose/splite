import type { DockTab, LayoutNode, StackNode, WorkspaceLayout } from "./types.js";

import { findStack } from "./tree.js";

function normalizeStack(stack: StackNode, tabs: Record<string, DockTab>): StackNode | null {
	const ids = [...new Set(stack.tabs)].filter((id) => id in tabs);

	if (ids.length === 0) {
		return null;
	}

	const active = stack.active !== null && ids.includes(stack.active) ? stack.active : ids[0];

	if (ids.length === stack.tabs.length && active === stack.active) {
		return stack;
	}

	return {
		...stack,
		tabs: ids,
		active,
	};
}

/**
 * Adjusts sizes so that there are `count` values and their sum is 100.
 *
 * A size that is missing, not finite, or not more than 0 gets the average of the valid sizes. If no
 * size is valid, all the sizes are equal.
 */
export function normalizeSizes(sizes: number[], count: number): number[] {
	const fitted = Array.from({ length: count }, (_, i) => {
		const size = sizes[i];

		return Number.isFinite(size) && size > 0 ? size : NaN;
	});

	const known = fitted.filter((size) => !Number.isNaN(size));
	const fallback = known.length ? known.reduce((a, b) => a + b, 0) / known.length : 1;
	const filled = fitted.map((size) => (Number.isNaN(size) ? fallback : size));
	const total = filled.reduce((a, b) => a + b, 0);

	return filled.map((size) => (size / total) * 100);
}

function normalizeNode(node: LayoutNode, tabs: Record<string, DockTab>): LayoutNode | null {
	if (node.type === "stack") {
		return normalizeStack(node, tabs);
	}

	const children: LayoutNode[] = [];
	const sizes: number[] = [];

	for (let i = 0; i < node.children.length; i++) {
		const next = normalizeNode(node.children[i], tabs);

		if (!next) {
			continue;
		}

		const size = node.sizes[i] ?? 100 / node.children.length;

		if (next.type === "split" && next.orientation === node.orientation) {
			const total = next.sizes.reduce((a, b) => a + b, 0) || 1;

			for (let j = 0; j < next.children.length; j++) {
				children.push(next.children[j]);
				sizes.push((size * next.sizes[j]) / total);
			}
		} else {
			children.push(next);
			sizes.push(size);
		}
	}

	if (children.length === 0) {
		return null;
	}

	if (children.length === 1) {
		const only = children[0];

		return only.type === "stack" && only.collapsed ? { ...only, collapsed: false } : only;
	}

	const unchanged =
		children.length === node.children.length &&
		children.every((child, i) => child === node.children[i]);

	const normalized = normalizeSizes(sizes, children.length);

	if (unchanged && normalized.every((size, i) => Math.abs(size - node.sizes[i]) < 1e-9)) {
		return node;
	}

	return {
		...node,
		children,
		sizes: normalized,
	};
}

/**
 * Corrects a layout so that it obeys the rules that the workspace expects. This function:
 *
 * - Removes tab IDs that are duplicates, or that are not in `tabs`.
 * - Sets `active` to the first tab of a group if `active` is not a tab in that group.
 * - Removes groups and splits that have no tabs.
 * - Replaces a split that has one child with that child.
 * - Merges a split into its parent when the two have the same orientation.
 * - Adjusts the sizes of each split so that their sum is 100.
 * - Expands a group that cannot collapse, for example the root group.
 * - Removes the data of each tab that no group contains.
 * - Sets `maximized` to `null` if the group is not docked, or if the root is a group.
 *
 * A node that does not change keeps the same object, so you can compare nodes with `===`.
 */
export function normalize<T extends DockTab>(layout: WorkspaceLayout<T>): WorkspaceLayout<T> {
	const root = layout.root ? normalizeNode(layout.root, layout.tabs) : null;
	const rootStack =
		root?.type === "stack" && root.collapsed ? { ...root, collapsed: false } : root;

	const floating = layout.floating.flatMap((window) => {
		const stack = normalizeStack(window.stack, layout.tabs);

		if (!stack) {
			return [];
		}

		return [
			stack === window.stack
				? window
				: {
						...window,
						stack: {
							...stack,
							collapsed: false,
						},
					},
		];
	});
	const popouts = layout.popouts.flatMap((window) => {
		const stack = normalizeStack(window.stack, layout.tabs);

		if (!stack) {
			return [];
		}

		return [
			stack === window.stack
				? window
				: {
						...window,
						stack: {
							...stack,
							collapsed: false,
						},
					},
		];
	});

	const next: WorkspaceLayout<T> = {
		...layout,
		root: rootStack,
		floating,
		popouts,
	};

	const used = new Set<string>();

	for (const window of [...floating, ...popouts]) {
		for (const tab of window.stack.tabs) {
			used.add(tab);
		}
	}

	function visit(node: LayoutNode | null) {
		if (!node) {
			return;
		}

		if (node.type === "stack") {
			node.tabs.forEach((tab) => used.add(tab));
		} else {
			node.children.forEach(visit);
		}
	}

	visit(rootStack);

	if (Object.keys(layout.tabs).some((id) => !used.has(id))) {
		next.tabs = Object.fromEntries(Object.entries(layout.tabs).filter(([id]) => used.has(id)));
	}

	if (next.maximized) {
		const location = findStack(next, next.maximized);

		if (!location || location.container.type !== "dock" || next.root?.type === "stack") {
			next.maximized = null;
		}
	}

	return next;
}
