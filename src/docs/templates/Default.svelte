<script lang="ts">
	import type { Snippet } from "svelte";
	import Navigation from "#docs/components/Navigation.svelte";
	import type { DocMetadata } from "#docs/context.ts";

	interface Props extends DocMetadata {
		children: Snippet;
	}

	const { title, description, plugin_data: plugins, children }: Props = $props();
</script>

<main class="inset-x-10 lg:grid lg:grid-cols-12 lg:gap-x-6">
	<aside
		class="hidden border-b border-black py-6 lg:col-[1/3] lg:block lg:border-b-0 lg:pt-10 lg:pb-0"
	>
		<Navigation />
	</aside>

	<div class="min-w-0 lg:col-[3/13]">
		<article>
			<header>
				<h1 class="font-display font-bold">{title}</h1>
			</header>

			{#if description}
				<p>{description}</p>
			{/if}

			{@render children()}
		</article>
	</div>
</main>
