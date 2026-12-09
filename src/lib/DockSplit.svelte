<script lang="ts">
	import {
		createResizableController,
		Resizable,
		ResizableHandle,
		ResizablePanel,
	} from "@ui-sdk/svelte/resizable";
	import { getDock, type WorkspaceChangeReason } from "./dock.svelte.js";
	import DockSplit from "./DockSplit.svelte";
	import DockStack from "./DockStack.svelte";
	import { snapLayout, type SplitNode } from "./model/index.js";

	interface Props {
		split: SplitNode;
	}

	let { split }: Props = $props();

	const dock = getDock();
	const controller = createResizableController();
	let size = $state(0);
	let reason: string | undefined;

	$effect(() => dock.registerSplit(split.id, controller));

	const constraints = $derived(
		split.children.map((child) => dock.constraints(child, size, split.children.length)),
	);

	$effect(() => {
		for (const child of split.children) {
			if (child.type !== "stack" || !child.collapsed) continue;
			const panel = dock.panelId(child.id);
			if (!controller.isCollapsed(panel)) controller.collapse(panel);
		}
	});

	function measure(el: HTMLElement) {
		const read = () => {
			const box = el.getBoundingClientRect();
			size = split.orientation === "horizontal" ? box.width : box.height;
		};
		read();
		const observer = new ResizeObserver(read);
		observer.observe(el);
		return () => observer.disconnect();
	}

	function setLayout(next: number[]) {
		const threshold = size > 0 ? (dock.options.snapThreshold / size) * 100 : 0;
		const snapped =
			reason === "drag" && threshold > 0
				? snapLayout(split.sizes, next, constraints.map((c) => c.snaps), threshold)
				: next;
		dock.setSizes(split.id, snapped);
	}
</script>

<Resizable
	style="flex: 1; min-width: 0; min-height: 0"
	orientation={split.orientation}
	{controller}
	bind:layout={() => split.sizes, setLayout}
	onLayoutChange={(_layout, details) => (reason = details.reason)}
	onLayoutCommit={(_layout, details) =>
		details.reason !== "imperative" &&
		dock.syncCollapsed(
			split.id,
			controller,
			(details.reason === "collapse" ? "collapse" : "resize") as WorkspaceChangeReason,
			details.source,
		)}
	{@attach measure}
>
	{#each split.children as child, index (child.id)}
		{#if index > 0}
			<ResizableHandle
				aria-label={`Resize ${dock.nodeLabel(split.children[index - 1])}`}
			/>
		{/if}
		<ResizablePanel
			style="display: flex; overflow: hidden"
			id={dock.panelId(child.id)}
			minSize={constraints[index]?.min}
			maxSize={constraints[index]?.max}
			collapsible={constraints[index]?.collapsible}
			collapsedSize={constraints[index]?.collapsedSize}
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
