<script lang="ts">
	import {
		Dialog,
		DialogBackdrop,
		DialogClose,
		DialogContent,
		DialogTitle,
		DialogTrigger,
	} from "@ui-sdk/svelte/dialog";

	import type { Section } from "#docs/sections.ts";

	import IconExpand from "#docs/components/IconExpand.svelte";
	import SectionList from "#docs/components/SectionList.svelte";
	import TableOfContents from "#docs/components/TableOfContents.svelte";

	interface Props {
		sections: readonly Section[];
		section?: Section;
		label: string;
		active?: string;
	}

	const { sections, section, label, active }: Props = $props();

	let open = $state(false);

	const remaining = $derived(sections.filter(({ slug }) => slug !== section?.slug));

	function close() {
		open = false;
	}
</script>

{#snippet bar(label?: string)}
	<span class={["w-10 shrink-0 text-lg font-medium tabular-nums", section && "text-red"]}>
		{section?.number}
	</span>

	<span class="truncate font-display text-xl font-bold">{section?.title ?? "Contents"}</span>

	{#if label}
		<span class="mr-3 ml-auto text-sm tracking-wide uppercase">{label}</span>
	{/if}
{/snippet}

<nav
	id="mobile-nav"
	class="sticky top-0 z-10 border-b border-ink bg-bg lg:hidden"
	aria-label={label}
>
	<Dialog bind:open>
		<DialogTrigger class="flex h-14 w-full items-center gap-x-1 bg-surface px-4 text-left">
			{@render bar("Contents")}

			<IconExpand open={false} />
		</DialogTrigger>

		<DialogBackdrop
			class={[
				"fixed inset-0 bg-surface/30 backdrop-blur-md transition-opacity duration-300 ease-out",
				"data-ending-style:opacity-0 data-starting-style:opacity-0 motion-reduce:transition-none",
			]}
		/>

		<DialogContent
			class={[
				"fixed inset-x-0 top-0 max-h-dvh overflow-y-auto overscroll-contain border-b border-ink bg-surface",
				"transition-[clip-path] duration-300 ease-out motion-reduce:transition-none",
			]}
		>
			<div class="sticky top-0 z-10 flex h-14 items-center border-b border-ink bg-surface">
				<DialogTitle class="flex min-w-0 grow items-center gap-x-1 pl-4">
					{@render bar()}
				</DialogTitle>

				<DialogClose class="flex h-full items-center gap-x-3 pr-4 pl-3">
					<span class="text-sm tracking-wide uppercase">Close</span>
					<IconExpand open />
				</DialogClose>
			</div>

			<div>
				{#if section}
					<TableOfContents class="py-3" {section} {active} onnavigate={close} />
				{/if}

				<SectionList sections={remaining} onnavigate={close} />
			</div>
		</DialogContent>
	</Dialog>
</nav>

<style>
	#mobile-nav :global([data-slot="dialog-content"]) {
		clip-path: inset(0);

		&:is(:global([data-starting-style], [data-ending-style])) {
			clip-path: inset(0 0 calc(100% - 3.5rem) 0);
		}
	}
</style>
