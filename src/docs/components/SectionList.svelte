<script lang="ts">
	import TableOfContents from "#docs/components/TableOfContents.svelte";
	import type { Section } from "#docs/sections.ts";

	interface Props {
		class?: string;
		sections: readonly Section[];
		current?: string;
		active?: string;
		onnavigate?: () => void;
	}

	const { class: className, sections, current, active, onnavigate }: Props = $props();
</script>

<ol class={className}>
	{#each sections as section (section.slug)}
		{const isCurrent = $derived(section.slug === current)}

		<li class="border-b border-ink">
			<a
				class={[
					"group grid grid-cols-[2.5rem_1fr] items-start gap-x-1 px-4 py-3 transition-colors focus-visible:-outline-offset-2",
					isCurrent && "border-b border-ink bg-red text-surface hover:bg-red-dark",
				]}
				href="./{section.slug}"
				aria-current={isCurrent ? "page" : undefined}
				onclick={onnavigate}
			>
				<span class="text-lg font-medium tabular-nums">
					{section.number}
				</span>

				<span
					class={[
						"title font-display text-3xl font-bold decoration-2 underline-offset-4 group-hover:underline",
						isCurrent ? "decoration-surface" : "decoration-red",
					]}
				>
					{section.title}
				</span>
			</a>

			{#if isCurrent}
				<TableOfContents class="pt-3 pb-4" {section} {active} {onnavigate} />
			{/if}
		</li>
	{/each}
</ol>

<style>
	.title {
		text-box-trim: trim-both cap alphabetic;
	}
</style>
