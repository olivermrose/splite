<script lang="ts">
	import "../styles/app.css";

	const { children } = $props();
</script>

<div
	class="pointer-events-none fixed inset-y-0 -z-1 grid-cols-12 gap-x-6 inset-x-10 grid"
	aria-hidden="true"
>
	{#each { length: 12 }}
		<span class="border border-x-neutral-400"></span>
	{/each}
</div>

{@render children()}
