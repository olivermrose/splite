import type { ChangeSource } from "@ui-sdk/core";
import type { Snippet } from "svelte";
import type { ClassValue } from "svelte/elements";

import type {
	Container,
	DockTab,
	DropTarget,
	Orientation,
	StackNode,
	WorkspaceLayout,
} from "./model/index.js";

/**
 * The cause of a layout change.
 *
 * - `activate`: A tab became the active tab of its group.
 * - `add`: A tab came into the workspace.
 * - `close`: One or more tabs closed.
 * - `move`: A tab or a group moved in the workspace.
 * - `resize`: The user changed the size of a split or a floating window.
 * - `collapse`: A group collapsed or expanded.
 * - `maximize`: A group started or stopped filling the workspace.
 * - `float`: A tab or a group moved into a floating window.
 * - `popout`: A tab or a group moved into a browser window.
 * - `dock`: A window moved back into the docked layout.
 * - `external-drop`: The user dropped data from outside the workspace.
 * - `imperative`: The workspace changed the layout to match the screen, for example when a floating
 *   window moved to the top.
 */
export type WorkspaceChangeReason =
	| "activate"
	| "add"
	| "close"
	| "move"
	| "resize"
	| "collapse"
	| "maximize"
	| "float"
	| "popout"
	| "dock"
	| "external-drop"
	| "imperative";

/**
 * Information about a layout change before the workspace applies it.
 */
export interface WorkspaceChangeDetails {
	/**
	 * The cause of the change.
	 */
	reason: WorkspaceChangeReason;

	/**
	 * The DOM event that caused the change. The value is `undefined` when no event caused the
	 * change, for example for a controller call.
	 */
	event?: Event;

	/**
	 * The type of input that caused the change.
	 */
	source: ChangeSource;

	/**
	 * Stops the change. The workspace then keeps the current layout and does not call
	 * `onLayoutCommit`.
	 */
	cancel: () => void;
}

/**
 * Information about a layout change that is complete.
 */
export interface WorkspaceCommitDetails {
	/**
	 * The cause of the change.
	 */
	reason: WorkspaceChangeReason;

	/**
	 * The type of input that caused the change.
	 */
	source: ChangeSource;
}

/**
 * The text that the workspace announces to screen readers, and the labels that it gives to groups
 * and areas. Translate these values to localize the workspace.
 */
export interface WorkspaceMessages {
	/**
	 * Announced when a tab or a group moves. `where` is a description of the new location, for
	 * example "a floating window".
	 */
	moved: (title: string, where: string) => string;

	/**
	 * Announced when a tab closes.
	 */
	closed: (title: string) => string;

	/**
	 * Announced when a tab or a group moves into a floating window.
	 */
	floated: (title: string) => string;

	/**
	 * Announced when a tab or a group moves into a browser window.
	 */
	poppedOut: (title: string) => string;

	/**
	 * Announced when a window moves back into the docked layout.
	 */
	docked: (title: string) => string;

	/**
	 * The label of a group that has no `title`. `index` starts at 1. Docked groups come first, then
	 * floating windows, then browser windows.
	 */
	group: (index: number) => string;

	/**
	 * The label of the area that contains the floating windows.
	 */
	floatingWindows: string;
}

/**
 * The English messages that the workspace uses by default.
 */
export const defaultMessages: WorkspaceMessages = {
	moved: (title, where) => `${title} moved to ${where}.`,
	closed: (title) => `${title} closed.`,
	floated: (title) => `${title} is floating.`,
	poppedOut: (title) => `${title} opened in a new window.`,
	docked: (title) => `${title} docked.`,
	floatingWindows: "Floating windows",
	group: (index) => `Group ${index}`,
};

/**
 * Makes tabs from data that the user drops into the workspace from outside it, for example a file.
 *
 * Return one tab, an array of tabs, or nothing. All the tabs go into one group at `target`, and the
 * first tab becomes active. The function can be async.
 *
 * @param data The data that the user dropped.
 * @param target The location of the drop. The value is `null` when the drop is not on a drop zone.
 *   The workspace then uses the maximized group or the first docked group.
 */
export type ExternalDrop<T extends DockTab> = (
	data: DataTransfer,
	target: DropTarget | null,
) => Added<T> | Promise<Added<T>>;

/**
 * The tabs that an `ExternalDrop` function returns. Return nothing to add no tabs.
 */
export type Added<T> = T | T[] | null | undefined | void;

/**
 * The name of an icon that the workspace shows. The `icon` snippet gets this name.
 *
 * - `close`: The close control on a tab.
 * - `collapse` and `expand`: The button that collapses or expands a group.
 * - `maximize` and `restore`: The button that makes a group fill the workspace, or stops it.
 * - `more`: The button that opens the group menu.
 * - `dock`: The button that moves a window back into the docked layout.
 * - `grip`: The handle that moves a floating window.
 */
export type WorkspaceIcon =
	| "close"
	| "collapse"
	| "expand"
	| "maximize"
	| "restore"
	| "more"
	| "dock"
	| "grip";

export interface DockOptions<T extends DockTab> {
	layout: () => WorkspaceLayout<T>;
	setLayout: (layout: WorkspaceLayout<T>) => void;
	onLayoutChange?: (layout: WorkspaceLayout<T>, details: WorkspaceChangeDetails) => void;
	onLayoutCommit?: (layout: WorkspaceLayout<T>, details: WorkspaceCommitDetails) => void;
	onExternalDrop?: ExternalDrop<T>;
	acceptExternal?: (data: DataTransfer) => boolean;
	onTabContextMenu?: (tab: T, details: TabContextMenuDetails) => void;
	headerSize: number;
	floating: boolean;
	popouts: boolean;
	snapThreshold: number;
	messages: WorkspaceMessages;
	tab?: Snippet<[T]>;
	icon?: Snippet<[WorkspaceIcon]>;
	toolbar?: Snippet<[ToolbarContext<T>, Snippet]>;
	menu: boolean;
	classes?: WorkspaceClasses;
}

/**
 * The position of a menu: an element, or a point in viewport pixels.
 */
export type MenuAnchor = HTMLElement | { x: number; y: number };

/**
 * Information about a request to open the context menu of a tab.
 */
export interface TabContextMenuDetails {
	/**
	 * The event that opened the menu: a right-click or a keyboard shortcut.
	 */
	event: MouseEvent | KeyboardEvent;

	/**
	 * The position for the menu.
	 */
	anchor: MenuAnchor;
}

/**
 * The state and the actions of a group, for the `toolbar` snippet.
 */
export interface ToolbarContext<T extends DockTab = DockTab> {
	/**
	 * The group.
	 */
	stack: StackNode;

	/**
	 * The area that contains the group.
	 */
	container: Container;

	/**
	 * The accessible label of the group.
	 */
	label: string;

	/**
	 * The data of the active tab.
	 */
	activeTab: T | undefined;

	/**
	 * `true` when the group shows only its header.
	 */
	collapsed: boolean;

	/**
	 * `true` when the group fills the workspace.
	 */
	maximized: boolean;

	/**
	 * The orientation of the split that contains the group. The value is `undefined` when no split
	 * contains the group.
	 */
	axis: Orientation | undefined;

	/**
	 * `true` when the group is in a window and can move back into the docked layout.
	 */
	canDock: boolean;

	/**
	 * `true` when the group can collapse or expand.
	 */
	canCollapse: boolean;

	/**
	 * `true` when the group can start or stop filling the workspace.
	 */
	canMaximize: boolean;

	/**
	 * `true` when the group can move into a floating window.
	 */
	canFloat: boolean;

	/**
	 * `true` when the group can move into a browser window.
	 */
	canPopout: boolean;

	/**
	 * Moves the group back into the docked layout. Returns `true` if the layout changed.
	 */
	dock: (event?: Event) => boolean;

	/**
	 * Collapses or expands the group. Returns `true` if the layout changed.
	 */
	toggleCollapsed: (event?: Event) => boolean;

	/**
	 * Makes the group fill the workspace, or stops it. Returns `true` if the layout changed.
	 */
	toggleMaximized: (event?: Event) => boolean;

	/**
	 * Moves the group into a floating window. Returns `true` if the layout changed.
	 */
	float: (event?: Event) => boolean;

	/**
	 * Moves the group into a browser window. Returns `true` if the layout changed.
	 */
	popout: (event?: Event) => boolean;

	/**
	 * Opens the group menu at `anchor`. This function does nothing when the `menu` prop is `false`.
	 */
	openMenu: (anchor: HTMLElement) => void;
}

/**
 * The name of an element that the workspace renders. Use these names as keys in `WorkspaceClasses`.
 *
 * - `stack`: A group.
 * - `header`: The header of a group. It contains the tab list and the toolbar.
 * - `tabList`, `tab`, `tabTitle`, and `tabClose`: The tabs of a group and their parts.
 * - `toolbar`: The toolbar of a group.
 * - `action`: A default button in the toolbar.
 * - `menu` and `menuItem`: The group menu and its items.
 * - `body`: The area below the header of a group.
 * - `panel`: The content area of one tab.
 * - `split`, `splitPanel`, and `splitHandle`: A split, the area of one child, and a resize handle
 *   between two children.
 * - `window`, `windowGrip`, and `windowHandle`: A floating window, its move handle, and its resize
 *   handles.
 * - `popout`: The root element in a browser window.
 * - `indicator`: The area that shows the drop location during a drag.
 */
export type WorkspacePart =
	| "stack"
	| "header"
	| "tabList"
	| "tab"
	| "tabTitle"
	| "tabClose"
	| "toolbar"
	| "action"
	| "menu"
	| "menuItem"
	| "body"
	| "panel"
	| "split"
	| "splitPanel"
	| "splitHandle"
	| "window"
	| "windowGrip"
	| "windowHandle"
	| "popout"
	| "indicator";

/**
 * The CSS classes for the elements that the workspace renders. Data attributes on the elements show
 * their state, for example `data-collapsed` and `data-maximized`.
 */
export type WorkspaceClasses = Partial<Record<WorkspacePart, ClassValue>>;

export type Pixels = `${number}px`;

export interface PanelConstraints {
	min?: Pixels;
	max?: Pixels;
	snaps: number[];
	collapsible: boolean;
	collapsedSize: Pixels;
}
