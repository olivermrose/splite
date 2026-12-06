<script lang="ts">
	import type { WorkspaceProps } from "./types";
	import { Part, usePart, usePrimitive } from "@ui-sdk/svelte/primitive";
	import { getAllContexts, mount, setContext, unmount } from "svelte";
	import { createAttachmentKey } from "svelte/attachments";
	import { setView, WorkspaceView } from "./context.svelte";
	import { isRightToLeft } from "./dom";
	import {
		getWorkspaceEdgeShare,
		measureDropIndicatorInsets,
		type DropIndicatorInsets,
	} from "./drag/drop-indicator";
	import { bindExternalDrop } from "./drag/external-drop";
	import { bindNativeDrop, joinChannel } from "./drag/native-drag";
	import FloatingLayer from "./floating/FloatingLayer.svelte";
	import { getDefaultFloatingRect } from "./floating/geometry";
	import { findTabset, type TabsetNode } from "./model/index";
	import TabContent from "./TabContent.svelte";
	import { TabLists } from "./tab-list/tab-lists.svelte";
	import TabsetView from "./TabsetView.svelte";
	import WorkspaceNode from "./WorkspaceNode.svelte";
	import { createWorkspaceController, workspace } from "./workspace";

	interface TabHost {
		host: HTMLElement;
		app: Record<string, unknown>;
	}

	interface MoveBefore {
		moveBefore?: (node: Node, child: Node | null) => void;
	}

	let {
		model = $bindable(),
		defaultModel,
		onModelChange,
		disabled,
		disableReorder,
		disableDrop,
		copyTab,
		copyTabset,
		dragGroup,
		disableDragBetweenApps,
		dragSourceInfo,
		acceptExternalDrop,
		tabRemovalSelectionBehavior,
		controller: givenController,
		content,
		tab,
		toolbar,
		empty,
		dragPreview,
		tabsetDragPreview,
		tabPlacement = "top",
		hiddenTabBehavior = "keep-mounted",
		lazyTabContent = false,
		serverRenderTabContent = false,
		debug,
		...props
	}: WorkspaceProps = $props();

	const instanceId = $props.id();
	const id = $derived((props.id as string | undefined) ?? instanceId);
	const defaultController = createWorkspaceController();
	const controller = $derived(givenController ?? defaultController);

	const handle = usePrimitive(workspace, () => ({
		id: instanceId,
		model,
		defaultModel,
		onModelChange: (next, details) => {
			onModelChange?.(next, details);

			// Only a model the parent passes is written back: assigning one to an unbound prop
			// makes Svelte proxy it, and models are compared by identity.
			if (!details.canceled && model !== undefined) {
				model = next;
			}
		},
		disabled,
		disableReorder,
		disableDrop,
		copyTab,
		copyTabset,
		dragGroup,
		disableDragBetweenApps,
		dragSourceInfo,
		tabRemovalSelectionBehavior,
		controller,
		debug,
	}));

	setContext(workspace, handle);

	const tabLists = new TabLists();
	const view = new WorkspaceView(handle, tabLists, () => ({
		id,
		tabPlacement,
		hiddenTabBehavior,
		lazyTabContent,
		serverRenderTabContent,
		dragGroup,
		disableDragBetweenApps: disableDragBetweenApps ?? false,
		dragSourceInfo,
		snippets: { content, tab, toolbar, empty },
		controller,
	}));

	setView(view);

	handle.api.internal.setDom({
		isRightToLeft: () => isRightToLeft(view.root ?? null),
		defaultFloatingRect: (tabsetId, rect) =>
			getDefaultFloatingRect(
				view.layout ?? null,
				tabsetId ? view.tabsets.get(tabsetId)?.tabset : undefined,
				rect,
			),
		startExternalDrag: (event, options) =>
			view.drag.startNew(event, options.tab, options.preview),
		tabLists,
	});

	$effect(() => () => {
		view.drag.cancel();
		handle.api.internal.setDom(undefined);
	});

	$effect(() => {
		if (!dragGroup || !view.root) {
			return;
		}

		const stopDrops = bindNativeDrop(view, dragGroup);
		const leave = disableDragBetweenApps ? () => {} : joinChannel();

		return () => {
			stopDrops();
			leave();
		};
	});

	const acceptsExternal = $derived(!!acceptExternalDrop);

	$effect(() => {
		if (!acceptsExternal || !view.root) {
			return;
		}

		return bindExternalDrop(view, () => acceptExternalDrop);
	});

	$effect(() => {
		const win = view.root?.ownerDocument.defaultView;
		if (!win) {
			return;
		}

		function resized() {
			view.viewport += 1;
		}

		win.addEventListener("resize", resized);

		return () => win.removeEventListener("resize", resized);
	});

	const root = usePart(handle, "root");
	const maximized = $derived(
		view.model.maximizedTabsetId
			? findTabset(view.model, view.model.maximizedTabsetId)
			: undefined,
	);

	// The overlay's parts still read their tabset while it closes, so they keep the last one.
	let lastMaximized = $state.raw<TabsetNode>();

	$effect.pre(() => {
		if (maximized) {
			lastMaximized = maximized;
		}
	});

	// Each tab's content mounts once into a host of its own, which moves to the
	// panels of whichever tabset shows the tab, so moving a tab keeps its state.
	const contexts = getAllContexts();
	const hosts = new Map<string, TabHost>();
	let parking = $state<HTMLElement>();

	$effect(() => {
		view.hydrated = true;
	});

	$effect(() => {
		if (!parking || !view.hydrated) {
			return;
		}

		const doc = parking.ownerDocument;
		const tabs = view.index.tabsById;

		for (const [tabId, entry] of hosts) {
			if (tabs.has(tabId)) {
				continue;
			}

			void unmount(entry.app);
			entry.host.remove();
			hosts.delete(tabId);
		}

		for (const tabId of tabs.keys()) {
			let entry = hosts.get(tabId);
			if (!entry) {
				const host = doc.createElement("div");
				host.setAttribute("data-tab-host", "");

				const app = mount(TabContent, {
					target: host,
					props: { tabId, view },
					context: new Map(contexts),
				});

				entry = { host, app };
				hosts.set(tabId, entry);
			}

			const tabset = view.index.tabsetsByTabId.get(tabId);
			const target = (tabset && view.tabsets.get(tabset.id)?.panels) || parking;
			if (entry.host.parentNode !== target) {
				place(target, entry.host);
			}

			entry.host.style.display = tabset?.selectedId === tabId ? "contents" : "none";
		}
	});

	$effect(() => () => {
		for (const { app, host } of hosts.values()) {
			void unmount(app);
			host.remove();
		}

		hosts.clear();
	});

	/**
	 * Set as an attribute, so styles and older engines without the property see
	 * it too.
	 */
	function inert(on: boolean) {
		return (el: HTMLElement) => {
			el.toggleAttribute("inert", on);
		};
	}

	function place(target: HTMLElement, host: HTMLElement) {
		const moveBefore = (target as HTMLElement & MoveBefore).moveBefore;
		if (moveBefore && host.isConnected && target.isConnected) {
			try {
				moveBefore.call(target, host, null);
				return;
			} catch {
				// moveBefore refuses moves between documents; appendChild still works.
			}
		}

		target.append(host);
	}

	const rootKey = createAttachmentKey();

	function trackRoot(el: HTMLElement) {
		view.root = el;

		return () => {
			if (view.root === el) {
				view.root = undefined;
			}
		};
	}

	function trackPreview(el: HTMLElement) {
		view.drag.preview = el;

		return () => {
			if (view.drag.preview === el) {
				view.drag.preview = null;
			}
		};
	}

	function trackLayout(el: HTMLElement) {
		view.layout = el;

		return () => {
			if (view.layout === el) {
				view.layout = undefined;
			}
		};
	}

	let indicator = $state<HTMLElement>();
	let insets = $state.raw<DropIndicatorInsets>();
	const target = $derived(view.drag.target);
	const region = $derived(target && "region" in target ? target.region : undefined);
	const edge = $derived(target && "edge" in target ? target.edge : undefined);

	$effect(() => {
		const container = indicator;
		if (!container || !target) {
			return;
		}

		const element = edge
			? view.layout
			: region && "tabsetId" in target
				? view.tabsets.get(target.tabsetId)?.panels
				: undefined;
		const side = edge ?? region;
		if (!element || !side) {
			return;
		}

		const fraction = edge
			? getWorkspaceEdgeShare(
					view.model,
					edge,
					view.drag.isCopy ? undefined : (view.drag.source ?? undefined),
					isRightToLeft(view.root ?? null),
				)
			: undefined;

		const measure = () => {
			if (element.isConnected) {
				insets = measureDropIndicatorInsets(container, element, side, fraction);
			}
		};

		measure();

		const observer = new ResizeObserver(measure);
		observer.observe(container);
		observer.observe(element);

		return () => observer.disconnect();
	});

	const previewText = $derived.by(() => {
		const { source, newTab } = view.drag;
		if (newTab) {
			return newTab.preview ?? newTab.tab.title ?? newTab.tab.id;
		}

		if (source?.type === "tab") {
			const dragged = view.index.tabsById.get(source.tabId);
			return dragged?.title ?? source.tabId;
		}

		if (source?.type === "tabset") {
			const tabset = findTabset(view.model, source.tabsetId);
			const selected =
				tabset?.tabs.find((each) => each.id === tabset.selectedId) ?? tabset?.tabs[0];
			if (!selected) {
				return source.tabsetId;
			}

			const more = (tabset?.tabs.length ?? 1) - 1;

			return `${selected.title ?? selected.id}${more > 0 ? ` (+${more})` : ""}`;
		}

		return "";
	});
</script>

{#snippet body()}
	<div
		data-workspace-layout
		style="height: 100%; width: 100%"
		{@attach inert(!!maximized)}
		{@attach trackLayout}
	>
		<WorkspaceNode node={view.model.root} parent={undefined} />
	</div>
	{#if maximized}
		<div data-workspace-maximized style="position: absolute; inset: 0; z-index: 1">
			<TabsetView tabset={maximized ?? lastMaximized!} parent={undefined} overlay />
		</div>
	{/if}
	{#if view.model.floating?.length}
		<FloatingLayer />
	{/if}
	<div data-workspace-tab-host-parking style="display: none" bind:this={parking}></div>
	{#if view.drag.active || view.drag.external}
		<div
			style="position: absolute; inset: 0; pointer-events: none; z-index: 1"
			bind:this={indicator}
		>
			<div
				data-drop-indicator=""
				data-region={region}
				data-edge={edge}
				data-drag-copy={view.drag.isCopy ? "" : undefined}
				style:position="absolute"
				style:pointer-events="none"
				style:opacity={region || edge ? undefined : "0"}
				style:left={insets ? `${insets.left}px` : undefined}
				style:top={insets ? `${insets.top}px` : undefined}
				style:right={insets ? `${insets.right}px` : undefined}
				style:bottom={insets ? `${insets.bottom}px` : undefined}
			></div>
		</div>
	{/if}
	{#if view.drag.active}
		<div
			data-drag-preview=""
			data-drag-type={view.drag.source?.type ?? "tab"}
			data-drag-copy={view.drag.isCopy ? "" : undefined}
			style="position: fixed; left: 0; top: 0; pointer-events: none; z-index: 2"
			{@attach trackPreview}
		>
			{#if view.drag.source?.type === "tabset" && tabsetDragPreview}
				{@const dragged = findTabset(view.model, view.drag.source.tabsetId)}
				{#if dragged}{@render tabsetDragPreview(dragged, { isCopy: view.drag.isCopy })}{/if}
			{:else if view.drag.source?.type === "tab" && dragPreview}
				{@const dragged = view.index.tabsById.get(view.drag.source.tabId)}
				{#if dragged}{@render dragPreview(dragged, { isCopy: view.drag.isCopy })}{/if}
			{:else}
				{previewText}
			{/if}
		</div>
	{/if}
{/snippet}

{#if root.present}
	<Part
		tag="div"
		part={root}
		props={{
			...props,
			id,
			style: `position: relative; ${props.style ?? ""}`,
			children: body,
			[rootKey]: trackRoot,
		}}
	/>
{/if}
