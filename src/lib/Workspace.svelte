<!--
@component
A workspace of tabs in groups. The user can move tabs between groups, resize groups, and move
groups into floating windows or browser windows.

Keyboard shortcuts:
- `F6` and `Shift+F6` move the focus to the next or the previous group.
- `Mod+Alt+Arrow` moves the focus to the nearest group in that direction.
- On a tab, `Alt+Shift+Left` and `Alt+Shift+Right` move the tab in its group.
- On a tab, `Delete` closes the tab.
- On a tab, `Shift+F10` or the Context Menu key opens the context menu of the tab.
-->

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
		/**
		 * The CSS classes for the elements that the workspace renders.
		 */
		classes?: WorkspaceClasses;

		/**
		 * A controller that changes the workspace from outside it. Make it with
		 * `createWorkspaceController`.
		 */
		controller?: WorkspaceController<T>;

		/**
		 * The current layout. Use `bind:layout` to keep the layout in your state. If you do not set
		 * it, the workspace keeps its own layout.
		 */
		layout?: WorkspaceLayout<T>;

		/**
		 * The first layout when `layout` is not set. The workspace reads this value one time, when
		 * it starts. Make it with `createLayout`.
		 */
		defaultLayout?: WorkspaceLayout<T>;

		/**
		 * The height of each group header, in pixels. A collapsed group has this size.
		 *
		 * @default 34
		 */
		headerSize?: number;

		/**
		 * Set to `false` to stop tabs and groups from moving into floating windows.
		 *
		 * @default true
		 */
		floating?: boolean;

		/**
		 * Set to `false` to stop tabs and groups from moving into browser windows.
		 *
		 * @default true
		 */
		popouts?: boolean;

		/**
		 * Set to `false` to remove the group menu.
		 *
		 * @default true
		 */
		menu?: boolean;

		/**
		 * The maximum distance, in pixels, from a split handle to a snap point. In this distance,
		 * the handle moves to the snap point.
		 *
		 * @default 10
		 */
		snapThreshold?: number;

		/**
		 * Replaces some or all of the `defaultMessages`.
		 */
		messages?: Partial<WorkspaceMessages>;

		/**
		 * Returns `true` if the workspace accepts the data that the user drags in. The workspace
		 * calls this function during the drag. Browsers let you read only `data.types` at that
		 * time, not the data.
		 */
		acceptExternal?: (data: DataTransfer) => boolean;

		/**
		 * Called before each layout change. Call `details.cancel()` to stop the change. During a
		 * resize, the workspace calls this function for each step.
		 */
		onLayoutChange?: (layout: WorkspaceLayout<T>, details: WorkspaceChangeDetails) => void;

		/**
		 * Called after a change is complete, for example when the user releases a resize handle.
		 * Save the layout here.
		 */
		onLayoutCommit?: (layout: WorkspaceLayout<T>, details: WorkspaceCommitDetails) => void;

		/**
		 * Makes tabs from data that the user drags in from outside the workspace. If you do not set
		 * it, the workspace does not accept data from outside.
		 */
		onExternalDrop?: ExternalDrop<T>;

		/**
		 * Called when the user opens the context menu of a tab. If you set it, the workspace does
		 * not open its own menu.
		 */
		onTabContextMenu?: (tab: T, details: TabContextMenuDetails) => void;

		/**
		 * Renders the content of a tab. The workspace renders the content one time for each tab,
		 * and moves it when the tab moves, so the content keeps its state.
		 */
		content: Snippet<[T]>;

		/**
		 * Renders the title of a tab. If you do not set it, the tab shows `title`.
		 */
		tab?: Snippet<[T]>;

		/**
		 * Renders an icon from its name. If you do not set it, the controls show no icons.
		 */
		icon?: Snippet<[WorkspaceIcon]>;

		/**
		 * Renders the toolbar of each group. The second argument renders the default buttons.
		 */
		toolbar?: Snippet<[ToolbarContext<T>, Snippet]>;

		/**
		 * Renders in the docked area when no group is docked.
		 */
		empty?: Snippet;
	}

	let {
		class: className,
		classes,
		layout = $bindable(),
		defaultLayout,
		menu = true,
		controller,
		headerSize = 34,
		floating = true,
		popouts = true,
		snapThreshold = 10,
		messages,
		acceptExternal,
		onLayoutChange,
		onLayoutCommit,
		onExternalDrop,
		onTabContextMenu,
		content,
		tab,
		icon,
		toolbar,
		empty,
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
