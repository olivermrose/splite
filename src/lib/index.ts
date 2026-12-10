export { default as Workspace } from "./Workspace.svelte";
export { createWorkspaceController, type WorkspaceController } from "./controller.js";
export {
	defaultMessages,
	type ExternalDrop,
	type MenuAnchor,
	type TabContextMenuDetails,
	type ToolbarContext,
	type WorkspaceChangeDetails,
	type WorkspaceChangeReason,
	type WorkspaceClasses,
	type WorkspaceCommitDetails,
	type WorkspaceIcon,
	type WorkspaceMessages,
	type WorkspacePart,
} from "./options.js";
export * from "./model/index.js";
export { Toggle as ToolbarToggle } from "@ui-sdk/svelte/toggle";
export { ToolbarButton } from "@ui-sdk/svelte/toolbar";
