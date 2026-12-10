<script lang="ts">
	import { usePart, usePrimitive } from "@ui-sdk/svelte/primitive";
	import { setContext } from "svelte";

	import type { FloatingBoxes } from "./floating.js";

	import { getDock } from "./dock.svelte.js";
	import { floating } from "./floating.js";
	import FloatingWindow from "./FloatingWindow.svelte";

	const id = $props.id();

	const dock = getDock();
	let dragging: string | null = null;

	const boxes = $derived<FloatingBoxes>(
		Object.fromEntries(dock.layout.floating.map((window) => [window.id, window.rect])),
	);

	const handle = usePrimitive(floating, () => ({
		id,
		boxes,
		onBoxesChange(next, details) {
			const target = details.reason === "drag" ? dock.drag.takeWindowTarget() : null;

			if (target && dragging) {
				details.cancel();
				dock.dock(dragging, target, details.event);

				return;
			}

			if (!dock.setWindowRects(next, details.reason, details.event)) {
				details.cancel();
			}
		},
		onDraftChange(draft, event) {
			if (draft) {
				dragging = draft.key;
			}

			if (dragging) {
				dock.drag.windowDraft(dragging, draft, event);
			}
		},
		bounds() {
			const box = dock.root?.getBoundingClientRect();

			return box
				? {
						left: 0,
						top: 0,
						right: box.width,
						bottom: box.height,
					}
				: undefined;
		},
		label: (key) => dock.windowLabel(key),
	}));

	setContext(floating, handle);

	const root = usePart(handle, "root");

	function move(event: PointerEvent, key: string, el: HTMLElement) {
		handle.api.resize.pointerdown(event, key, "move", el);
	}
</script>

<div
	{...root.slot({
		role: "group",
		"aria-label": dock.options.messages.floatingWindows,
		style: "position: absolute; inset: 0; pointer-events: none",
	})}
>
	{#each dock.layout.floating as window (window.id)}
		<FloatingWindow {window} {move} />
	{/each}
</div>
