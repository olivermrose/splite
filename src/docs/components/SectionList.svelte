<script lang="ts">
	import type { Section } from "#docs/sections.ts";

	import TableOfContents from "#docs/components/TableOfContents.svelte";

	interface Props {
		class?: string;
		sections: readonly Section[];
		current?: string;
		active?: string;
		onnavigate?: () => void;
	}

	const { class: className, sections, current, active, onnavigate }: Props = $props();
</script>

<ol class={["flex flex-col", className]}>
	{#each sections as section (section.slug)}
		{const isCurrent = $derived(section.slug === current)}

		<li class={["border-b border-ink", isCurrent ? "flex min-h-0 flex-col" : "shrink-0"]}>
			<a
				class={[
					"group grid shrink-0 grid-cols-[2rem_1fr] items-start gap-x-1 px-4 py-3 transition-colors focus-visible:-outline-offset-2",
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
						"font-display text-2xl font-bold text-box-trim-both",
						!isCurrent &&
							"decoration-red decoration-2 underline-offset-2 group-hover:underline",
					]}
				>
					{section.title}
				</span>
			</a>

			{#if isCurrent}
				<TableOfContents
					class="min-h-0 overflow-y-auto overscroll-contain pt-3 pb-4"
					{section}
					{active}
					{onnavigate}
				/>
			{/if}
		</li>
	{/each}
</ol>
