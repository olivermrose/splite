import type { WorkspaceLayout } from "#lib";

export class Harness {
	public layout = $state.raw<WorkspaceLayout>(null!);
	public mounts: Record<string, number> = {};
	public log: string[] = [];

	public constructor(layout: WorkspaceLayout) {
		this.layout = layout;
	}
}
