<script lang="ts">
	import type { DocMetadata } from "#docs/context.ts";
	import { page } from "$app/state";

	const pages = import.meta.glob<DocMetadata>("../../routes/docs/**/+page.svx", {
		eager: true,
		import: "metadata",
		query: "?metadata",
	});

	const sections = Object.entries(pages).toSorted((a, b) => a[1].order - b[1].order);

	const current = $derived.by(() => {
		return sections.find(
			([path, _]) => path.split("/").at(-2) === page.url.pathname.split("/")[2],
		)?.[1];
	});

	function getPosition(order: number) {
		if (!current) return "before";
		if (order === current.order) return "current";
		if (order < current.order) return "after";

		return "before";
	}
</script>

<nav class="lg:sticky">
	<ol
		class="relative before:absolute before:inset-y-5.5 before:left-2.75 before:w-0.5 before:bg-black"
	>
		{#each sections as [path, metadata] (path)}
			{const slug = path.split("/").at(-2) ?? ""}
			{const position = getPosition(metadata.order)}

			<li class="group">
				<a
					class="grid min-h-11 grid-cols-[1.5rem_1.75rem_1fr] items-center gap-x-3 focus-visible:outline-offset-0"
					href="./{slug}"
					aria-current={position === "current" ? "page" : undefined}
				>
					<span
						class={[
							"marker relative grid size-6 place-items-center",
							"group-hover:not-data-[position=current]:after:scale-120",
						]}
						aria-hidden="true"
						data-position={position}
					>
					</span>

					<span class="tabular-nums">0{(metadata.order + 10).toString()[0]}</span>

					<span
						class={[
							"decoration-orange-600 decoration-1 group-hover:underline",
							position === "current" && "font-bold",
						]}
					>
						{metadata.title}
					</span>
				</a>
			</li>
		{/each}
	</ol>
</nav>

<style>
	.marker {
		&::after {
			content: "";
			width: 10px;
			height: 10px;
			background-color: white;
			border: 2px solid black;
			transition:
				scale 200ms ease-out,
				background-color 200ms ease-out;
		}

		&[data-position="before"]::after {
			border-radius: 9999px;
		}

		&[data-position="current"]::after {
			width: 20px;
			height: 20px;
			border: 0;
			background-color: black;
			box-shadow: inset 0 -0.25rem 0 var(--color-orange-600);
			view-transition-name: nav-marker;
		}
	}
</style>
