<script lang="ts">
	import type { Snippet } from "svelte";
	import { page } from "$app/state";
	import MobileNavigation from "#docs/components/MobileNavigation.svelte";
	import type { DocMetadata } from "#docs/context.ts";
	import { ScrollSpy } from "#docs/scroll-spy.svelte.ts";
	import { sections, findSection } from "#docs/sections.ts";
	import SectionList from "#docs/components/SectionList.svelte";
	import Header from "#docs/components/Header.svelte";

	interface Props extends DocMetadata {
		children?: Snippet;
	}

	const { title, description, plugin_data: plugins, children }: Props = $props();

	const spy = new ScrollSpy(() => plugins?.toc?.headings.map((heading) => heading.id) ?? []);

	const section = $derived(findSection(page.url.pathname));
</script>

<Header />

<MobileNavigation {section} active={spy.current} />

<main class="px-5 lg:grid lg:grid-cols-12 lg:gap-x-6 lg:px-0">
	<aside
		class="sticky top-0 hidden h-dvh self-start overflow-y-auto border-r border-ink lg:col-span-3 lg:block"
	>
		<nav class="flex min-h-full flex-col" aria-label="Documentation">
			<SectionList {sections} current={section?.slug} active={spy.current} />
		</nav>
	</aside>

	<div class="relative min-w-0 pt-6 pb-24 lg:col-span-9">
		<article class="prose">
			<h1 class="font-display text-5xl leading-none font-bold tracking-tight lg:text-7xl">
				{title}
			</h1>

			{#if description}
				<p class="text-xl">{description}</p>
			{/if}

			{@render children?.()}
		</article>
	</div>
</main>
