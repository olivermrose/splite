<script lang="ts">
	import { Part, usePart } from "@ui-sdk/svelte/primitive";
	import { createAttachmentKey } from "svelte/attachments";
	import { untrack } from "svelte";
	import { getView, setTabsetId, type TabPlacement } from "./context.svelte";
	import { isControlWithin, ownElements } from "./dom";
	import type { SplitNode, TabsetNode } from "./model/index";
	import { measureChromeSize } from "./size-limits";
	import { isTabsetDragDisabled } from "./state";
	import Tab from "./Tab.svelte";
	import TabContent from "./TabContent.svelte";
	import { workspace } from "./workspace";

	interface Props {
		tabset: TabsetNode;
		parent: SplitNode | undefined;
		overlay?: boolean;
		floating?: boolean;

		/**
		 * A press on the header that would drag the tabset, which a floating
		 * tabset uses to move instead.
		 */
		onHeaderPress?: (event: PointerEvent) => void;
	}

	let { tabset, parent, overlay = false, floating = false, onHeaderPress }: Props = $props();

	const view = getView();

	setTabsetId(() => tabset.id);

	const hidden = $derived(!overlay && !floating && view.model.maximizedTabsetId === tabset.id);
	const collapsed = $derived(!overlay && view.isCollapsed(tabset));

	/**
	 * Where the tabs sit. A collapsed tabset in a split turns its header to run
	 * along the split.
	 */
	const placement = $derived.by((): TabPlacement => {
		const own = tabset.tabPlacement ?? view.tabPlacement;
		if (!collapsed || !parent) {
			return own;
		}

		const sideways = own === "left" || own === "right";
		const last = parent.children.at(-1)?.id === tabset.id;

		if (parent.orientation === "horizontal" && !sideways) {
			return last ? "right" : "left";
		}

		if (parent.orientation === "vertical" && sideways) {
			return last ? "bottom" : "top";
		}

		return own;
	});

	const sideways = $derived(placement === "left" || placement === "right");
	const panelsFirst = $derived(placement === "bottom" || placement === "right");
	const dragDisabled = $derived(isTabsetDragDisabled(view, tabset));

	// The getter can run once more while the tabset is being removed.
	const list = usePart(workspace, "list", () => ({
		value: tabset?.id ?? "",
		orientation: sideways ? ("vertical" as const) : ("horizontal" as const),
	}));

	let tabsetEl = $state<HTMLElement>();
	let headerEl = $state<HTMLElement>();
	let listEl = $state<HTMLElement>();
	let panelsEl = $state<HTMLElement>();
	const listKey = createAttachmentKey();

	function trackList(el: HTMLElement) {
		listEl = el;

		return () => {
			if (listEl === el) {
				listEl = undefined;
			}
		};
	}

	$effect(() => {
		if (!panelsEl || !tabsetEl || !headerEl) {
			return;
		}

		const id = tabset.id;
		const elements = {
			tabset: tabsetEl,
			header: headerEl,
			tabList: listEl ?? null,
			panels: panelsEl,
		};

		view.tabsets.set(id, elements);

		return () => {
			if (view.tabsets.get(id) === elements) {
				view.tabsets.delete(id);
			}
		};
	});

	$effect(() => {
		const header = headerEl;
		const whole = tabsetEl;
		const body = panelsEl;
		if (!header) {
			return;
		}

		const id = tabset.id;
		const observer = new ResizeObserver(() => {
			const thickness = sideways ? header.offsetWidth : header.offsetHeight;
			if (thickness > 0 && view.collapsedSizes.get(id) !== thickness) {
				view.collapsedSizes.set(id, thickness);
			}

			if (whole && body && !untrack(() => collapsed)) {
				const chrome = measureChromeSize(whole, body);
				const known = view.chromeSizes.get(id);
				if (!known || known.width !== chrome.width || known.height !== chrome.height) {
					view.chromeSizes.set(id, chrome);
				}
			}
		});

		observer.observe(header);
		if (whole) {
			observer.observe(whole);
		}

		return () => observer.disconnect();
	});

	let scrollSelectedIntoView: (() => void) | undefined;

	$effect(() => {
		if (!listEl || !headerEl) {
			return;
		}

		const observed = view.tabLists.observe(tabset.id, listEl, headerEl);
		scrollSelectedIntoView = observed.scrollSelectedIntoView;

		return () => {
			scrollSelectedIntoView = undefined;
			observed.stop();
		};
	});

	$effect(() => {
		void tabset.selectedId;
		void sideways;

		untrack(() => scrollSelectedIntoView?.());
	});

	function expandOnEmptySpace(event: MouseEvent) {
		const header = event.currentTarget as HTMLElement;
		const target = event.target as Element;
		if (
			!collapsed ||
			view.disabled ||
			target.closest("[data-tab]") ||
			isControlWithin(header, target)
		) {
			return;
		}

		view.api.expandTabset(tabset.id, { event });
	}

	/**
	 * Whether a press on the header drags the tabset: on one of its drag
	 * handles if it has any, or else on its empty space.
	 */
	function isDragPress(header: HTMLElement, target: Element) {
		const handles = ownElements(header, "[data-tabset-drag-handle]", "[data-tabset-header]");
		if (handles.length > 0) {
			return handles.some(
				(handle) => handle.contains(target) && !handle.hasAttribute("data-disabled"),
			);
		}

		return target === header || target === listEl;
	}

	/**
	 * Drags the tabset, or moves it if it's floating.
	 */
	function pressHeader(event: PointerEvent) {
		const header = event.currentTarget as HTMLElement;
		if (
			event.button !== 0 ||
			event.defaultPrevented ||
			!isDragPress(header, event.target as Element)
		) {
			return;
		}

		if (onHeaderPress) {
			onHeaderPress(event);
		} else if (!dragDisabled) {
			view.drag.pressTabset(event, tabset.id, header);
		}
	}

	// On the server, and until it hydrates, the selected tab's content can render in place.
	const serverTab = $derived.by(() => {
		if (view.hydrated || collapsed) {
			return undefined;
		}

		const selected = tabset.tabs.find((each) => each.id === tabset.selectedId);

		return selected && view.rendersOnServer(selected) ? selected : undefined;
	});

	const dragging = $derived(
		view.drag.source?.type === "tabset" && view.drag.source.tabsetId === tabset.id,
	);
</script>

{#snippet head()}
	<!-- svelte-ignore a11y_click_events_have_key_events, a11y_no_static_element_interactions -->
	<div
		data-tabset-header=""
		data-tab-placement={placement}
		data-tabset-collapsed={collapsed ? "" : undefined}
		style:display="flex"
		style:flex-direction={sideways ? "column" : "row"}
		style:flex="none"
		style:touch-action={dragDisabled && !floating ? undefined : "none"}
		onclick={expandOnEmptySpace}
		onpointerdown={pressHeader}
		bind:this={headerEl}
	>
		{#if list.present}
			<Part
				tag="div"
				part={list}
				props={{ "data-tab-placement": placement, children: tabs, [listKey]: trackList }}
			/>
		{/if}
		{#if view.snippets.toolbar}
			<div data-tabset-toolbar="" data-tab-placement={placement}>
				{@render view.snippets.toolbar(tabset)}
			</div>
		{/if}
	</div>
{/snippet}

{#snippet tabs()}
	{#each tabset.tabs as tab (tab.id)}
		<Tab {tab} tabsetId={tabset.id} />
	{/each}
{/snippet}

{#snippet body()}
	<div
		data-tab-panels=""
		data-tab-placement={placement}
		data-tabset-collapsed={collapsed ? "" : undefined}
		style:position="relative"
		style:flex="1"
		style:min-width="0"
		style:min-height="0"
		style:display={collapsed ? "none" : undefined}
		bind:this={panelsEl}
	>
		{#if tabset.tabs.length === 0 && view.snippets.empty}
			{@render view.snippets.empty(tabset)}
		{/if}
		{#if !view.hydrated && serverTab}
			<div style="display: contents"><TabContent tabId={serverTab.id} {view} /></div>
		{/if}
	</div>
{/snippet}

{#if !hidden}
	<div
		data-tabset=""
		data-tabset-id={tabset.id}
		data-tab-placement={placement}
		data-tabset-active={view.activeTabsetId === tabset.id ? "" : undefined}
		data-tabset-collapsed={collapsed ? "" : undefined}
		data-tabset-dragging={dragging ? "" : undefined}
		data-tabset-floating={floating ? "" : undefined}
		data-tabset-maximized={overlay ? "" : undefined}
		style:display="flex"
		style:flex-direction={sideways ? "row" : "column"}
		style:height="100%"
		style:width="100%"
		bind:this={tabsetEl}
	>
		{#if panelsFirst}
			{@render body()}
			{@render head()}
		{:else}
			{@render head()}
			{@render body()}
		{/if}
	</div>
{/if}
