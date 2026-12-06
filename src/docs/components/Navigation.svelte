<script lang="ts">
	import type { DocMetadata } from "#docs/context.ts";

	const pages = import.meta.glob<DocMetadata>("../../routes/docs/**/+page.svx", {
		eager: true,
		import: "metadata",
		query: "?metadata",
	});

	const sections = Object.entries(pages).toSorted((a, b) => a[1].order - b[1].order);
</script>

<nav class="lg:sticky">
	<ol>
		{#each sections as [path, metadata] (path)}
			{const slug = path.split("/").at(-2) ?? ""}

			<li class="group">
				<a href="./{slug}">
					{metadata.title}
				</a>
			</li>
		{/each}
	</ol>
</nav>
