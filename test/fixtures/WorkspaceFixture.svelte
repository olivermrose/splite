<script lang="ts">
	import type { ComponentProps } from "svelte";
	import TabsetCollapseButton from "#lib/workspace/TabsetCollapseButton.svelte";
	import TabsetMaximizeButton from "#lib/workspace/TabsetMaximizeButton.svelte";
	import Workspace from "#lib/workspace/Workspace.svelte";
	import Probe from "./Probe.svelte";
	import type { WorkspaceModelInput } from "#lib/workspace/model/index.ts";

	const defaultModel: WorkspaceModelInput = {
		version: 1,
		root: {
			type: "split",
			id: "main",
			orientation: "horizontal",
			children: [
				{
					type: "tabset",
					id: "left",
					size: 30,
					collapsible: true,
					tabs: [
						{ id: "files", title: "Files", data: null },
						{ id: "search", title: "Search", data: null },
					],
				},
				{
					type: "tabset",
					id: "right",
					size: 70,
					tabs: [
						{ id: "editor", title: "Editor", data: null },
						{ id: "notes", title: "Notes", data: null },
						{ id: "pinned", title: "Pinned", data: null, disableClose: true },
					],
				},
			],
		},
	};

	let {
		workspace = {},
		onProbe,
		dir,
	}: {
		workspace?: Partial<ComponentProps<typeof Workspace>>;
		onProbe?: (probe: Record<string, unknown>) => void;
		dir?: "ltr" | "rtl";
	} = $props();
</script>

<div {dir} style="height: 400px; width: 800px">
	<Workspace
		id="ws"
		aria-label="Editor workspace"
		style="height: 100%"
		defaultModel={workspace.model ? undefined : defaultModel}
		{...workspace}
	>
		{#snippet content(tab)}
			<p>Content of {tab.title}</p>
			<input aria-label={`${tab.title} draft`} />
			{#if onProbe}<Probe {onProbe} />{/if}
		{/snippet}
		{#snippet toolbar()}
			<TabsetCollapseButton />
			<TabsetMaximizeButton />
		{/snippet}
	</Workspace>
</div>
