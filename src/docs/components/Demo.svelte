<script lang="ts">
	import type { HTMLAttributes } from "svelte/elements";
	import {
		normalizeWorkspaceModel,
		TabCloseButton,
		TabsetCollapseButton,
		TabsetMaximizeButton,
		Workspace,
		type WorkspaceModel,
		type WorkspaceModelInput,
	} from "#lib/index.ts";

	interface Props {
		showModel?: boolean;
		label?: string;
	}

	const { showModel = false, label = "Example workspace" }: Props = $props();

	const lines: Record<string, { text: string; code?: boolean }> = {
		files: {
			text: "src/routes, src/lib, static",
			code: true,
		},
		search: {
			text: "No results yet.",
		},
		app: {
			text: "<Workspace bind:model />",
			code: true,
		},
		model: {
			text: "export interface WorkspaceModel {}",
			code: true,
		},
		notes: {
			text: "Drag a tab by its title. Drop it on a tab list, a panel edge, or the workspace edge.",
		},
	};

	const input: WorkspaceModelInput = {
		version: 1,
		root: {
			type: "split",
			id: "main",
			orientation: "horizontal",
			children: [
				{
					type: "tabset",
					id: "side",
					size: 20,
					collapsible: true,
					tabs: [{ id: "files", title: "Files", data: null }],
				},
				{
					type: "split",
					id: "work",
					orientation: "vertical",
					size: 80,
					children: [
						{
							type: "tabset",
							id: "editor",
							size: 60,
							tabs: [
								{ id: "app", title: "App.svelte", data: null },
								{ id: "model", title: "model.ts", data: null },
							],
						},
						{
							type: "tabset",
							id: "bottom",
							size: 40,
							collapsible: true,
							tabs: [{ id: "notes", title: "Notes", data: null }],
						},
					],
				},
			],
		},
	};

	const panel = "h-full overflow-auto px-4.5 py-4";
	const panelLine = "mt-2 max-w-sm leading-normal text-ink-2";

	let model = $state.raw<WorkspaceModel>(normalizeWorkspaceModel(input)!);

	const json = $derived(
		JSON.stringify(
			model,
			(_key, value) => (typeof value === "number" ? Math.round(value * 100) / 100 : value),
			2,
		),
	);

	function reset() {
		model = normalizeWorkspaceModel(input)!;
	}
</script>

<figure
	class="mt-8 border-t-2 border-ink font-sans lg:col-(--wide-column) lg:grid lg:grid-cols-subgrid"
>
	<div
		class="flex min-h-9 items-stretch justify-between text-sm font-medium tracking-wide uppercase lg:col-span-full"
	>
		<span class="inline-flex items-center">Interactive demo</span>

		<button
			class="cursor-pointer px-3 uppercase transition-colors duration-150 ease-out hover:bg-red hover:text-surface focus-visible:-outline-offset-2"
			type="button"
			onclick={reset}
		>
			Reset
		</button>
	</div>

	<div class="grid grid-cols-1 gap-gutter lg:col-span-full lg:grid-cols-subgrid">
		<div
			class={[
				"demo h-128 min-w-0 border border-ink bg-surface sm:h-120",
				showModel ? "lg:col-span-12" : "lg:col-span-full",
			]}
		>
			<Workspace bind:model aria-label={label} style="height: 100%">
				{#snippet content(tab)}
					{const line = $derived(lines[tab.id] ?? { text: "A copied tab." })}

					<div class={panel}>
						<p class="text-sm font-bold">{tab.title}</p>

						<p class={["text-sm", panelLine, line.code && "font-mono"]}>
							{line.text}
						</p>
					</div>
				{/snippet}

				{#snippet tab(tab, attributes)}
					<div {...attributes as HTMLAttributes<HTMLDivElement>}>
						<span data-tab-title>{tab.title}</span>

						<TabCloseButton>
							<svg width="10" height="10" viewBox="0 0 10 10" aria-hidden="true">
								<path
									d="M1 1l8 8M9 1L1 9"
									stroke="currentColor"
									stroke-width="1.5"
								/>
							</svg>
						</TabCloseButton>
					</div>
				{/snippet}

				{#snippet toolbar()}
					<TabsetCollapseButton>
						<svg
							width="12"
							height="12"
							viewBox="0 0 12 12"
							aria-hidden="true"
							class="chevron"
						>
							<path
								d="M2 4l4 4 4-4"
								fill="none"
								stroke="currentColor"
								stroke-width="1.5"
							/>
						</svg>
					</TabsetCollapseButton>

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

				{#snippet empty()}
					<div class={panel}>
						<p class={[panelLine, "text-sm"]}>No tabs left. Reset the example.</p>
					</div>
				{/snippet}
			</Workspace>
		</div>

		{#if showModel}
			<section
				class="flex h-72 min-w-0 flex-col border border-ink bg-surface lg:col-span-5 lg:h-120"
				aria-label="The bound model"
			>
				<div
					class="flex min-h-9 shrink-0 items-center border-b border-ink px-4 font-mono text-sm font-bold"
				>
					model
				</div>

				<pre
					class="flex-1 overflow-auto px-4 py-3 font-mono text-xs leading-[1.6] text-muted">{json}</pre>
			</section>
		{/if}
	</div>

	<figcaption class="mt-2 max-w-[65ch] text-sm text-muted lg:col-span-full">
		Drag tabs between tabsets or to an edge, resize along the rules, and collapse or maximize a
		tabset from its header. The tabs and their content are examples.
	</figcaption>
</figure>
