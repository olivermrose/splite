<script lang="ts">
	import {
		Tree,
		TreeGroup,
		TreeItem,
		TreeItemIndicator,
		TreeItemLabel,
		treeFromPaths,
	} from "@ui-sdk/svelte/tree";
	import type { TreeItemData } from "@ui-sdk/svelte/tree";

	import type { Files } from "./files.svelte.js";

	interface Props {
		files: Files;
		current: string | null;
		onopen: (path: string) => void;
	}

	let { files, current, onopen }: Props = $props();

	const items = $derived(treeFromPaths(files.paths));
</script>

{#snippet rows(nodes: TreeItemData[])}
	{#each nodes as item (item.value)}
		<TreeItem class="explorer-item" value={item.value} branch={!!item.children}>
			<TreeItemLabel class="explorer-row">
				{#if item.children}
					<TreeItemIndicator class="explorer-chevron" />
				{:else}
					<span class="explorer-file" aria-hidden="true"></span>
				{/if}

				<span class="explorer-name">{item.label}</span>
			</TreeItemLabel>

			{#if item.children}
				<TreeGroup>
					{@render rows(item.children)}
				</TreeGroup>
			{/if}
		</TreeItem>
	{/each}
{/snippet}

<div class="explorer">
	<Tree
		class="explorer-tree"
		{items}
		value={current}
		defaultExpanded={["docs", "notes"]}
		onValueChange={(value, details) => {
			if (value && files.has(value)) {
				onopen(value);
			} else {
				details.cancel();
			}
		}}
		aria-label="Files"
	>
		{@render rows(items)}
	</Tree>
</div>
