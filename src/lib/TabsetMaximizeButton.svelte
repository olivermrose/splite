<script lang="ts">
	import { warnOnce } from "./dev";
	import { Toggle } from "@ui-sdk/svelte/toggle";
	import type { ComponentProps } from "svelte";
	import { getParentTabset, getParentTabsetState, getView } from "./context.svelte";

	type Props = ComponentProps<typeof Toggle>;

	let {
		onPressedChange,
		children,
		pressed: _pressed,
		defaultPressed: _default,
		...props
	}: Props = $props();

	const view = getView();
	const tabset = getParentTabset();
	const state = getParentTabsetState();

	if (!tabset) {
		warnOnce("TabsetMaximizeButton must be rendered within a tabset (see the toolbar snippet)");
	}

	const current = $derived(state?.current);

	function change(
		pressed: boolean,
		details: Parameters<NonNullable<Props["onPressedChange"]>>[1],
	) {
		onPressedChange?.(pressed, details);
		if (details.canceled || !tabset) {
			return;
		}

		details.cancel();

		if (pressed) {
			view.api.maximizeTabset(tabset.id, { event: details.event });
		} else {
			view.api.restoreTabset({ event: details.event });
		}
	}
</script>

{#if tabset && current && !current.isRoot && !current.isFloating}
	<Toggle
		aria-label="Maximize tabset"
		data-tabset-maximize=""
		{...props}
		children={children ?? fallback}
		pressed={current.isMaximized}
		onPressedChange={change}
	/>
{/if}

{#snippet fallback()}{current?.isMaximized ? "⤡" : "⤢"}{/snippet}
