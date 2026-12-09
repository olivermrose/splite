import type { WorkspaceLayout } from "#lib";

export class Harness {
	layout = $state.raw<WorkspaceLayout>(null!);
	mounts: Record<string, number> = {};
	log: string[] = [];

	constructor(layout: WorkspaceLayout) {
		this.layout = layout;
	}
}
