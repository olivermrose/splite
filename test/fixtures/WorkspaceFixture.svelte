<script lang="ts">
	import type {
		DockTab,
		TabContextMenuDetails,
		WorkspaceClasses,
		WorkspaceController,
		WorkspaceLayout,
	} from "#lib";

	import { Workspace } from "#lib";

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
		classes?: WorkspaceClasses;
		menu?: boolean;
		onTabContextMenu?: (tab: DockTab, details: TabContextMenuDetails) => void;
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
		classes,
		menu = true,
		onTabContextMenu,
	}: Props = $props();
</script>

<div data-testid="frame" style:width="{width}px" style:height="{height}px" style:display="flex">
	<Workspace
		{classes}
		{menu}
		{onTabContextMenu}
		{controller}
		icon={icons ? icon : undefined}
		{onExternalDrop}
		onLayoutChange={(_next, details) => log.push(`change:${details.reason}`)}
		onLayoutCommit={(_next, details) => log.push(`commit:${details.reason}`)}
		style="flex: 1"
		bind:layout
	>
		{#snippet content(tab)}
			<Note id={tab.id} {mounts} />
		{/snippet}
	</Workspace>

	{#snippet icon(name: string)}
		<svg data-icon={name} aria-hidden="true" width="16" height="16"></svg>
	{/snippet}
</div>
