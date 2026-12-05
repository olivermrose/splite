<script lang="ts">
	import { getView } from "../context.svelte";
	import type { FloatingTabsetNode } from "../model/index";
	import FloatingTabset from "./FloatingTabset.svelte";

	interface Box {
		left: number;
		top: number;
		width: number;
		height: number;
	}

	const view = getView();

	// The first-seen order is kept, so raising a tabset changes only its
	// z-index and the page never moves its element, which would drop pointer
	// capture and reload iframes.
	let order = $state.raw<string[]>([]);

	$effect.pre(() => {
		const ids = (view.model.floating ?? []).map((tabset) => tabset.id);
		const kept = order.filter((id) => ids.includes(id));

		for (const id of ids) {
			if (!kept.includes(id)) kept.push(id);
		}

		if (kept.length !== order.length || kept.some((id, index) => id !== order[index])) {
			order = kept;
		}
	});

	interface Entry {
		id: string;
		stack: number;
		tabset: FloatingTabsetNode;
	}

	// Read from the model directly, so a tabset that leaves the model leaves
	// this list in the same update and its view is destroyed, not handed an
	// undefined tabset before `order` catches up.
	const entries = $derived.by(() => {
		const floating = view.model.floating ?? [];

		return order.flatMap((id): Entry[] => {
			const stack = floating.findIndex((tabset) => tabset.id === id);
			return stack === -1 ? [] : [{ id, stack, tabset: floating[stack] }];
		});
	});

	let box = $state<Box>();

	$effect(() => {
		const layout = view.layout;
		if (!layout) return;

		const measure = () => {
			const next = {
				left: layout.offsetLeft,
				top: layout.offsetTop,
				width: layout.offsetWidth,
				height: layout.offsetHeight,
			};

			if (
				!box ||
				box.left !== next.left ||
				box.top !== next.top ||
				box.width !== next.width ||
				box.height !== next.height
			) {
				box = next;
			}
		};

		measure();

		const observer = new ResizeObserver(measure);
		observer.observe(layout);

		if (layout.parentElement) {
			observer.observe(layout.parentElement);
		}

		return () => observer.disconnect();
	});
</script>

<div
	data-workspace-floating=""
	style:position="absolute"
	style:z-index="1"
	style:pointer-events="none"
	style:overflow="hidden"
	style:inset={box ? undefined : "0"}
	style:left={box ? `${box.left}px` : undefined}
	style:top={box ? `${box.top}px` : undefined}
	style:width={box ? `${box.width}px` : undefined}
	style:height={box ? `${box.height}px` : undefined}
>
	{#each entries as { id, stack, tabset } (id)}
		<FloatingTabset {tabset} {stack} layout={box} />
	{/each}
</div>
