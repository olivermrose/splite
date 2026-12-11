<script lang="ts" module>
	export * as directives from "#docs/markdown/directives.ts";
</script>

<script lang="ts">
	import type { Snippet } from "svelte";

	import { page } from "$app/state";

	import type { DocMetadata } from "#docs/context.ts";
	import type { Section } from "#docs/sections.ts";

	import Header from "#docs/components/Header.svelte";
	import IconArrow from "#docs/components/IconArrow.svelte";
	import MobileNavigation from "#docs/components/MobileNavigation.svelte";
	import SectionList from "#docs/components/SectionList.svelte";
	import { ScrollSpy } from "#docs/scroll-spy.svelte.ts";
	import { collections, collectionOf, findSection } from "#docs/sections.ts";

	interface Props extends DocMetadata {
		children?: Snippet;
	}

	const { title, description, plugin_data: plugins, children }: Props = $props();

	const spy = new ScrollSpy(() => plugins?.toc?.headings.map((heading) => heading.id) ?? []);

	const collection = $derived(collectionOf(page.url.pathname));
	const sections = $derived(collections[collection]);
	const navLabel = $derived(collection === "api" ? "Reference" : "Documentation");

	const section = $derived(findSection(page.url.pathname));
	const index = $derived(section ? sections.indexOf(section) : -1);
	const previous = $derived(index > 0 ? sections[index - 1] : undefined);
	const next = $derived(index >= 0 ? sections[index + 1] : undefined);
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

{#snippet pager(rel: "prev" | "next", section: Section)}
	{const label = rel === "prev" ? "Previous" : "Next"}
	{const direction = rel === "prev" ? "left" : "right"}

	<a
		class={[
			"group flex flex-col gap-y-2 p-4 focus-visible:-outline-offset-2",
			rel === "next" &&
				"items-end border-t border-ink text-right first:border-t-0 sm:col-start-2 sm:border-t-0",
		]}
		href="./{section.slug}"
		{rel}
	>
		<span class="inline-flex items-center gap-x-2 text-sm font-medium uppercase">
			<IconArrow class={["size-5", rel === "next" && "order-1"]} {direction} />
			{label}
		</span>

		<span class="flex items-start gap-x-3 font-display text-2xl font-bold">
			<span class="text-base text-red tabular-nums">
				{section.number}
			</span>

			<span
				class="decoration-red underline-offset-2 text-box-trim-both group-hover:underline"
			>
				{section.title}
			</span>
		</span>
	</a>
{/snippet}

<Header />

<MobileNavigation {sections} {section} label={navLabel} active={spy.current} />

<main class="px-5 lg:grid lg:grid-cols-24 lg:gap-x-gutter lg:px-0">
	<aside
		class="sticky top-0 hidden h-dvh self-start overflow-y-auto border-r border-ink lg:col-span-6 lg:block"
	>
		<nav class="flex h-full flex-col" aria-label={navLabel}>
			<SectionList class="min-h-0" {sections} current={section?.slug} active={spy.current} />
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

		{#if previous || next}
			<nav
				class="mt-16 grid grid-cols-1 border-t-2 border-ink sm:grid-cols-2 lg:col-span-12 lg:mt-20"
				aria-label="Previous and next"
			>
				{#if previous}
					{@render pager("prev", previous)}
				{/if}

				{#if next}
					{@render pager("next", next)}
				{/if}
			</nav>
		{/if}
	</div>
</main>
