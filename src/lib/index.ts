export { default as Workspace } from "./Workspace.svelte";
export type { WorkspaceProps } from "./types";
export { default as TabCloseButton } from "./TabCloseButton.svelte";
export { default as TabsetCollapseButton } from "./TabsetCollapseButton.svelte";
export { default as TabsetMaximizeButton } from "./TabsetMaximizeButton.svelte";
export { default as TabsetDragHandle } from "./TabsetDragHandle.svelte";
export type { CopyTab, CopyTabset, DisableDrop, DisableDropArgs } from "./drag/drop";
export type {
	DragPreviewState,
	ExternalDragDrop,
	ExternalDragOptions,
	ExternalDragResult,
} from "./drag/dragging.svelte";
export type { AcceptExternalDrop } from "./drag/external-drop";
export { default as PopoutWindows } from "./popout/PopoutWindows.svelte";
export {
	createPopoutWindows,
	type PopoutWindow,
	type PopoutWindowRect,
	type PopoutWindowState,
	type PopoutWindowsOptions,
	type PopoutWorkspaceProps,
} from "./popout/popouts.svelte";
export {
	createWorkspaceController,
	workspace,
	type WorkspaceChangeOptions,
	type WorkspaceController,
	type WorkspaceModelChangeDetails,
	type WorkspaceOptions,
} from "./workspace";
export {
	getParentTab,
	getParentTabset,
	getParentTabsetState,
	getParentTabState,
	getParentWorkspace,
	getTabListFreeSpace,
	getTabListOverflow,
	type Box,
	type HiddenTabBehavior,
	type ParentTab,
	type ParentTabset,
	type ParentWorkspace,
	type TabAttributes,
	type TabPlacement,
} from "./context.svelte";
export { normalizeWorkspaceModel } from "./model/index";
export type {
	AddTabOptions,
	FloatingTabsetNode,
	FloatingTabsetNodeInput,
	FloatingTabsetRect,
	SplitNode,
	SplitNodeInput,
	TabChanges,
	TabDropRegion,
	TabDropTarget,
	TabNode,
	TabRemovalSelectionBehavior,
	TabsetChanges,
	TabsetNode,
	TabsetNodeInput,
	WorkspaceChangeReason,
	WorkspaceDropEdge,
	WorkspaceModel,
	WorkspaceModelInput,
	WorkspaceNode,
	WorkspaceNodeInput,
} from "./model/index";
export type { ParentTabsetState, ParentTabState } from "./state";
export type { TabListOverflowOptions } from "./tab-list/tab-lists.svelte";
