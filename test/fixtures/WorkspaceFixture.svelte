<script lang="ts">
	import { Workspace, type DockTab, type WorkspaceLayout } from "#lib";
	import type { WorkspaceController } from "#lib";
	import Note from "./Note.svelte";

	interface Props {
		layout: WorkspaceLayout;
		mounts?: Record<string, number>;
		log?: string[];
		controller?: WorkspaceController;
		onExternalDrop?: (data: DataTransfer) => DockTab | null;
		width?: number;
		height?: number;
		icons?: boolean;
	}

	let {
		layout = $bindable(),
		mounts = {},
		log = [],
		controller,
		onExternalDrop,
		width = 1000,
		height = 600,
		icons = true,
	}: Props = $props();
</script>

<div style:width="{width}px" style:height="{height}px" style:display="flex" data-testid="frame">
	<Workspace
		style="flex: 1"
		bind:layout
		{controller}
		{onExternalDrop}
		onLayoutChange={(_next, details) => log.push(`change:${details.reason}`)}
		onLayoutCommit={(_next, details) => log.push(`commit:${details.reason}`)}
		icon={icons ? icon : undefined}
	>
		{#snippet content(tab)}
			<Note id={tab.id} {mounts} />
		{/snippet}
	</Workspace>

{#snippet icon(name: string)}
	<svg data-icon={name} aria-hidden="true" width="16" height="16"></svg>
{/snippet}
</div>
