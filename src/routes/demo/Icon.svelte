<script lang="ts">
	import type { WorkspaceIcon } from "#lib";

	interface Props {
		name: WorkspaceIcon | "chevron" | "file";
		size?: number;
	}

	let { name, size = 16 }: Props = $props();
</script>

<svg
	class="icon"
	viewBox="0 0 16 16"
	width={size}
	height={size}
	fill="none"
	stroke="currentColor"
	stroke-linecap="round"
	stroke-linejoin="round"
	aria-hidden="true"
>
	{#if name === "close"}
		<path d="M4 4l8 8M12 4l-8 8" stroke-width="1.6" />
	{:else if name === "collapse"}
		<path d="M4 6l4 4 4-4" stroke-width="1.6" />
	{:else if name === "expand" || name === "chevron"}
		<path d="M6 4l4 4-4 4" stroke-width="1.6" />
	{:else if name === "maximize"}
		<path
			d="M2.75 6.25v-3.5h3.5M9.75 2.75h3.5v3.5M13.25 9.75v3.5h-3.5M6.25 13.25h-3.5v-3.5"
			stroke-width="1.5"
		/>
	{:else if name === "restore"}
		<path
			d="M6.25 2.75v3.5h-3.5M13.25 6.25h-3.5v-3.5M9.75 13.25v-3.5h3.5M2.75 9.75h3.5v3.5"
			stroke-width="1.5"
		/>
	{:else if name === "more"}
		<g fill="currentColor" stroke="none">
			<circle cx="3.5" cy="8" r="1.3" />
			<circle cx="8" cy="8" r="1.3" />
			<circle cx="12.5" cy="8" r="1.3" />
		</g>
	{:else if name === "dock"}
		<g stroke-width="1.4" stroke-linecap="butt" stroke-linejoin="miter">
			<rect x="2.5" y="2.5" width="11" height="11" rx="1.5" />
			<path d="M9 2.5v11" />
		</g>
	{:else if name === "grip"}
		<g fill="currentColor" stroke="none">
			{#each [4, 8, 12] as cy (cy)}
				<circle cx="6" {cy} r="1.1" />
				<circle cx="10" {cy} r="1.1" />
			{/each}
		</g>
	{:else if name === "file"}
		<g stroke-width="1.3">
			<path d="M4.5 1.75h4.75l3 3v9.5h-7.75z" />
			<path d="M6.5 8.5h4M6.5 11h4" />
		</g>
	{/if}
</svg>
