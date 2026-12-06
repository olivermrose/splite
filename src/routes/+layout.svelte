<script lang="ts">
	import "../styles/app.css";
	import { onNavigate } from "$app/navigation";

	const { children } = $props();

	onNavigate((navigation) => {
		return new Promise((resolve) => {
			document.startViewTransition(async () => {
				resolve();
				await navigation.complete;
			});
		});
	});
</script>

<div
	class="pointer-events-none fixed inset-x-10 inset-y-0 -z-1 grid grid-cols-12 gap-x-6"
	aria-hidden="true"
>
	{#each { length: 12 }}
		<span class="border border-x-neutral-400"></span>
	{/each}
</div>

{@render children()}
