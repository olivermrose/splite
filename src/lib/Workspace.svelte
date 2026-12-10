<script lang="ts" generics="T extends DockTab">
	import type { Snippet } from "svelte";
	import type { HTMLAttributes } from "svelte/elements";

	import type { WorkspaceController } from "./controller.js";
	import type { DockTab, WorkspaceLayout } from "./model/index.js";
	import type {
		ExternalDrop,
		TabContextMenuDetails,
		ToolbarContext,
		WorkspaceChangeDetails,
		WorkspaceClasses,
		WorkspaceCommitDetails,
		WorkspaceIcon,
		WorkspaceMessages,
	} from "./options.js";

	import { DockContext, setDock } from "./dock.svelte.js";
	import DockSplit from "./DockSplit.svelte";
	import DockStack from "./DockStack.svelte";
	import DropIndicator from "./DropIndicator.svelte";
	import FloatingLayer from "./FloatingLayer.svelte";
	import { createLayout, findStack, tabLocations } from "./model/index.js";
	import { defaultMessages } from "./options.js";
	import PopoutWindow from "./PopoutWindow.svelte";

	interface Props extends Omit<HTMLAttributes<HTMLDivElement>, "content"> {
		layout?: WorkspaceLayout<T>;
		defaultLayout?: WorkspaceLayout<T>;
		onLayoutChange?: (layout: WorkspaceLayout<T>, details: WorkspaceChangeDetails) => void;
		onLayoutCommit?: (layout: WorkspaceLayout<T>, details: WorkspaceCommitDetails) => void;
		content: Snippet<[T]>;
		tab?: Snippet<[T]>;
		icon?: Snippet<[WorkspaceIcon]>;
		toolbar?: Snippet<[ToolbarContext<T>, Snippet]>;
		menu?: boolean;
		empty?: Snippet;
		onExternalDrop?: ExternalDrop<T>;
		acceptExternal?: (data: DataTransfer) => boolean;
		onTabContextMenu?: (tab: T, details: TabContextMenuDetails) => void;
		controller?: WorkspaceController<T>;
		headerSize?: number;
		floating?: boolean;
		popouts?: boolean;
		snapThreshold?: number;
		messages?: Partial<WorkspaceMessages>;
		classes?: WorkspaceClasses;
	}

	let {
		layout = $bindable(),
		defaultLayout,
		onLayoutChange,
		onLayoutCommit,
		content,
		tab,
		icon,
		toolbar,
		menu = true,
		empty,
		onExternalDrop,
		acceptExternal,
		onTabContextMenu,
		controller,
		headerSize = 34,
		floating = true,
		popouts = true,
		snapThreshold = 10,
		messages,
		classes,
		class: className,
		...rest
	}: Props = $props();

	const id = $props.id();

	function initial() {
		return defaultLayout ?? createLayout<T>({ tabs: [] });
	}

	let fallback = $state.raw<WorkspaceLayout<T>>(initial());

	function current() {
		return layout ?? fallback;
	}

	const dock = new DockContext<T>(id, () => ({
		layout: current,
		setLayout: (next) => {
			fallback = next;
			layout = next;
		},
		onLayoutChange,
		onLayoutCommit,
		onExternalDrop,
		acceptExternal,
		onTabContextMenu,
		headerSize,
		floating,
		popouts,
		snapThreshold,
		messages: {
			...defaultMessages,
			...messages,
		},
		tab,
		icon,
		toolbar,
		menu,
		classes,
	}));

	setDock(dock);

	$effect(() => controller?.connect(dock));

	const maximized = $derived.by(() => {
		const mId = dock.layout.maximized;
		const location = mId ? findStack(dock.layout, mId) : undefined;

		return location?.container.type === "dock" ? location.stack : null;
	});

	const tabIds = $derived(Object.keys(dock.layout.tabs));

	let locations = new Map<string, string>();

	$effect.pre(() => {
		const next = tabLocations(dock.layout);

		for (const [tabId, where] of locations) {
			if (next.get(tabId) !== where) {
				dock.content.park(tabId);
			}
		}

		locations = next;
	});

	$effect(() => {
		tabLocations(dock.layout);
		dock.content.restore();
	});

	function attachRoot(el: HTMLElement) {
		dock.root = el;

		return () => {
			if (dock.root === el) {
				dock.root = null;
			}
		};
	}
</script>

<div
	{...rest}
	class={className}
	role="presentation"
	data-dock-workspace={id}
	data-dragging={dock.drag.source ? "" : undefined}
	onkeydown={dock.keydown}
	ondragover={dock.dragover}
	ondragleave={dock.dragleave}
	ondrop={dock.dropExternal}
	style:--dock-header-size="{headerSize}px"
	style:position="relative"
	style:display="flex"
	style:overflow="hidden"
	style:min-width="0"
	style:min-height="0"
	style:user-select={dock.drag.source ? "none" : undefined}
	{@attach attachRoot}
>
	<div
		data-dock-area
		style:display="flex"
		style:flex="1"
		style:min-width="0"
		style:min-height="0"
	>
		{#if maximized}
			<DockStack stack={maximized} container={{ type: "dock" }} maximized />
		{:else if dock.layout.root?.type === "split"}
			<DockSplit split={dock.layout.root} />
		{:else if dock.layout.root}
			<DockStack stack={dock.layout.root} container={{ type: "dock" }} />
		{:else}
			{@render empty?.()}
		{/if}
	</div>

	{#if floating}
		<FloatingLayer />
	{/if}

	{#each dock.layout.popouts as popout (popout.id)}
		<PopoutWindow {popout} />
	{/each}

	<DropIndicator view="main" />

	<div data-dock-parking hidden {@attach dock.content.parking}>
		<span hidden></span>

		{#each tabIds as tabId (tabId)}
			<div
				data-dock-content={tabId}
				style:display="contents"
				{@attach dock.content.content(tabId)}
			>
				{@render content(dock.layout.tabs[tabId])}
			</div>
		{/each}
	</div>
</div>
