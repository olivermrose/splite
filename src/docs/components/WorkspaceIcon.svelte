<script lang="ts">
	import type { WorkspaceIcon } from "#lib";

	interface Props {
		name: WorkspaceIcon;
	}

	const { name }: Props = $props();
</script>

<svg
	width={name === "close" ? 10 : 12}
	height={name === "close" ? 10 : 12}
	viewBox="0 0 12 12"
	fill="none"
	stroke="currentColor"
	stroke-width="1.5"
	aria-hidden="true"
>
	{#if name === "close"}
		<path d="M1.5 1.5l9 9M10.5 1.5l-9 9" stroke-width="1.8" />
	{:else if name === "collapse"}
		<path d="M2 4l4 4 4-4" />
	{:else if name === "expand"}
		<path d="M4 2l4 4-4 4" />
	{:else if name === "maximize"}
		<path d="M1 4.5V1h3.5M11 7.5V11H7.5M7.5 1H11v3.5M4.5 11H1V7.5" />
	{:else if name === "restore"}
		<path d="M4.5 1v3.5H1M7.5 11V7.5H11M11 4.5H7.5V1M1 7.5h3.5V11" />
	{:else if name === "more"}
		<path d="M2 6h.01M6 6h.01M10 6h.01" stroke-width="2.25" stroke-linecap="round" />
	{:else if name === "dock"}
		<path d="M1.5 1.5h9v9h-9zM1.5 7.5h9" />
	{:else if name === "grip"}
		<path
			d="M4 2.5h.01M8 2.5h.01M4 6h.01M8 6h.01M4 9.5h.01M8 9.5h.01"
			stroke-width="2"
			stroke-linecap="round"
		/>
	{/if}
</svg>
