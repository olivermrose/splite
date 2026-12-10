<script lang="ts">
	import type { WorkspaceLayout } from "#lib";

	import { ToolbarButton, Workspace } from "#lib";

	interface Props {
		layout: WorkspaceLayout;
		defaults?: boolean;
	}

	let { layout = $bindable(), defaults: keepDefaults = false }: Props = $props();
</script>

<div style:width="1000px" style:height="600px" style:display="flex">
	<Workspace style="flex: 1" bind:layout>
		{#snippet content(tab)}
			<p>{tab.title}</p>
		{/snippet}

		{#snippet toolbar(group, defaults)}
			{#if group.canMaximize}
				<ToolbarButton
					aria-label={`Big ${group.label}`}
					aria-pressed={group.maximized}
					onclick={(event) => group.toggleMaximized(event)}
				>
					Big
				</ToolbarButton>
			{/if}

			<ToolbarButton
				aria-label={`Menu for ${group.label}`}
				onclick={(event) => group.openMenu(event.currentTarget)}
			>
				Menu
			</ToolbarButton>

			{#if keepDefaults}
				{@render defaults()}
			{/if}
		{/snippet}
	</Workspace>
</div>
