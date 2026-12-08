<script lang="ts">
	import { untrack, type Snippet } from "svelte";
	import {
		createWorkspaceController,
		normalizeWorkspaceModel,
		TabsetMaximizeButton,
		Workspace,
		type TabNode,
		type WorkspaceModelInput,
	} from "#lib";
	import { sections } from "#docs/sections.ts";
	import { MediaQuery } from "svelte/reactivity";

	const managers = ["pnpm", "npm", "yarn", "bun"];

	const tabSnippets: Record<string, Snippet> = {
		splite: spliteTab,
		model: modelTab,
		docs: docsTab,
	};

	const lg = new MediaQuery("(width >= 64rem)");
	const workspace = createWorkspaceController();

	let copied = $state<string>();
	let model = $state.raw(normalizeWorkspaceModel(defaultLayout())!);

	const json = $derived(
		JSON.stringify(
			model,
			(_, value) => (typeof value === "number" ? Math.round(value * 100) / 100 : value),
			2,
		),
	);

	$effect(() => {
		void lg.current;

		untrack(() => workspace.setModel(defaultLayout()));
	});

	function tab(id: string, title: string): TabNode<null> {
		return {
			id,
			title,
			data: null,
			disableClose: true,
		};
	}

	function defaultLayout(): WorkspaceModelInput {
		if (!lg.current) {
			return {
				version: 1,
				root: {
					type: "split",
					id: "root",
					orientation: "vertical",
					children: [
						{
							type: "tabset",
							id: "top",
							size: 50,
							tabs: [tab("splite", "splite"), tab("model", "Model")],
						},
						{
							type: "tabset",
							id: "bottom",
							size: 50,
							tabs: [tab("docs", "Docs")],
						},
					],
				},
			};
		}

		return {
			version: 1,
			root: {
				type: "split",
				id: "root",
				orientation: "horizontal",
				children: [
					{
						type: "tabset",
						id: "left",
						size: 56,
						tabs: [tab("splite", "splite")],
					},
					{
						type: "split",
						id: "right",
						orientation: "vertical",
						size: 44,
						children: [
							{
								type: "tabset",
								id: "model-ts",
								size: 44,
								tabs: [tab("model", "Model")],
							},
							{
								type: "tabset",
								id: "install-ts",
								size: 24,
								tabs: managers.map((m) => tab(`install-${m}`, m)),
							},
							{
								type: "tabset",
								id: "docs-ts",
								size: 32,
								tabs: [tab("docs", "Docs")],
							},
						],
					},
				],
			},
		};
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
					onclick={() => workspace.setModel(defaultLayout())}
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

{#snippet modelTab()}
	<div class="flex h-full flex-col">
		<p class="border-b border-grid px-6 py-2 text-sm">
			Drag a tab or a separator between panes and watch the page's layout model change.
		</p>

		<pre class="flex-1 overflow-auto px-6 py-3 text-sm">{json}</pre>
	</div>
{/snippet}

{#snippet installTab(manager: string)}
	{const command = `${manager} install splite`}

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

{#snippet docsTab()}
	<div class="flex h-full flex-col gap-4 overflow-auto p-6">
		<ol class="grid gap-x-6 sm:grid-cols-2">
			{#each sections as section, i (section.slug)}
				<li>
					<a
						class={[
							"group flex gap-3 border-b border-grid py-2 text-lg",
							i === 0 && "pt-0",
							i === 1 && "sm:pt-0",
						]}
						href="/docs/{section.slug}"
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
	<Workspace controller={workspace} serverRenderTabContent style="height: 100vh;" bind:model>
		{#snippet content(tab)}
			{#if tabSnippets[tab.id]}
				{@render tabSnippets[tab.id]()}
			{:else}
				{@render installTab(tab.title!)}
			{/if}
		{/snippet}

		{#snippet toolbar()}
			<TabsetMaximizeButton>
				<svg width="12" height="12" viewBox="0 0 12 12" aria-hidden="true">
					<path
						d="M1 4.5V1h3.5M11 7.5V11H7.5M7.5 1H11v3.5M4.5 11H1V7.5"
						fill="none"
						stroke="currentColor"
						stroke-width="1.5"
					/>
				</svg>
			</TabsetMaximizeButton>
		{/snippet}
	</Workspace>
</main>

<style>
	main :global {
		[data-tabset-header] {
			min-height: 2.5rem;
		}

		[data-tabset-id="left"],
		[data-tabset-id="top"] {
			background: var(--color-red);
			color: var(--color-surface);

			[data-tabset-header] {
				border-bottom-color: color-mix(in srgb, var(--color-surface) 45%, transparent);
			}

			[data-slot="workspace-tab"] {
				border-right-color: color-mix(in srgb, var(--color-surface) 45%, transparent);
			}

			[data-slot="workspace-tab"]::before,
			[data-tabset-active] [data-slot="workspace-tab"]::before {
				border-color: var(--color-surface);
			}

			[data-slot="workspace-tab"][data-tab-selected]::before {
				background-color: var(--color-surface);
				border-color: var(--color-surface);
			}

			[data-tabset-maximize] {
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
