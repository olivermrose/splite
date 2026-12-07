<script lang="ts" module>
	export * as directives from "#docs/markdown/directives.ts";
</script>

<script lang="ts">
	import type { Snippet } from "svelte";
	import { page } from "$app/state";
	import Header from "#docs/components/Header.svelte";
	import MobileNavigation from "#docs/components/MobileNavigation.svelte";
	import SectionList from "#docs/components/SectionList.svelte";
	import type { DocMetadata } from "#docs/context.ts";
	import { ScrollSpy } from "#docs/scroll-spy.svelte.ts";
	import { sections, findSection } from "#docs/sections.ts";

	interface Props extends DocMetadata {
		children?: Snippet;
	}

	const { title, description, plugin_data: plugins, children }: Props = $props();

	const spy = new ScrollSpy(() => plugins?.toc?.headings.map((heading) => heading.id) ?? []);

	const section = $derived(findSection(page.url.pathname));
</script>

<svelte:head>
	<title>{title} - splite</title>

	<meta property="og:title" content={title} />
	<meta property="og:type" content="website" />
	<!-- TODO: og:url -->

	{#if description}
		<meta name="description" content={description} />
		<meta property="og:description" content={description} />
	{/if}
</svelte:head>

<Header />

<MobileNavigation {section} active={spy.current} />

<main class="px-5 lg:grid lg:grid-cols-24 lg:gap-x-gutter lg:px-0">
	<aside
		class="sticky top-0 hidden h-dvh self-start overflow-y-auto border-r border-ink lg:col-span-6 lg:block"
	>
		<nav class="flex min-h-full flex-col" aria-label="Documentation">
			<SectionList {sections} current={section?.slug} active={spy.current} />
		</nav>
	</aside>

	<div class="relative isolate min-w-0 pt-6 pb-24 lg:col-span-18 lg:grid lg:grid-cols-subgrid">
		<div
			class="pointer-events-none absolute inset-0 -z-1 hidden grid-cols-18 gap-x-gutter lg:grid"
			aria-hidden="true"
		>
			<span class="col-span-12 border-x border-grid"></span>
			<span class="col-span-5 border-x border-grid"></span>
		</div>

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
