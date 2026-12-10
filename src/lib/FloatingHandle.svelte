<script lang="ts">
	import type { ResizeHandle } from "@ui-sdk/core";
	import { usePart } from "@ui-sdk/svelte/primitive";

	import { getDock } from "./dock.svelte.js";
	import { floating } from "./floating.js";

	interface Props {
		value: string;
		handle: ResizeHandle;
		label: string;
	}

	let { value, handle, label }: Props = $props();

	const dock = getDock();
	const part = usePart(floating, "handle", () => ({ value, handle }));
</script>

{#if part.present}
	<button {...part.slot({ class: dock.classes.windowHandle, "aria-label": label })}></button>
{/if}
