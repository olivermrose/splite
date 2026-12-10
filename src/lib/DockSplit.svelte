<script lang="ts">
	import {
		createResizableController,
		Resizable,
		ResizableHandle,
		ResizablePanel,
	} from "@ui-sdk/svelte/resizable";

	import type { SplitNode } from "./model/index.js";

	import { getDock } from "./dock.svelte.js";
	import DockSplit from "./DockSplit.svelte";
	import DockStack from "./DockStack.svelte";
	import { snapLayout } from "./model/index.js";

	interface Props {
		split: SplitNode;
	}

	let { split }: Props = $props();

	const dock = getDock();
	const controller = createResizableController();

	let reason: string | undefined;

	let size = $state(0);

	$effect(() => dock.registerSplit(split.id, controller));

	const constraints = $derived(
		split.children.map((child) => dock.constraints(child, size, split.children.length)),
	);

	$effect(() => {
		for (const child of split.children) {
			if (child.type !== "stack" || !child.collapsed) {
				continue;
			}

			const panel = dock.panelId(child.id);

			if (!controller.isCollapsed(panel)) {
				controller.collapse(panel);
			}
		}
	});

	function measure(el: HTMLElement) {
		function read() {
			const box = el.getBoundingClientRect();

			size = split.orientation === "horizontal" ? box.width : box.height;
		}

		read();

		const observer = new ResizeObserver(read);
		observer.observe(el);

		return () => observer.disconnect();
	}

	function setLayout(next: number[]) {
		const threshold = size > 0 ? (dock.options.snapThreshold / size) * 100 : 0;

		const snapped =
			reason === "drag" && threshold > 0
				? snapLayout(
						split.sizes,
						next,
						constraints.map((c) => c.snaps),
						threshold,
					)
				: next;

		dock.setSizes(split.id, snapped);
	}
</script>

<Resizable
	class={dock.classes.split}
	{controller}
	orientation={split.orientation}
	onLayoutChange={(_layout, details) => (reason = details.reason)}
	onLayoutCommit={(_layout, details) =>
		details.reason !== "imperative" &&
		dock.syncCollapsed(
			split.id,
			controller,
			details.reason === "collapse" ? "collapse" : "resize",
			details.source,
		)}
	{@attach measure}
	style="flex: 1; min-width: 0; min-height: 0"
	bind:layout={() => split.sizes, setLayout}
>
	{#each split.children as child, index (child.id)}
		{#if index > 0}
			<ResizableHandle
				class={dock.classes.splitHandle}
				aria-label={`Resize ${dock.nodeLabel(split.children[index - 1])}`}
			/>
		{/if}

		<ResizablePanel
			class={dock.classes.splitPanel}
			id={dock.panelId(child.id)}
			minSize={constraints[index]?.min}
			maxSize={constraints[index]?.max}
			collapsible={constraints[index]?.collapsible}
			collapsedSize={constraints[index]?.collapsedSize}
			style="display: flex; overflow: hidden"
		>
			{#snippet children(state)}
				{#if child.type === "stack"}
					<DockStack
						stack={child}
						container={{ type: "dock" }}
						collapsed={state.collapsed}
						collapsible={constraints[index]?.collapsible}
						axis={split.orientation}
					/>
				{:else}
					<DockSplit split={child} />
				{/if}
			{/snippet}
		</ResizablePanel>
	{/each}
</Resizable>
