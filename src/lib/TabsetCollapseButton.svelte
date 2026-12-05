<script lang="ts">
	import { warnOnce } from "./dev";
	import { Button } from "@ui-sdk/svelte/button";
	import type { ComponentProps } from "svelte";
	import { getParentTabset, getParentTabsetState, getView } from "./context.svelte";

	type Props = ComponentProps<typeof Button>;

	let { onclick, children, ...props }: Props = $props();

	const view = getView();
	const tabset = getParentTabset();
	const state = getParentTabsetState();

	if (!tabset) {
		warnOnce("TabsetCollapseButton must be rendered within a tabset (see the toolbar snippet)");
	}

	const current = $derived(state?.current);

	function toggle(event: MouseEvent, details: Parameters<NonNullable<Props["onclick"]>>[1]) {
		onclick?.(event, details);
		if (event.defaultPrevented || !tabset || !current) {
			return;
		}

		if (current.isCollapsed) {
			view.api.expandTabset(tabset.id, { event });
		} else {
			view.api.collapseTabset(tabset.id, { event });
		}
	}
</script>

{#if tabset && current && current.isCollapsible && !current.isMaximized}
	<Button
		aria-label="Collapse tabset"
		aria-expanded={!current.isCollapsed}
		aria-controls={current.selectedTabId
			? view.api.internal.panelElementId(current.selectedTabId)
			: undefined}
		data-tabset-collapse=""
		{...props}
		children={children ?? fallback}
		onclick={toggle}
	 />
{/if}

{#snippet fallback()}{current?.isCollapsed ? "▸" : "▾"}{/snippet}
