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

export interface WorkspaceChangeDetails {
	reason: WorkspaceChangeReason;
	event?: Event;
	source: ChangeSource;
	cancel: () => void;
}

export interface WorkspaceCommitDetails {
	reason: WorkspaceChangeReason;
	source: ChangeSource;
}

export interface WorkspaceMessages {
	moved: (title: string, where: string) => string;
	closed: (title: string) => string;
	floated: (title: string) => string;
	poppedOut: (title: string) => string;
	docked: (title: string) => string;
	group: (index: number) => string;
	floatingWindows: string;
}

export const defaultMessages: WorkspaceMessages = {
	moved: (title, where) => `${title} moved to ${where}.`,
	closed: (title) => `${title} closed.`,
	floated: (title) => `${title} is floating.`,
	poppedOut: (title) => `${title} opened in a new window.`,
	docked: (title) => `${title} docked.`,
	floatingWindows: "Floating windows",
	group: (index) => `Group ${index}`,
};

export type ExternalDrop<T extends DockTab> = (
	data: DataTransfer,
	target: DropTarget | null,
) => Added<T> | Promise<Added<T>>;

export type Added<T> = T | T[] | null | undefined | void;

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

export type MenuAnchor = HTMLElement | { x: number; y: number };

export interface TabContextMenuDetails {
	event: MouseEvent | KeyboardEvent;
	anchor: MenuAnchor;
}

export interface ToolbarContext<T extends DockTab = DockTab> {
	stack: StackNode;
	container: Container;
	label: string;
	activeTab: T | undefined;
	collapsed: boolean;
	maximized: boolean;
	axis: Orientation | undefined;
	canDock: boolean;
	canCollapse: boolean;
	canMaximize: boolean;
	canFloat: boolean;
	canPopout: boolean;
	dock: (event?: Event) => boolean;
	toggleCollapsed: (event?: Event) => boolean;
	toggleMaximized: (event?: Event) => boolean;
	float: (event?: Event) => boolean;
	popout: (event?: Event) => boolean;
	openMenu: (anchor: HTMLElement) => void;
}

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
 * Classes for the elements the workspace renders. Their data attributes carry their state.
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
