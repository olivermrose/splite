<script lang="ts">
	import { page } from "$app/state";

	import { collections } from "#docs/sections.ts";

	const links = $derived([
		{
			label: "Docs",
			href: `/docs/${collections.docs[0]?.slug ?? ""}`,
			active: page.url.pathname.startsWith("/docs"),
		},
		{
			label: "Reference",
			href: `/api/${collections.api[0]?.slug ?? ""}`,
			active: page.url.pathname.startsWith("/api"),
		},
		{
			label: "GitHub",
			href: "https://github.com/olivermrose/splite",
		},
	]);
</script>

<header class="border-b border-ink lg:grid lg:h-16 lg:grid-cols-24 lg:gap-x-gutter">
	<a
		class={[
			"flex h-12 items-center border-b border-ink px-4 font-display text-2xl font-bold transition-colors focus-visible:-outline-offset-2",
			"hover:bg-red hover:text-surface",
			"lg:col-span-6 lg:h-auto lg:border-r lg:border-b-0",
		]}
		href="/"
	>
		splite
	</a>

	<nav class="lg:col-span-18 lg:grid lg:grid-cols-subgrid" aria-label="Site">
		<ul class="grid h-10 grid-cols-3 lg:col-span-18 lg:h-full lg:grid-cols-subgrid">
			{#each links as link (link.label)}
				{const external = link.href.startsWith("http")}

				<li class="border-r border-ink last:border-r-0 lg:col-span-6 lg:-ml-gutter">
					<a
						class={[
							"flex h-full items-center justify-between gap-x-2 px-4 text-sm font-medium tracking-wide uppercase transition-colors focus-visible:-outline-offset-2",
							"hover:bg-red hover:text-surface",
							link.active && "bg-red text-surface hover:bg-red-dark",
						]}
						href={link.href}
						target={external ? "_blank" : undefined}
						rel={external ? "noopener noreferrer" : undefined}
						aria-current={link.active ? "true" : undefined}
					>
						<span class="truncate">{link.label}</span>

						{#if external}
							<svg
								class="size-6"
								xmlns="http://www.w3.org/2000/svg"
								width="32"
								height="32"
								viewBox="0 0 24 24"
							>
								<path
									fill="currentColor"
									d="M6.4 18L5 16.6L14.6 7H6V5h12v12h-2V8.4z"
								/>
							</svg>
						{/if}
					</a>
				</li>
			{/each}
		</ul>
	</nav>
</header>
