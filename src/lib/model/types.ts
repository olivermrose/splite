/**
 * A length along one axis. A number is a percentage of the parent size. A string can have the unit
 * `%`, `px`, or `rem`.
 */
export type Size = number | `${number}%` | `${number}px` | `${number}rem`;

/**
 * The direction of the children in a split. `"horizontal"` puts the children in a row. `"vertical"`
 * puts the children in a column.
 */
export type Orientation = "horizontal" | "vertical";

/**
 * One edge of a rectangle.
 */
export type Side = "left" | "right" | "top" | "bottom";

/**
 * A rectangle in CSS pixels. `x` and `y` give the position of the top-left corner.
 */
export interface Rect {
	x: number;
	y: number;
	width: number;
	height: number;
}

/**
 * The data for one tab. Extend this interface to add your own fields. The workspace gives the full
 * object to the `content` and `tab` snippets.
 */
export interface DockTab {
	/**
	 * The unique ID of the tab. Groups refer to the tab with this ID.
	 */
	id: string;

	/**
	 * The text on the tab. Screen reader announcements also use this text.
	 */
	title: string;

	/**
	 * Set to `false` to remove the close control. The workspace then does not close the tab. The
	 * model functions, for example `closeTab`, do not read this value.
	 *
	 * @default true
	 */
	closable?: boolean;

	/**
	 * The minimum size of a docked group that contains this tab. A number or a percentage is
	 * relative to the parent split. If the tabs in a group have different values, the group uses
	 * the largest value.
	 */
	minSize?: Size;

	/**
	 * The maximum size of a docked group that contains this tab. A number or a percentage is
	 * relative to the parent split. If the tabs in a group have different values, the group uses
	 * the smallest value.
	 */
	maxSize?: Size;

	/**
	 * The sizes at which a docked group that contains this tab stops during a resize. A number or a
	 * percentage is relative to the parent split.
	 */
	snapPoints?: Size[];

	/**
	 * Set to `false` to keep this tab out of floating windows. A group that contains this tab also
	 * cannot float.
	 *
	 * @default true
	 */
	floatable?: boolean;

	/**
	 * Set to `false` to keep this tab out of browser windows. A group that contains this tab also
	 * cannot move to a browser window.
	 *
	 * @default true
	 */
	popoutable?: boolean;
}

/**
 * A group of tabs. The group shows the content of one tab at a time.
 */
export interface StackNode {
	type: "stack";

	/**
	 * The unique ID of the group.
	 */
	id: string;

	/**
	 * The IDs of the tabs in the group, in display order.
	 */
	tabs: string[];

	/**
	 * The ID of the tab that the group shows. The value is `null` only when the group has no tabs.
	 */
	active: string | null;

	/**
	 * The label of the group. If you do not set it, the workspace uses `messages.group`.
	 */
	title?: string;

	/**
	 * `true` when the group shows only its header. Only a docked group in a split can collapse.
	 */
	collapsed?: boolean;
}

/**
 * A node that divides its area between two or more child nodes.
 */
export interface SplitNode {
	type: "split";

	/**
	 * The unique ID of the split.
	 */
	id: string;

	/**
	 * The direction of the children.
	 */
	orientation: Orientation;

	/**
	 * The child nodes, in display order.
	 */
	children: LayoutNode[];

	/**
	 * The size of each child as a percentage of the split. The values have the same order as
	 * `children`, and their sum is 100.
	 */
	sizes: number[];
}

/**
 * A node in the docked layout tree.
 */
export type LayoutNode = StackNode | SplitNode;

/**
 * A group in a window that floats above the docked layout, in the workspace element.
 */
export interface FloatingWindow {
	/**
	 * The unique ID of the window. This ID is not the same as the ID of the group.
	 */
	id: string;

	/**
	 * The group in the window.
	 */
	stack: StackNode;

	/**
	 * The position and size of the window, relative to the workspace element.
	 */
	rect: Rect;
}

/**
 * A group in a separate browser window.
 */
export interface PopoutWindow {
	/**
	 * The unique ID of the window. This ID is not the same as the ID of the group.
	 */
	id: string;

	/**
	 * The group in the window.
	 */
	stack: StackNode;

	/**
	 * The position and size of the browser window, in screen pixels. If you do not set it, the
	 * window is 480 by 360 pixels and the browser selects the position.
	 */
	rect?: Rect;
}

/**
 * The full state of a workspace. Each change makes a new object, and does not change the old
 * object.
 */
export interface WorkspaceLayout<T extends DockTab = DockTab> {
	/**
	 * The docked layout tree. The value is `null` when no group is docked.
	 */
	root: LayoutNode | null;

	/**
	 * The floating windows, from bottom to top. The last window is on top.
	 */
	floating: FloatingWindow[];

	/**
	 * The groups in separate browser windows.
	 */
	popouts: PopoutWindow[];

	/**
	 * The ID of the docked group that fills the workspace, or `null`.
	 */
	maximized: string | null;

	/**
	 * The data of each tab, by tab ID.
	 */
	tabs: Record<string, T>;
}

/**
 * A location for a tab or a group.
 *
 * - `stack`: Adds the tabs to the group `stack` at position `index`. The default is the end.
 * - `split`: Puts a new group at `side` of the docked node `node`. `size` is the part of the area
 *   that the new group gets, from 0.1 to 0.9. The default is 0.5. If no node has the ID `node`, the
 *   new group goes at `side` of the root node.
 * - `float`: Puts the tabs in a new floating window at `rect`. `rect` is relative to the workspace
 *   element.
 * - `popout`: Puts the tabs in a new browser window at `rect`. `rect` is in screen pixels.
 */
export type DropTarget =
	| { type: "stack"; stack: string; index?: number }
	| { type: "split"; node: string; side: Side; size?: number }
	| { type: "float"; rect: Rect }
	| { type: "popout"; rect?: Rect };

/**
 * The area that contains a group: the docked layout, a floating window, or a browser window. For a
 * window, `id` is the window ID.
 */
export type Container =
	| { type: "dock" }
	| { type: "floating"; id: string }
	| { type: "popout"; id: string };

/**
 * The location of a group in a layout.
 */
export interface StackLocation {
	/**
	 * The group.
	 */
	stack: StackNode;

	/**
	 * The area that contains the group.
	 */
	container: Container;

	/**
	 * The split that contains the group. The value is `null` for a root group and for a group in a
	 * window.
	 */
	parent: SplitNode | null;

	/**
	 * The position of the group in `parent.children`. The value is 0 when `parent` is `null`.
	 */
	index: number;

	/**
	 * The splits that contain the group, from the root to `parent`.
	 */
	ancestors: SplitNode[];
}
