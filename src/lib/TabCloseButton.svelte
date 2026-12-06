<script lang="ts">
	import { warnOnce } from "./dev";
	import { Button } from "@ui-sdk/svelte/button";
	import type { ComponentProps } from "svelte";
	import { getParentTab, getParentTabState, getView } from "./context.svelte";

	type Props = ComponentProps<typeof Button>;

	let { onclick, children, ...props }: Props = $props();

	const view = getView();
	const tab = getParentTab();
	const state = getParentTabState();

	if (!tab) {
		warnOnce("TabCloseButton must be rendered within a tab (see the tab snippet)");
	}

	const title = $derived(tab ? (view.index.tabsById.get(tab.id)?.title ?? tab.id) : "tab");

	function close(event: MouseEvent, details: Parameters<NonNullable<Props["onclick"]>>[1]) {
		onclick?.(event, details);
		if (event.defaultPrevented || !tab) {
			return;
		}

		event.stopPropagation();
		view.api.internal.close(tab.id, event);
	}
</script>

{#if tab && state?.current && !state.current.isCloseDisabled}
	<Button
		tabindex={-1}
		aria-label={`Close ${title}`}
		data-tab-close=""
		{...props}
		children={children ?? fallback}
		onclick={close}
	/>
{/if}

{#snippet fallback()}×{/snippet}
