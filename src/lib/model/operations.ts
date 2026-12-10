import type {
	DockTab,
	DropTarget,
	LayoutNode,
	Orientation,
	Rect,
	Side,
	SplitNode,
	StackNode,
	WorkspaceLayout,
} from "./types.js";

import { normalize } from "./normalize.js";
import { createIds, findNode, findStack, findTab } from "./tree.js";

type Ids = ReturnType<typeof createIds>;

function replaceNode(
	node: LayoutNode | null,
	id: string,
	replace: (node: LayoutNode) => LayoutNode,
): LayoutNode | null {
	if (!node) {
		return node;
	}

	if (node.id === id) {
		return replace(node);
	}

	if (node.type === "stack") {
		return node;
	}

	let changed = false;

	const children = node.children.map<LayoutNode>((child) => {
		const next = replaceNode(child, id, replace);

		if (next !== child) {
			changed = true;
		}

		return next!;
	});

	return changed ? { ...node, children } : node;
}

function updateStack<T extends DockTab>(
	layout: WorkspaceLayout<T>,
	id: string,
	update: (stack: StackNode) => StackNode,
): WorkspaceLayout<T> {
	const location = findStack(layout, id);

	if (!location) {
		return layout;
	}

	const { container } = location;

	if (container.type === "dock") {
		return {
			...layout,
			root: replaceNode(layout.root, id, (node) =>
				node.type === "stack" ? update(node) : node,
			),
		};
	}

	const key = container.type === "floating" ? "floating" : "popouts";

	return {
		...layout,
		[key]: layout[key].map((window) =>
			window.id === container.id ? { ...window, stack: update(window.stack) } : window,
		),
	};
}

function neighborOf(tabs: string[], tab: string) {
	const index = tabs.indexOf(tab);

	return tabs[index + 1] ?? tabs[index - 1] ?? null;
}

function detachTab<T extends DockTab>(layout: WorkspaceLayout<T>, tab: string) {
	const location = findTab(layout, tab);

	if (!location) {
		return layout;
	}

	return updateStack(layout, location.stack.id, (stack) => ({
		...stack,
		tabs: stack.tabs.filter((id) => id !== tab),
		active: stack.active === tab ? neighborOf(stack.tabs, tab) : stack.active,
	}));
}

function detachStack<T extends DockTab>(layout: WorkspaceLayout<T>, id: string) {
	const location = findStack(layout, id);

	if (!location) {
		return layout;
	}

	const { container } = location;

	if (container.type === "dock") {
		return {
			...layout,
			root: replaceNode(layout.root, id, () => ({
				...location.stack,
				id: `${id}:detached`,
				tabs: [],
				active: null,
			})),
		};
	}

	const key = container.type === "floating" ? "floating" : "popouts";

	return {
		...layout,
		[key]: layout[key].filter((window) => window.id !== container.id),
	};
}

function orientationOf(side: Side): Orientation {
	return side === "left" || side === "right" ? "horizontal" : "vertical";
}

function insertNode<T extends DockTab>(
	layout: WorkspaceLayout<T>,
	node: LayoutNode,
	target: Extract<DropTarget, { type: "split" }>,
	ids: Ids,
): WorkspaceLayout<T> {
	if (!layout.root) {
		return { ...layout, root: node };
	}

	const found = findNode(layout, target.node);

	if (!found) {
		return insertNode(
			layout,
			node,
			{
				...target,
				node: layout.root.id,
			},
			ids,
		);
	}

	const orientation = orientationOf(target.side);
	const before = target.side === "left" || target.side === "top";
	const share = Math.min(0.9, Math.max(0.1, target.size ?? 0.5));

	const { parent } = found;

	if (parent && parent.orientation === orientation) {
		const index = parent.children.indexOf(found.node);
		const size = parent.sizes[index];

		const children = [...parent.children];
		const sizes = [...parent.sizes];

		const at = before ? index : index + 1;
		children.splice(at, 0, node);

		sizes[index] = size * (1 - share);
		sizes.splice(at, 0, size * share);

		return {
			...layout,
			root: replaceNode(layout.root, parent.id, () => ({
				...parent,
				children,
				sizes,
			})),
		};
	}

	const wrapper: SplitNode = {
		type: "split",
		id: ids("split"),
		orientation,
		children: before ? [node, found.node] : [found.node, node],
		sizes: before ? [share * 100, (1 - share) * 100] : [(1 - share) * 100, share * 100],
	};

	return {
		...layout,
		root: replaceNode(layout.root, found.node.id, () => wrapper),
	};
}

// oxlint-disable-next-line typescript/consistent-return -- switch below is exhaustive
function placeStack<T extends DockTab>(
	layout: WorkspaceLayout<T>,
	stack: StackNode,
	target: DropTarget,
	ids: Ids,
): WorkspaceLayout<T> {
	switch (target.type) {
		case "stack":
			return updateStack(layout, target.stack, (into) => {
				const tabs = [...into.tabs];
				const index = Math.min(Math.max(target.index ?? tabs.length, 0), tabs.length);

				tabs.splice(index, 0, ...stack.tabs);

				return {
					...into,
					tabs,
					active: stack.active ?? stack.tabs[0],
				};
			});
		case "split":
			return insertNode(layout, { ...stack, collapsed: false }, target, ids);
		case "float":
			return {
				...layout,
				floating: [
					...layout.floating,
					{
						id: ids("float"),
						stack: { ...stack, collapsed: false },
						rect: target.rect,
					},
				],
			};
		case "popout":
			return {
				...layout,
				popouts: [
					...layout.popouts,
					{
						id: ids("popout"),
						stack: { ...stack, collapsed: false },
						rect: target.rect,
					},
				],
			};
	}
}

/**
 * Moves a tab to `target`. The tab becomes the active tab at its new location.
 *
 * If the tab is the only tab in its group and `target` is not a group, this function moves the full
 * group with `moveStack`. The group then keeps its ID. Returns `layout` if no group contains the
 * tab.
 */
export function moveTab<T extends DockTab>(
	layout: WorkspaceLayout<T>,
	tab: string,
	target: DropTarget,
): WorkspaceLayout<T> {
	const from = findTab(layout, tab);

	if (!from) {
		return layout;
	}

	const alone = from.stack.tabs.length === 1;

	if (alone && target.type !== "stack") {
		return moveStack(layout, from.stack.id, target);
	}

	if (target.type === "stack" && target.stack === from.stack.id) {
		const current = from.stack.tabs.indexOf(tab);

		let index = Math.min(
			Math.max(target.index ?? from.stack.tabs.length, 0),
			from.stack.tabs.length,
		);

		if (index > current) {
			index--;
		}

		if (index === current) {
			return from.stack.active === tab ? layout : activateTab(layout, tab);
		}

		return updateStack(layout, from.stack.id, (stack) => {
			const tabs = stack.tabs.filter((id) => id !== tab);
			tabs.splice(index, 0, tab);

			return { ...stack, tabs, active: tab };
		});
	}

	const ids = createIds(layout);

	const moving: StackNode = {
		type: "stack",
		id: ids("stack"),
		tabs: [tab],
		active: tab,
	};

	const raised = target.type === "stack" ? raiseStack(layout, target.stack) : layout;

	return normalize(placeStack(detachTab(raised, tab), moving, target, ids));
}

/**
 * Moves a group, with all its tabs, to `target`. If `target` is a group, the tabs go into that
 * group and the moved group stops. If the group is in a floating window and `target` is `float`,
 * this function only moves the window to `target.rect`.
 *
 * Returns `layout` if no group has the ID `id`, if `target` is the group itself, or if the group is
 * already in a browser window and `target` is `popout`.
 */
export function moveStack<T extends DockTab>(
	layout: WorkspaceLayout<T>,
	id: string,
	target: DropTarget,
): WorkspaceLayout<T> {
	const from = findStack(layout, id);

	if (!from) {
		return layout;
	}

	if (target.type === "stack" && target.stack === id) {
		return layout;
	}

	if (target.type === "split" && target.node === id) {
		return layout;
	}

	if (target.type === "float" && from.container.type === "floating") {
		return setWindowRect(layout, from.container.id, target.rect);
	}

	if (target.type === "popout" && from.container.type === "popout") {
		return layout;
	}

	const ids = createIds(layout);
	const raised = target.type === "stack" ? raiseStack(layout, target.stack) : layout;

	return normalize(placeStack(detachStack(raised, id), from.stack, target, ids));
}

/**
 * Adds a tab at `target`, and adds the tab data to `layout.tabs`.
 *
 * If `target` is not set, the tab goes into the maximized group, or else into the first docked
 * group. If no group is docked, the tab gets a new root group.
 *
 * If a group already contains the tab, this function replaces the tab data. Then it moves the tab
 * to `target`, or makes the tab active if `target` is not set.
 */
export function addTab<T extends DockTab>(
	layout: WorkspaceLayout<T>,
	tab: T,
	target?: DropTarget,
): WorkspaceLayout<T> {
	const withTab = {
		...layout,
		tabs: {
			...layout.tabs,
			[tab.id]: tab,
		},
	};

	const existing = findTab(layout, tab.id);

	if (existing) {
		return target ? moveTab(withTab, tab.id, target) : activateTab(withTab, tab.id);
	}

	const ids = createIds(layout);

	const stack: StackNode = {
		type: "stack",
		id: ids("stack"),
		tabs: [tab.id],
		active: tab.id,
	};

	if (!withTab.root && (!target || target.type === "stack" || target.type === "split")) {
		return normalize({
			...withTab,
			root: stack,
			maximized: null,
		});
	}

	const resolved: DropTarget = target ?? defaultTarget(withTab);

	return normalize(placeStack(withTab, stack, resolved, ids));
}

function defaultTarget(layout: WorkspaceLayout): DropTarget {
	const location = findStack(layout, layout.maximized ?? "") ?? firstStack(layout);

	return location
		? { type: "stack", stack: location.stack.id }
		: { type: "split", node: "", side: "right" };
}

function firstStack(layout: WorkspaceLayout) {
	let node = layout.root;

	while (node && node.type === "split") {
		node = node.children[0];
	}

	return node ? findStack(layout, node.id) : undefined;
}

/**
 * Removes a tab from its group, and removes the tab data from `layout.tabs`. If the tab was active,
 * the next tab becomes active, or else the previous tab.
 *
 * This function does not read `closable`. The caller must do that check.
 */
export function closeTab<T extends DockTab>(
	layout: WorkspaceLayout<T>,
	tab: string,
): WorkspaceLayout<T> {
	if (!(tab in layout.tabs) && !findTab(layout, tab)) {
		return layout;
	}

	const detached = detachTab(layout, tab);
	const tabs = { ...detached.tabs };

	delete tabs[tab];

	return normalize({ ...detached, tabs });
}

/**
 * Makes a tab the active tab of its group. If the group is in a floating window, the window also
 * moves to the top. Returns `layout` if no group contains the tab.
 */
export function activateTab<T extends DockTab>(
	layout: WorkspaceLayout<T>,
	tab: string,
): WorkspaceLayout<T> {
	const location = findTab(layout, tab);

	if (!location) {
		return layout;
	}

	const next =
		location.stack.active === tab
			? layout
			: updateStack(layout, location.stack.id, (stack) => ({ ...stack, active: tab }));

	return raiseStack(next, location.stack.id);
}

/**
 * Moves the floating window that contains a group to the top. Returns `layout` if the group is not
 * in a floating window.
 */
export function raiseStack<T extends DockTab>(
	layout: WorkspaceLayout<T>,
	id: string,
): WorkspaceLayout<T> {
	const location = findStack(layout, id);

	if (location?.container.type !== "floating") {
		return layout;
	}

	return raiseWindow(layout, location.container.id);
}

/**
 * Moves a floating window to the top. The window becomes the last item in `layout.floating`.
 * Returns `layout` if the window is already on top, or if no floating window has the ID `id`.
 */
export function raiseWindow<T extends DockTab>(
	layout: WorkspaceLayout<T>,
	id: string,
): WorkspaceLayout<T> {
	const index = layout.floating.findIndex((window) => window.id === id);

	if (index < 0 || index === layout.floating.length - 1) {
		return layout;
	}

	const floating = [...layout.floating];
	const [window] = floating.splice(index, 1);

	floating.push(window);

	return { ...layout, floating };
}

/**
 * Sets the sizes of the children of a split. This function does not adjust the values, so give
 * percentages with a sum of 100.
 *
 * Returns `layout` if no split has the ID `split`, if the number of sizes is not the same as the
 * number of children, or if the sizes do not change.
 */
export function setSizes<T extends DockTab>(
	layout: WorkspaceLayout<T>,
	split: string,
	sizes: number[],
): WorkspaceLayout<T> {
	const root = replaceNode(layout.root, split, (node) => {
		if (node.type !== "split" || sizes.length !== node.children.length) {
			return node;
		}

		if (sizes.every((size, i) => size === node.sizes[i])) {
			return node;
		}

		return { ...node, sizes: [...sizes] };
	});

	return root === layout.root ? layout : { ...layout, root };
}

/**
 * Sets whether a docked group shows only its header. Only a group in a split can collapse. Returns
 * `layout` for other groups.
 *
 * This function changes only the layout data, not the panel sizes. To collapse a group in a
 * workspace, use `WorkspaceController.toggleCollapsed`.
 */
export function setCollapsed<T extends DockTab>(
	layout: WorkspaceLayout<T>,
	id: string,
	collapsed: boolean,
): WorkspaceLayout<T> {
	const location = findStack(layout, id);

	if (!location || location.container.type !== "dock" || !location.parent) {
		return layout;
	}

	if (Boolean(location.stack.collapsed) === collapsed) {
		return layout;
	}

	return updateStack(layout, id, (stack) => ({ ...stack, collapsed }));
}

/**
 * Makes a docked group fill the workspace. Set `id` to `null` to show all the groups again. Only a
 * group in a split can fill the workspace. Returns `layout` for other groups.
 */
export function setMaximized<T extends DockTab>(
	layout: WorkspaceLayout<T>,
	id: string | null,
): WorkspaceLayout<T> {
	if (id === layout.maximized) {
		return layout;
	}

	if (id === null) {
		return { ...layout, maximized: null };
	}

	const location = findStack(layout, id);

	if (!location || location.container.type !== "dock" || !location.parent) {
		return layout;
	}

	return { ...layout, maximized: id };
}

/**
 * Sets the position and the size of a floating window or a browser window. For a floating window,
 * `rect` is relative to the workspace element. For a browser window, `rect` is in screen pixels.
 *
 * Returns `layout` if no window has the ID `id`, or if the rect does not change.
 */
export function setWindowRect<T extends DockTab>(
	layout: WorkspaceLayout<T>,
	id: string,
	rect: Rect,
): WorkspaceLayout<T> {
	const key = layout.floating.some((window) => window.id === id) ? "floating" : "popouts";
	const window = layout[key].find((w) => w.id === id);

	if (!window || (window.rect && sameRect(window.rect, rect))) {
		return layout;
	}

	return {
		...layout,
		[key]: layout[key].map((w) => (w === window ? { ...w, rect: { ...rect } } : w)),
	};
}

function sameRect(a: Rect, b: Rect) {
	return a.x === b.x && a.y === b.y && a.width === b.width && a.height === b.height;
}

/**
 * Moves the group in a floating window or a browser window back into the docked layout. `id` is the
 * window ID, not the group ID.
 *
 * If `target` is not set, the group goes to the right of the root node and gets 30% of the width.
 * If no group is docked, the group becomes the root group. Returns `layout` if no window has the ID
 * `id`.
 */
export function dockWindow<T extends DockTab>(
	layout: WorkspaceLayout<T>,
	id: string,
	target?: DropTarget,
): WorkspaceLayout<T> {
	const window = [...layout.floating, ...layout.popouts].find((w) => w.id === id);

	if (!window) {
		return layout;
	}

	if (!layout.root) {
		const rest = detachStack(layout, window.stack.id);

		return normalize({
			...rest,
			root: {
				...window.stack,
				collapsed: false,
			},
		});
	}

	return moveStack(
		layout,
		window.stack.id,
		target ?? { type: "split", node: layout.root.id, side: "right", size: 0.3 },
	);
}

/**
 * Moves a tab `by` positions in its group. A negative value moves the tab to the start. The tab
 * stops at the first or the last position.
 */
export function moveTabBy<T extends DockTab>(
	layout: WorkspaceLayout<T>,
	tab: string,
	by: number,
): WorkspaceLayout<T> {
	const location = findTab(layout, tab);

	if (!location) {
		return layout;
	}

	const index = location.stack.tabs.indexOf(tab);
	const to = Math.min(Math.max(index + by, 0), location.stack.tabs.length - 1);

	if (to === index) {
		return layout;
	}

	return moveTab(layout, tab, {
		type: "stack",
		stack: location.stack.id,
		index: to > index ? to + 1 : to,
	});
}
