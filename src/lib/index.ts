export { default as Workspace } from "./Workspace.svelte";
export { createWorkspaceController, type WorkspaceController } from "./controller.js";
export {
	defaultMessages,
	type ExternalDrop,
	type WorkspaceChangeDetails,
	type WorkspaceChangeReason,
	type WorkspaceClasses,
	type WorkspaceCommitDetails,
	type WorkspaceIcon,
	type WorkspaceMessages,
	type WorkspacePart,
} from "./options.js";
export * from "./model/index.js";
