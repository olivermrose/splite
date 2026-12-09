export type Size = number | `${number}%` | `${number}px` | `${number}rem`;

export type Orientation = "horizontal" | "vertical";

export type Side = "left" | "right" | "top" | "bottom";

export interface Rect {
	x: number;
	y: number;
	width: number;
	height: number;
}

export interface DockTab {
	id: string;
	title: string;
	closable?: boolean;
	minSize?: Size;
	maxSize?: Size;
	snapPoints?: Size[];
	floatable?: boolean;
	popoutable?: boolean;
}

export interface StackNode {
	type: "stack";
	id: string;
	tabs: string[];
	active: string | null;
	title?: string;
	collapsed?: boolean;
}

export interface SplitNode {
	type: "split";
	id: string;
	orientation: Orientation;
	children: LayoutNode[];
	sizes: number[];
}

export type LayoutNode = StackNode | SplitNode;

export interface FloatingWindow {
	id: string;
	stack: StackNode;
	rect: Rect;
}

export interface PopoutWindow {
	id: string;
	stack: StackNode;
	rect?: Rect;
}

export interface WorkspaceLayout<T extends DockTab = DockTab> {
	root: LayoutNode | null;
	floating: FloatingWindow[];
	popouts: PopoutWindow[];
	maximized: string | null;
	tabs: Record<string, T>;
}

export type DropTarget =
	| { type: "stack"; stack: string; index?: number }
	| { type: "split"; node: string; side: Side; size?: number }
	| { type: "float"; rect: Rect }
	| { type: "popout"; rect?: Rect };

export type Container =
	| { type: "dock" }
	| { type: "floating"; id: string }
	| { type: "popout"; id: string };

export interface StackLocation {
	stack: StackNode;
	container: Container;
	parent: SplitNode | null;
	index: number;
	ancestors: SplitNode[];
}
