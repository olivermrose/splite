import type {
	DockTab,
	FloatingWindow,
	LayoutNode,
	Orientation,
	PopoutWindow,
	Rect,
	SplitNode,
	StackNode,
	WorkspaceLayout,
} from "./types.js";

import { normalize } from "./normalize.js";
import { createIds } from "./tree.js";

export interface StackOptions {
	/**
	 * The ID of the group.
	 */
	id?: string;

	/**
	 * The tab that the group shows. The default is the first tab.
	 */
	active?: string;

	/**
	 * The label of the group.
	 */
	title?: string;

	/**
	 * Set to `true` to show only the header of the group.
	 */
	collapsed?: boolean;
}

/**
 * Makes a group for `createLayout`. If you do not give an ID, `createLayout` makes one.
 *
 * @param tabs The IDs of the tabs in the group, in display order.
 * @param options The options for the group.
 */
export function stack(tabs: string[], options: StackOptions = {}): StackNode {
	return {
		type: "stack",
		id: options.id ?? "",
		tabs,
		active: options.active ?? tabs[0] ?? null,
		...(options.title ? { title: options.title } : {}),
		...(options.collapsed ? { collapsed: true } : {}),
	};
}

/**
 * Makes a split for `createLayout`. If you do not give an ID, `createLayout` makes one.
 *
 * @param orientation The direction of the children.
 * @param children The child nodes, in display order.
 * @param sizes The size of each child as a percentage. The default gives all children the same
 *   size. `createLayout` adjusts the sizes so that their sum is 100.
 * @param id The ID of the split.
 */
export function split(
	orientation: Orientation,
	children: LayoutNode[],
	sizes?: number[],
	id = "",
): SplitNode {
	return {
		type: "split",
		id,
		orientation,
		children,
		sizes: sizes ?? children.map(() => 100 / children.length),
	};
}

/**
 * A simple description of a layout, for `createLayout`.
 */
export interface LayoutInit<T extends DockTab> {
	/**
	 * The data of each tab. `createLayout` removes tabs that no group contains.
	 */
	tabs: T[];

	/**
	 * The docked layout tree. Make it with `stack` and `split`.
	 */
	root?: LayoutNode | null;

	/**
	 * The floating windows, from bottom to top. `rect` is relative to the workspace element.
	 */
	floating?: { stack: StackNode; rect: Rect; id?: string }[];

	/**
	 * The groups in separate browser windows. `rect` is in screen pixels.
	 */
	popouts?: { stack: StackNode; rect?: Rect; id?: string }[];

	/**
	 * The ID of the docked group that fills the workspace.
	 */
	maximized?: string | null;
}

/**
 * Makes a valid layout from a simple description. Use it to make the `defaultLayout` of a
 * workspace.
 *
 * This function gives an ID to each node and window that has no ID. Then it calls `normalize`.
 *
 * @example
 * 	```ts
 * 	const layout = createLayout({
 * 		tabs: [files, editor, terminal],
 * 		root: split("horizontal", [stack(["files"]), stack(["editor", "terminal"])], [25, 75]),
 * 	});
 * 	```;
 */
export function createLayout<T extends DockTab>(init: LayoutInit<T>): WorkspaceLayout<T> {
	const draft: WorkspaceLayout<T> = {
		root: init.root ?? null,
		// oxlint-disable-next-line oxc/no-map-spread -- init is caller-owned, so copy it
		floating: (init.floating ?? []).map<FloatingWindow>((window) => ({
			id: window.id ?? "",
			...window,
		})),
		// oxlint-disable-next-line oxc/no-map-spread
		popouts: (init.popouts ?? []).map<PopoutWindow>((window) => ({
			id: window.id ?? "",
			...window,
		})),
		maximized: init.maximized ?? null,
		tabs: Object.fromEntries(init.tabs.map((tab) => [tab.id, tab])),
	};

	const ids = createIds(draft);

	function name<N extends { id: string }>(node: N, prefix: string): N {
		return node.id ? node : { ...node, id: ids(prefix) };
	}

	function visit(node: LayoutNode): LayoutNode {
		return node.type === "stack"
			? name(node, "stack")
			: name({ ...node, children: node.children.map(visit) }, "split");
	}

	return normalize({
		...draft,
		root: draft.root ? visit(draft.root) : null,
		floating: draft.floating.map((window) => ({
			...name(window, "float"),
			stack: name(window.stack, "stack"),
		})),
		// oxlint-disable-next-line oxc/no-map-spread -- may hold caller-owned windows, so copy
		popouts: draft.popouts.map((window) => ({
			...name(window, "popout"),
			stack: name(window.stack, "stack"),
		})),
	});
}
