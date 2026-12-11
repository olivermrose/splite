<script lang="ts">
	import type { DockTab, WorkspaceLayout } from "#lib";

	import { createLayout, split, stack, Workspace } from "#lib";

	import WorkspaceIcon from "./WorkspaceIcon.svelte";

	interface Props {
		showLayout?: boolean;
		label?: string;
	}

	interface DemoTab extends DockTab {
		text: string;
		code?: boolean;
	}

	const { showLayout = false, label = "Example workspace" }: Props = $props();

	const panel = "h-full overflow-auto px-4.5 py-4";
	const panelLine = "mt-2 max-w-sm leading-normal text-ink-2";

	function initialLayout() {
		return createLayout<DemoTab>({
			tabs: [
				{ id: "files", title: "Files", text: "src/routes, src/lib, static", code: true },
				{ id: "app", title: "App.svelte", text: "<Workspace bind:layout />", code: true },
				{
					id: "layout",
					title: "layout.ts",
					text: "export interface WorkspaceLayout {}",
					code: true,
				},
				{
					id: "notes",
					title: "Notes",
					text: "Drag a tab by its title. Drop it on a tab list, a group edge, or the workspace edge.",
				},
			],
			root: split(
				"horizontal",
				[
					stack(["files"], { id: "side" }),
					split(
						"vertical",
						[
							stack(["app", "layout"], { id: "editor" }),
							stack(["notes"], { id: "bottom" }),
						],
						[60, 40],
						"work",
					),
				],
				[25, 75],
				"main",
			),
		});
	}

	let layout = $state.raw<WorkspaceLayout<DemoTab>>(initialLayout());

	const json = $derived(
		JSON.stringify(
			layout,
			(_key, value) => (typeof value === "number" ? Math.round(value * 100) / 100 : value),
			2,
		),
	);

	function reset() {
		layout = initialLayout();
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
				showLayout ? "lg:col-span-12" : "lg:col-span-full",
			]}
		>
			<Workspace bind:layout aria-label={label} headerSize={36} style="height: 100%">
				{#snippet content(tab)}
					<div class={panel}>
						<p class="text-sm font-bold">{tab.title}</p>

						<p class={["text-sm", panelLine, tab.code && "font-mono"]}>
							{tab.text}
						</p>
					</div>
				{/snippet}

				{#snippet icon(name)}
					<WorkspaceIcon {name} />
				{/snippet}

				{#snippet empty()}
					<div class={panel}>
						<p class={[panelLine, "text-sm"]}>No tabs left. Reset the example.</p>
					</div>
				{/snippet}
			</Workspace>
		</div>

		{#if showLayout}
			<section
				class="flex h-72 min-w-0 flex-col border border-ink bg-surface lg:col-span-5 lg:h-120"
				aria-label="The bound layout"
			>
				<div
					class="flex min-h-9 shrink-0 items-center border-b border-ink px-4 font-mono text-sm font-bold"
				>
					layout
				</div>

				<pre
					class="flex-1 overflow-auto px-4 py-3 font-mono text-xs leading-[1.6] text-muted">{json}</pre>
			</section>
		{/if}
	</div>

	<figcaption class="mt-2 max-w-[65ch] text-sm text-muted lg:col-span-full">
		Drag tabs between groups or to an edge, resize along the rules, and use the buttons in the
		header of a group to collapse it, maximize it, or open its menu. The tabs and their content
		are examples.
	</figcaption>
</figure>
