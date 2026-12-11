<script lang="ts">
	import type { Snippet } from "svelte";
	import { untrack } from "svelte";
	import { MediaQuery } from "svelte/reactivity";

	import type { Collection } from "#docs/sections.ts";
	import type { DockTab, WorkspaceLayout } from "#lib";

	import WorkspaceIcon from "#docs/components/WorkspaceIcon.svelte";
	import { collections } from "#docs/sections.ts";
	import { createLayout, split, stack, ToolbarToggle, Workspace } from "#lib";

	const managers = ["pnpm", "npm", "yarn", "bun"];

	const tabSnippets: Record<string, Snippet> = {
		splite: spliteTab,
		layout: layoutTab,
	};

	const collectionTabs: Collection[] = ["docs", "api"];

	const lg = new MediaQuery("(width >= 64rem)");

	let copied = $state<string>();
	// Starts narrow to match the server render; the effect below switches once hydrated.
	let layout = $state.raw<WorkspaceLayout>(defaultLayout(false));

	const json = $derived(
		JSON.stringify(
			layout,
			(_, value) => (typeof value === "number" ? Math.round(value * 100) / 100 : value),
			2,
		),
	);

	$effect(() => {
		void lg.current;

		untrack(() => {
			layout = defaultLayout();
		});
	});

	function tab(id: string, title: string): DockTab {
		return { id, title, closable: false };
	}

	function defaultLayout(wide = lg.current): WorkspaceLayout {
		const installs = managers.map((manager) => tab(`install-${manager}`, manager));
		const tabs = [
			tab("splite", "splite"),
			tab("layout", "Layout"),
			...installs,
			tab("docs", "Docs"),
			tab("api", "API"),
		];

		if (!wide) {
			return createLayout({
				tabs,
				root: split(
					"vertical",
					[
						stack(["splite", "layout"], { id: "top" }),
						stack(collectionTabs, { id: "bottom" }),
					],
					[50, 50],
					"root",
				),
			});
		}

		return createLayout({
			tabs,
			root: split(
				"horizontal",
				[
					stack(["splite"], { id: "left" }),
					split(
						"vertical",
						[
							stack(["layout"], { id: "layout-group" }),
							stack(
								installs.map(({ id }) => id),
								{ id: "install-group" },
							),
							stack(collectionTabs, { id: "docs-group" }),
						],
						[44, 24, 32],
						"right",
					),
				],
				[56, 44],
				"root",
			),
		});
	}

	async function copy(command: string) {
		await navigator.clipboard.writeText(command);

		copied = command;
		setTimeout(() => copied === command && (copied = undefined), 1600);
	}
</script>

{#snippet spliteTab()}
	<div class="@container flex h-full flex-col justify-end gap-6 p-6 md:p-10">
		<h1 class="splite-title mt-auto font-display leading-tight font-bold">splite</h1>

		<div class="flex flex-wrap items-end justify-between gap-x-6 gap-y-4 text-sm">
			<p class="max-w-lg text-xl md:text-2xl">
				Build complex layouts with a headless, accessible, and controllable workspace.
			</p>

			<div class="flex gap-5 font-medium">
				<button
					class="underline-offset-2 hover:underline"
					type="button"
					onclick={() => (layout = defaultLayout())}
				>
					Reset layout
				</button>

				<a
					class="underline-offset-2 hover:underline"
					href="https://github.com/olivermrose/splite"
				>
					GitHub
				</a>
			</div>
		</div>
	</div>
{/snippet}

{#snippet layoutTab()}
	<div class="flex h-full flex-col">
		<p class="border-b border-grid px-6 py-2 text-sm">
			Drag a tab or a separator between groups and watch the layout of this page change.
		</p>

		<pre class="flex-1 overflow-auto px-6 py-3 text-sm">{json}</pre>
	</div>
{/snippet}

{#snippet installTab(manager: string)}
	{const command = `${manager} install svelte-splite`}

	<div class="flex h-full flex-col justify-center gap-3 overflow-auto px-6">
		<div class="flex items-center justify-between gap-4 border-t-2 border-b border-ink py-3">
			<code class="truncate text-2xl">{command}</code>

			<button
				class="text-control flex-none py-1 font-medium uppercase hover:underline hover:decoration-red"
				type="button"
				onclick={() => copy(command)}
			>
				{copied === command ? "Copied" : "Copy"}
			</button>
		</div>

		<span class="sr-only" aria-live="polite">
			{copied === command ? "Copied to clipboard" : ""}
		</span>
	</div>
{/snippet}

{#snippet collectionTab(collection: Collection)}
	<div class="flex h-full flex-col gap-4 overflow-auto p-6">
		<ol class="grid gap-x-6 sm:grid-cols-2">
			{#each collections[collection] as section, i (section.slug)}
				<li>
					<a
						class={[
							"group flex gap-3 border-b border-grid py-2 text-lg",
							i === 0 && "pt-0",
							i === 1 && "sm:pt-0",
						]}
						href="/{collection}/{section.slug}"
					>
						<span class="tabular-nums">{section.number}</span>
						<span class="decoration-red group-hover:underline">{section.title}</span>
					</a>
				</li>
			{/each}
		</ol>
	</div>
{/snippet}

<main class="demo">
	<Workspace bind:layout headerSize={40} menu={false} style="height: 100vh;">
		{#snippet content(tab)}
			{#if tabSnippets[tab.id]}
				{@render tabSnippets[tab.id]()}
			{:else if collectionTabs.includes(tab.id as Collection)}
				{@render collectionTab(tab.id as Collection)}
			{:else}
				{@render installTab(tab.title)}
			{/if}
		{/snippet}

		{#snippet icon(name)}
			<WorkspaceIcon {name} />
		{/snippet}

		{#snippet toolbar(group)}
			{#if group.canMaximize}
				<ToolbarToggle
					pressed={group.maximized}
					aria-label="Maximize {group.label}"
					data-action="maximize"
					onPressedChange={(_pressed, details) => {
						if (!group.toggleMaximized(details.event)) {
							details.cancel();
						}
					}}
				>
					<WorkspaceIcon name={group.maximized ? "restore" : "maximize"} />
				</ToolbarToggle>
			{/if}
		{/snippet}
	</Workspace>
</main>

<style>
	main :global {
		[data-dock-stack="left"],
		[data-dock-stack="top"] {
			background: var(--color-red);
			color: var(--color-surface);

			[data-dock-header] {
				border-bottom-color: color-mix(in srgb, var(--color-surface) 45%, transparent);
			}

			[data-dock-tab] {
				border-right-color: color-mix(in srgb, var(--color-surface) 45%, transparent);
			}

			[data-dock-tab]::before {
				border-color: var(--color-surface);
			}

			[data-dock-tab][aria-selected="true"]::before {
				background-color: var(--color-surface);
				border-color: var(--color-surface);
			}

			[data-action] {
				color: var(--color-surface);

				&:hover {
					background: color-mix(in srgb, var(--color-surface) 18%, transparent);
				}
			}

			:focus-visible {
				outline-color: var(--color-surface);
			}

			::selection {
				background: var(--color-surface);
				color: var(--color-red);
			}
		}
	}

	.splite-title {
		@supports (text-fit: grow) {
			text-fit: grow;
		}

		@supports not (text-fit: grow) {
			font-size: 37.5cqw;
		}
	}
</style>
