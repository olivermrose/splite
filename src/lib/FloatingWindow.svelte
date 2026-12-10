<script lang="ts">
	import type { ResizeHandle } from "@ui-sdk/core";
	import { usePart } from "@ui-sdk/svelte/primitive";

	import type { FloatingWindow } from "./model/index.js";

	import { getDock } from "./dock.svelte.js";
	import DockStack from "./DockStack.svelte";
	import { floating } from "./floating.js";
	import FloatingHandle from "./FloatingHandle.svelte";

	interface Props {
		window: FloatingWindow;
		move: (event: PointerEvent, key: string, el: HTMLElement) => void;
	}

	let { window, move }: Props = $props();

	const dock = getDock();

	const part = usePart(floating, "window", () => ({ value: window.id }));
	const gripPart = usePart(floating, "grip", () => ({ value: window.id }));

	const label = $derived(dock.stackLabel(window.stack.id));

	const handles: [ResizeHandle, string][] = [
		["n", "top"],
		["s", "bottom"],
		["w", "left"],
		["e", "right"],
		["nw", "top left"],
		["ne", "top right"],
		["sw", "bottom left"],
		["se", "bottom right"],
	];
</script>

{#if part.present}
	<div
		{...part.slot({
			class: dock.classes.window,
			"data-dock-window": window.id,
			onpointerdowncapture: () => dock.raise(window.id),
			onfocusin: () => dock.raise(window.id),
		})}
	>
		<DockStack
			stack={window.stack}
			container={{ type: "floating", id: window.id }}
			onheaderpointerdown={(event, header) => move(event, window.id, header)}
		>
			{#snippet grip()}
				<button
					{...gripPart.slot({
						class: dock.classes.windowGrip,
						"aria-label": `Move ${label}`,
					})}
				>
					{@render dock.renderIcon?.("grip")}
				</button>
			{/snippet}
		</DockStack>

		{#each handles as [handle, where] (handle)}
			<FloatingHandle
				value={window.id}
				{handle}
				label={`Resize ${label} from the ${where}`}
			/>
		{/each}
	</div>
{/if}
