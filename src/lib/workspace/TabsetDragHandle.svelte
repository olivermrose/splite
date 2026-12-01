<script lang="ts">
	import { warnOnce } from "./dev";
	import type { HTMLAttributes } from "svelte/elements";
	import { getParentTabset, getParentTabsetState } from "./context.svelte";

	let { style, children, ...props }: HTMLAttributes<HTMLDivElement> = $props();

	const tabset = getParentTabset();
	const state = getParentTabsetState();

	if (!tabset) {
		warnOnce(
			"TabsetDragHandle must be rendered within a tabset's header (see the toolbar snippet)",
		);
	}

	const disabled = $derived(state?.current?.isDragDisabled ?? true);
</script>

<div
	data-tabset-drag-handle=""
	data-disabled={disabled ? "" : undefined}
	style={disabled ? style : `touch-action: none; ${style ?? ""}`}
	{...props}
>
	{@render children?.()}
</div>
