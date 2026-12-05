<script lang="ts">
	import SplitView from "./SplitView.svelte";
	import TabsetView from "./TabsetView.svelte";
	import type { SplitNode, WorkspaceNode } from "./model/index";

	interface Props {
		node: WorkspaceNode;
		parent: SplitNode | undefined;
	}

	let { node, parent }: Props = $props();
</script>

{#if node.type === "split"}
	<SplitView split={node} />
{:else}
	<TabsetView tabset={node} {parent} />
{/if}
