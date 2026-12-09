export { default as Workspace } from "./Workspace.svelte";
export { createWorkspaceController, type WorkspaceController } from "./controller.js";
export {
	defaultMessages,
	type ExternalDrop,
	type WorkspaceChangeDetails,
	type WorkspaceChangeReason,
	type WorkspaceCommitDetails,
	type WorkspaceIcon,
	type WorkspaceMessages,
} from "./dock.svelte.js";
export * from "./model/index.js";
