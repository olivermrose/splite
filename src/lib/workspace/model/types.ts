/**
 * How a split lays out its children: side by side (`"horizontal"`) or stacked
 * (`"vertical"`).
 */
export type Orientation = "horizontal" | "vertical";

/**
 * Child id to size, as a percentage (0..100).
 */
export interface Layout {
	[id: string]: number;
}

/**
 * A tab within a tabset. Tab ids are chosen by the application and must be
 * unique across the workspace.
 */
export interface TabNode<TabData = unknown> {
	id: string;
	/**
	 * Falls back to `id` wherever the workspace generates text for the tab.
	 */
	title?: string | undefined;
	data: TabData;
	disableClose?: boolean | undefined;
	disableDrag?: boolean | undefined;
}

/**
 * A set of tabs, only one of which is shown at a time.
 */
export interface TabsetNode<TabData = unknown, TabsetData = unknown> {
	type: "tabset";
	id: string;
	/**
	 * A number is a percentage of the parent split; a string may carry a unit
	 * (`"250px"`), and a string without one is a percentage. Siblings without a
	 * size share the rest. String sizes are initial only: a user resize turns
	 * them into percentages.
	 */
	size?: number | string | undefined;
	/**
	 * A length with a `px`, `em`, `rem`, `vh`, or `vw` unit; percentages are
	 * rejected.
	 */
	minWidth?: string | undefined;
	minHeight?: string | undefined;
	/**
	 * Applies only if a sibling can absorb the rest of the space; ignored for
	 * floating tabsets.
	 */
	maxWidth?: string | undefined;
	maxHeight?: string | undefined;
	tabPlacement?: TabPlacement | undefined;
	keepWhenEmpty?: boolean | undefined;
	collapsible?: boolean | undefined;
	/**
	 * While collapsed, `size` is the size the tabset expands to.
	 */
	collapsed?: boolean | undefined;
	disableDrag?: boolean | undefined;
	selectedId?: string | undefined;
	/**
	 * Most recently selected first; maintained only with the `"recent"` removal
	 * behavior.
	 */
	recentTabIds?: string[] | undefined;
	data?: TabsetData | undefined;
	tabs: TabNode<TabData>[];
}

/**
 * Lays out its children side by side (`"horizontal"`) or stacked
 * (`"vertical"`).
 */
export interface SplitNode<TabData = unknown, TabsetData = unknown> {
	type: "split";
	id: string;
	orientation: Orientation;
	/**
	 * Same rules as `TabsetNode.size`.
	 */
	size?: number | string | undefined;
	children: WorkspaceNode<TabData, TabsetData>[];
}

export type WorkspaceNode<TabData = unknown, TabsetData = unknown> =
	| SplitNode<TabData, TabsetData>
	| TabsetNode<TabData, TabsetData>;

/**
 * Pixels relative to the top left of the workspace's layout box, even in a
 * right-to-left layout.
 */
export interface FloatingTabsetRect {
	x: number;
	y: number;
	width: number;
	height: number;
}

/**
 * A tabset that floats above the layout. It can't be split or maximized, and
 * its maximum sizes are ignored.
 */
export interface FloatingTabsetNode<TabData = unknown, TabsetData = unknown>
	extends Omit<TabsetNode<TabData, TabsetData>, "collapsible" | "size">, FloatingTabsetRect {}

/**
 * Serializable description of a workspace's layout. Ids are unique across tabs,
 * tabsets, and splits, layout and floating together.
 *
 * @template T - The type of data associated with each tab.
 * @template S - The type of data associated with each tabset.
 */
export interface WorkspaceModel<T = unknown, S = unknown> {
	version: 1;
	/**
	 * An empty workspace is a tabset with no tabs.
	 */
	root: WorkspaceNode<T, S>;
	/**
	 * In stacking order: the last one is on top.
	 */
	floating?: FloatingTabsetNode<T, S>[] | undefined;
	maximizedTabsetId?: string | undefined;
}

/**
 * A `WorkspaceModel` whose splits and tabsets may omit their ids.
 */
export interface WorkspaceModelInput<T = unknown, S = unknown> extends Omit<
	WorkspaceModel<T, S>,
	"floating" | "root"
> {
	floating?: FloatingTabsetNodeInput<T, S>[] | undefined;
	root: WorkspaceNodeInput<T, S>;
}

export interface FloatingTabsetNodeInput<T = unknown, S = unknown> extends Omit<
	FloatingTabsetNode<T, S>,
	"id"
> {
	id?: string | undefined;
}

export type WorkspaceNodeInput<T = unknown, S = unknown> =
	| SplitNodeInput<T, S>
	| TabsetNodeInput<T, S>;

export interface SplitNodeInput<T = unknown, S = unknown> extends Omit<
	SplitNode<T, S>,
	"children" | "id"
> {
	children: WorkspaceNodeInput<T, S>[];
	id?: string | undefined;
}

export interface TabsetNodeInput<T = unknown, S = unknown> extends Omit<TabsetNode<T, S>, "id"> {
	id?: string | undefined;
}

export type Side = "bottom" | "left" | "right" | "top";

/**
 * Where a tabset's tabs sit.
 */
export type TabPlacement = Side;

/**
 * Sides are sides of the screen: in a right-to-left layout, "left" is after the
 * tabset in its split's `children`.
 */
export type TabDropRegion = Side | "center";

/**
 * Sides are sides of the screen: in a right-to-left layout, "left" is at the
 * end of the root split's `children`.
 */
export type WorkspaceDropEdge = Side;

/**
 * Where a dropped or added tab goes: an index in a tabset's tabs, a region of a
 * tabset, or an edge of the workspace. The workspace and its controller take
 * screen sides; the model's functions take sides in `children` order.
 */
export type TabDropTarget = TabIndexDropTarget | TabRegionDropTarget | WorkspaceEdgeDropTarget;

/**
 * An index in a tabset's tabs.
 */
export interface TabIndexDropTarget {
	index: number;
	tabsetId: string;
}

/**
 * A region of a tabset.
 */
export interface TabRegionDropTarget {
	region: TabDropRegion;
	tabsetId: string;
}

/**
 * An edge of the workspace.
 */
interface WorkspaceEdgeDropTarget {
	edge: WorkspaceDropEdge;
}

/**
 * New reasons may be added later, so switches on this value should handle
 * unknown values.
 */
export type WorkspaceChangeReason =
	| "add"
	| "close"
	| "collapse"
	| "copy"
	| "expand"
	| "float"
	| "maximize"
	| "move"
	| "raise"
	| "resize"
	| "restore"
	| "select"
	| "set-model"
	| "transfer"
	| "update";

/**
 * Which tab is selected when the selected tab is removed: the next (or
 * previous) one, or the most recently selected one.
 */
export type TabRemovalSelectionBehavior = "adjacent" | "recent";

export type DragSource = TabDragSource | TabsetDragSource;

interface TabDragSource {
	tabId: string;
	type: "tab";
}

interface TabsetDragSource {
	tabsetId: string;
	type: "tabset";
}

export type DragNode<TabData = unknown, TabsetData = unknown> =
	| TabDragNode<TabData>
	| TabsetDragNode<TabData, TabsetData>;

interface TabDragNode<TabData> {
	tab: TabNode<TabData>;
	type: "tab";
}

interface TabsetDragNode<TabData, TabsetData> {
	tabset: TabsetNode<TabData, TabsetData>;
	type: "tabset";
}

/**
 * Fields `updateTab` can change; `data` is replaced, not merged.
 */
export interface TabChanges<TabData = unknown> {
	data?: TabData;
	disableClose?: boolean | undefined;
	disableDrag?: boolean | undefined;
	title?: string | undefined;
}

/**
 * Fields `updateTabset` can change; the rect fields apply only to floating
 * tabsets, and `collapsible` only to layout tabsets.
 */
export interface TabsetChanges<TabsetData = unknown> {
	collapsible?: boolean | undefined;
	data?: TabsetData;
	disableDrag?: boolean | undefined;
	height?: number | undefined;
	keepWhenEmpty?: boolean | undefined;
	maxHeight?: string | undefined;
	maxWidth?: string | undefined;
	minHeight?: string | undefined;
	minWidth?: string | undefined;
	tabPlacement?: TabsetNode["tabPlacement"];
	width?: number | undefined;
	x?: number | undefined;
	y?: number | undefined;
}
