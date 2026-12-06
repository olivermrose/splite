<script lang="ts">
	import { Part, usePart } from "@ui-sdk/svelte/primitive";
	import { getView, setTabId } from "./context.svelte";
	import TabCloseButton from "./TabCloseButton.svelte";
	import { findTabset, type TabNode } from "./model/index";
	import { isTabDragDisabled } from "./state";
	import { workspace } from "./workspace";

	interface Props {
		tab: TabNode;
		tabsetId: string;
	}

	let { tab, tabsetId }: Props = $props();

	const view = getView();
	setTabId(() => tab.id);

	// The getter can run once more while the tab is being removed.
	const part = usePart(workspace, "tab", () => ({ value: tab?.id ?? "" }));

	$effect(() => {
		if (view.focus !== tab.id) {
			return;
		}

		const doc = view.root?.ownerDocument ?? document;
		view.api.internal.takeFocus(
			tab.id,
			doc.getElementById(view.api.internal.tabElementId(tab.id)),
		);
	});

	const draggable = $derived(!isTabDragDisabled(view, tab));
	const tabset = $derived(findTabset(view.model, tabsetId));
	const dropIndex = $derived.by(() => {
		const target = view.drag.target;
		return target && "index" in target && target.tabsetId === tabsetId
			? target.index
			: undefined;
	});
	const position = $derived(tabset?.tabs.findIndex((each) => each.id === tab.id) ?? -1);
	const count = $derived(tabset?.tabs.length ?? 0);

	const extra = $derived({
		"data-tab-dragging":
			view.drag.source?.type === "tab" && view.drag.source.tabId === tab.id ? "" : undefined,
		"data-drop-before": dropIndex === position ? "" : undefined,
		"data-drop-after": dropIndex === count && position === count - 1 ? "" : undefined,
		"data-tabset-collapsed": tabset && view.isCollapsed(tabset) ? "" : undefined,
		style: draggable ? "touch-action: none; -webkit-touch-callout: none" : undefined,
		onpointerdown: (event: PointerEvent) =>
			view.drag.pressTab(event, tab.id, event.currentTarget as HTMLElement),
	});
</script>

{#if part.present}
	{#if view.snippets.tab}
		{@render view.snippets.tab(tab, part.slot(extra))}
	{:else}
		<Part tag="div" {part} props={{ ...extra, children: label }} />
	{/if}
{/if}

{#snippet label()}
	<span data-tab-title="">{tab.title ?? tab.id}</span>
	<TabCloseButton />
{/snippet}
