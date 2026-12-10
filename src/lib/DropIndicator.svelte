<script lang="ts">
	import { getDock } from "./dock.svelte.js";

	interface Props {
		view: string;
	}

	let { view }: Props = $props();

	const dock = getDock();

	const hint = $derived(dock.drag.hint?.view === view ? dock.drag.hint : null);
</script>

{#if hint?.rect}
	<div
		class={dock.classes.indicator}
		aria-hidden="true"
		data-dock-indicator
		data-line={hint.rect.width <= 2 || hint.rect.height <= 2 ? "" : undefined}
		data-target={hint.target.type}
		data-side={hint.target.type === "split" ? hint.target.side : undefined}
		style:position="absolute"
		style:left="{hint.rect.x}px"
		style:top="{hint.rect.y}px"
		style:width="{hint.rect.width}px"
		style:height="{hint.rect.height}px"
		style:pointer-events="none"
	></div>
{/if}
