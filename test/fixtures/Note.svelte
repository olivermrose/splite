<script lang="ts">
	import { onDestroy, onMount } from "svelte";

	interface Props {
		id: string;
		mounts: Record<string, number>;
	}

	let { id, mounts }: Props = $props();

	onMount(() => {
		mounts[id] = (mounts[id] ?? 0) + 1;
	});

	onDestroy(() => {
		mounts[id] = (mounts[id] ?? 0) - 1;
	});
</script>

<label>
	{id} notes
	<input aria-label={`${id} notes`} data-testid={`input-${id}`} />
</label>

<div data-testid={`fill-${id}`} style:height="100%"></div>

<iframe title={`${id} frame`} data-testid={`frame-${id}`} srcdoc="<p>frame</p>"></iframe>
