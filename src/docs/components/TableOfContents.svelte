<script lang="ts">
	import type { Section } from "#docs/sections.ts";

	interface Props {
		section: Section;
		active?: string;
		class?: string;
		onnavigate?: () => void;
	}

	const { section, active, class: className, onnavigate }: Props = $props();

	const activeIndex = $derived(section.headings.findIndex((heading) => heading.id === active));
	const prefix = $derived(Number(section.number));
</script>

<ol class={className} aria-label="{section.title} contents">
	{#each section.headings as heading, i (heading.id)}
		{const isActive = $derived(i === activeIndex)}

		<li>
			<a
				class="group grid grid-cols-[2.5rem_1fr] items-baseline gap-x-1 px-4 py-1.5"
				href="./{section.slug}#{heading.id}"
				aria-current={isActive ? "location" : undefined}
				onclick={onnavigate}
			>
				<span class={["tabular-nums", isActive && "text-red"]}>
					{prefix}.{i + 1}
				</span>

				<span
					class={[
						"decoration-red decoration-1 underline-offset-2 group-hover:underline",
						isActive && "font-bold",
					]}
				>
					{heading.text}
				</span>
			</a>
		</li>
	{/each}
</ol>
