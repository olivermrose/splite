import { normalize } from "./normalize.js";
import { createIds } from "./tree.js";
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

export function stack(
	tabs: string[],
	options: { id?: string; active?: string; title?: string; collapsed?: boolean } = {},
): StackNode {
	return {
		type: "stack",
		id: options.id ?? "",
		tabs,
		active: options.active ?? tabs[0] ?? null,
		...(options.title ? { title: options.title } : {}),
		...(options.collapsed ? { collapsed: true } : {}),
	};
}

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

export interface LayoutInit<T extends DockTab> {
	tabs: T[];
	root?: LayoutNode | null;
	floating?: { stack: StackNode; rect: Rect; id?: string }[];
	popouts?: { stack: StackNode; rect?: Rect; id?: string }[];
	maximized?: string | null;
}

export function createLayout<T extends DockTab>(init: LayoutInit<T>): WorkspaceLayout<T> {
	const draft: WorkspaceLayout<T> = {
		root: init.root ?? null,
		floating: (init.floating ?? []).map((window) => ({
			id: window.id ?? "",
			...window,
		})) as FloatingWindow[],
		popouts: (init.popouts ?? []).map((window) => ({
			id: window.id ?? "",
			...window,
		})) as PopoutWindow[],
		maximized: init.maximized ?? null,
		tabs: Object.fromEntries(init.tabs.map((tab) => [tab.id, tab])),
	};
	const ids = createIds(draft);
	const name = <N extends { id: string }>(node: N, prefix: string): N =>
		node.id ? node : { ...node, id: ids(prefix) };
	const visit = (node: LayoutNode): LayoutNode =>
		node.type === "stack"
			? name(node, "stack")
			: name({ ...node, children: node.children.map(visit) }, "split");
	return normalize({
		...draft,
		root: draft.root ? visit(draft.root) : null,
		floating: draft.floating.map((window) => ({
			...name(window, "float"),
			stack: name(window.stack, "stack"),
		})),
		popouts: draft.popouts.map((window) => ({
			...name(window, "popout"),
			stack: name(window.stack, "stack"),
		})),
	});
}
