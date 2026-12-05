<script lang="ts">
	import { Part, usePart } from "@ui-sdk/svelte/primitive";
	import { setTabId, setTabsetId, type WorkspaceView } from "./context.svelte";
	import { isTabVisible } from "./state";
	import { workspace } from "./workspace";

	interface Props {
		tabId: string;
		view: WorkspaceView;
	}

	let { tabId, view }: Props = $props();

	setTabId(() => tabId);
	setTabsetId(() => view.index.tabsetsByTabId.get(tabId)?.id ?? "");

	const tab = $derived(view.index.tabsById.get(tabId));
	const tabset = $derived(view.index.tabsetsByTabId.get(tabId));
	const shown = $derived(!!tab && !!tabset && isTabVisible(view, tabset, tab));

	let ready = $state(false);

	$effect.pre(() => {
		if (tab && (shown || !view.isLazy(tab))) {
			ready = true;
		}
	});

	const mounted = $derived(
		!!tab && ready && (view.hiddenTabBehavior(tab) !== "unmount" || shown),
	);

	const panel = usePart(workspace, "panel", () => ({ value: tabId }));
</script>

{#if panel.present && tab}
	<Part tag="div" part={panel} props={{ children: body }} />
{/if}

{#snippet body()}
	{#if mounted && tab}
		{@render view.snippets.content(tab)}
	{/if}
{/snippet}
