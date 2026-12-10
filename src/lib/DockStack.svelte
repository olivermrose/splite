<script lang="ts">
	import { keepFocus } from "@ui-sdk/core";
	import {
		createMenuController,
		Menu,
		MenuContent,
		MenuItem,
		MenuSeparator,
		MenuSub,
		MenuSubContent,
		MenuSubTrigger,
		MenuTrigger,
	} from "@ui-sdk/svelte/menu";
	import { Tabs, TabsList, TabsPanel, TabsTab } from "@ui-sdk/svelte/tabs";
	import { Toggle } from "@ui-sdk/svelte/toggle";
	import { Toolbar, ToolbarButton } from "@ui-sdk/svelte/toolbar";
	import type { Snippet } from "svelte";

	import type { Container, Orientation, StackNode } from "./model/index.js";
	import type { ToolbarContext } from "./options.js";

	import { getDock } from "./dock.svelte.js";
	import { findTab, stacks } from "./model/index.js";

	interface Props {
		stack: StackNode;
		container: Container;
		collapsed?: boolean;
		collapsible?: boolean;
		axis?: Orientation;
		maximized?: boolean;
		grip?: Snippet;
		onheaderpointerdown?: (event: PointerEvent, header: HTMLElement) => void;
	}

	let {
		stack,
		container,
		collapsed = false,
		collapsible = false,
		axis,
		maximized = false,
		grip,
		onheaderpointerdown,
	}: Props = $props();

	const dock = getDock();
	const menu = createMenuController<string>();

	const label = $derived(dock.stackLabel(stack.id));
	const docked = $derived(container.type === "dock");
	const canMaximize = $derived(docked && (maximized || dock.layout.root?.type === "split"));
	const panels = $derived(stack.tabs.toSorted());
	const others = $derived(
		[...stacks(dock.layout)].filter(
			(location) =>
				location.stack.id !== stack.id &&
				!(dock.layout.maximized && location.container.type === "dock"),
		),
	);

	const canCollapse = $derived(collapsible && docked && !maximized);
	const canFloat = $derived(
		docked && dock.options.floating && dock.canDetach({ type: "stack", id: stack.id }, "float"),
	);
	const canPopout = $derived(
		container.type !== "popout" &&
			dock.options.popouts &&
			dock.canDetach({ type: "stack", id: stack.id }, "popout"),
	);

	const group: ToolbarContext = $derived({
		stack,
		container,
		label,
		activeTab: stack.active ? dock.tab(stack.active) : undefined,
		collapsed,
		maximized,
		axis,
		canDock: !docked,
		canCollapse,
		canMaximize,
		canFloat,
		canPopout,
		dock: (event) => container.type !== "dock" && dock.dock(container.id, undefined, event),
		toggleCollapsed: (event) => canCollapse && dock.toggleCollapsed(stack.id, event),
		toggleMaximized: (event) => canMaximize && toggleMaximized(event),
		float: (event) => canFloat && dock.float({ type: "stack", id: stack.id }, event),
		popout: (event) => canPopout && dock.popout({ type: "stack", id: stack.id }, event),
		openMenu: (anchor) => {
			if (dock.options.menu) {
				void menu.open({ payload: stack.active ?? undefined, anchor, focus: "first" });
			}
		},
	});

	function toolbarKey(el: Element) {
		return el.getAttribute("data-action") ?? el.getAttribute("aria-label");
	}

	// Maximizing renders the group somewhere else, so the control that had focus is replaced.
	// Focus goes to the new group's control with the same data-action or label, else its tab.
	function toggleMaximized(event?: Event) {
		const id = stack.id;
		const active = stack.active;
		const focused = dock.root?.ownerDocument.activeElement;
		const inToolbar =
			focused?.closest("[data-dock-toolbar]") &&
			focused.closest("[data-dock-stack]")?.getAttribute("data-dock-stack") === id;
		const key = inToolbar && focused ? toolbarKey(focused) : null;

		if (!dock.toggleMaximized(id, event)) {
			return false;
		}

		if (inToolbar) {
			keepFocus(() => {
				const toolbar = dock.root?.querySelector(
					`[data-dock-stack="${CSS.escape(id)}"] [data-dock-toolbar]`,
				);
				const match = [
					...(toolbar?.querySelectorAll<HTMLElement>("[data-action], [aria-label]") ??
						[]),
				].find((el) => key !== null && toolbarKey(el) === key);

				return match ?? (active ? dock.tabElement(active) : undefined);
			});
		}

		return true;
	}

	$effect(() => {
		if (!dock.options.menu) {
			return;
		}

		return dock.registerMenu(stack.id, (tab, anchor) => {
			void menu.open({ payload: tab, anchor, focus: "first" });
		});
	});

	function isControl(target: EventTarget | null) {
		return Boolean(
			(target as Element | null)?.closest("[data-dock-tab], button, input, [role='toolbar']"),
		);
	}

	function headerDown(event: PointerEvent) {
		if (isControl(event.target)) {
			return;
		}

		const header = event.currentTarget as HTMLElement;

		if (onheaderpointerdown) {
			onheaderpointerdown(event, header);
		} else if (docked && !maximized) {
			dock.drag.start({ type: "stack", id: stack.id }, event, header);
		}
	}

	function isClose(event: Event) {
		return Boolean((event.target as Element | null)?.closest("[data-dock-close]"));
	}

	function tabDown(tab: string, event: PointerEvent) {
		if (isClose(event)) {
			return;
		}

		dock.drag.start({ type: "tab", id: tab }, event, event.currentTarget as HTMLElement);
	}

	function tabClick(tab: string, event: MouseEvent) {
		if (!isClose(event)) {
			return;
		}

		event.preventDefault();
		dock.close(tab, event);
	}

	function tabAuxClick(tab: string, event: MouseEvent) {
		if (event.button !== 1) {
			return;
		}

		event.preventDefault();
		dock.close(tab, event);
	}

	function tabContextMenu(tab: string, event: MouseEvent) {
		if (!dock.options.menu) {
			return;
		}

		event.preventDefault();

		void menu.open({
			payload: tab,
			anchor: { x: event.clientX, y: event.clientY },
			focus: "first",
		});
	}

	function menuTab() {
		const payload = menu.getPayload();

		return payload && findTab(dock.layout, payload)?.stack.id === stack.id
			? payload
			: stack.active;
	}

	function focus(id: string) {
		return keepFocus(() => dock.tabElement(id));
	}

	function action(value: string) {
		const tab = menuTab();

		if (!tab) {
			return;
		}

		const event = undefined;
		const index = stack.tabs.indexOf(tab);

		if (value === "close") {
			return dock.close(tab);
		}

		if (value === "close-others") {
			return (dock.closeOthers(tab), focus(tab));
		}

		if (value === "move-left") {
			return dock.move(
				tab,
				{
					type: "stack",
					stack: stack.id,
					index: index - 1,
				},
				event,
				{
					focus: true,
				},
			);
		}

		if (value === "move-right") {
			return dock.move(
				tab,
				{
					type: "stack",
					stack: stack.id,
					index: index + 2,
				},
				event,
				{
					focus: true,
				},
			);
		}

		if (value === "split-right") {
			return dock.move(
				tab,
				{
					type: "split",
					node: stack.id,
					side: "right",
				},
				event,
				{
					focus: true,
				},
			);
		}

		if (value === "split-down") {
			return dock.move(
				tab,
				{
					type: "split",
					node: stack.id,
					side: "bottom",
				},
				event,
				{
					focus: true,
				},
			);
		}

		if (value.startsWith("move-to:")) {
			return dock.move(
				tab,
				{
					type: "stack",
					stack: value.slice("move-to:".length),
				},
				event,
				{
					focus: true,
				},
			);
		}

		if (value === "float") {
			return dock.float({ type: "tab", id: tab });
		}

		if (value === "popout") {
			return dock.popout({ type: "tab", id: tab });
		}

		if (value === "collapse") {
			return (dock.toggleCollapsed(stack.id), focus(tab));
		}

		if (value === "maximize") {
			return (dock.toggleMaximized(stack.id), focus(tab));
		}

		if (value === "float-group") {
			return dock.float({ type: "stack", id: stack.id });
		}

		if (value === "popout-group") {
			return dock.popout({ type: "stack", id: stack.id });
		}

		if (value === "dock" && container.type !== "dock") {
			return (dock.dock(container.id), focus(tab));
		}
	}
</script>

<div
	class={dock.classes.stack}
	data-dock-stack={stack.id}
	data-dock-container={container.type}
	data-collapsed={collapsed ? "" : undefined}
	data-axis={collapsed ? axis : undefined}
	data-maximized={maximized ? "" : undefined}
	style:display="flex"
	style:flex-direction="column"
	style:flex="1"
	style:min-width="0"
	style:min-height="0"
	{@attach dock.stackElement(stack.id)}
>
	<Tabs
		value={stack.active}
		onValueChange={(value, details) => {
			if (value === null || !dock.activate(value, details.event, details.source)) {
				details.cancel();
			}
		}}
		style="display: flex; flex-direction: column; flex: 1; min-width: 0; min-height: 0"
	>
		<!-- svelte-ignore a11y_no_static_element_interactions -->
		<div
			class={dock.classes.header}
			data-dock-header
			style:display="flex"
			style:flex-shrink="0"
			style:block-size="{dock.options.headerSize}px"
			onpointerdown={headerDown}
		>
			{@render grip?.()}

			<TabsList
				class={dock.classes.tabList}
				aria-label={label}
				data-dock-tabbar={stack.id}
				style="display: flex; min-width: 0"
			>
				{#each stack.tabs as id (id)}
					{const tab = $derived(dock.tab(id))}

					<TabsTab
						class={dock.classes.tab}
						title={tab?.title}
						value={id}
						data-dock-tab={id}
						onpointerdown={(event) => tabDown(id, event)}
						onclick={(event) => tabClick(id, event)}
						onauxclick={(event) => tabAuxClick(id, event)}
						oncontextmenu={(event) => tabContextMenu(id, event)}
						onkeydown={(event) => dock.tabKeydown(id, event)}
						style="touch-action: none"
					>
						<span class={dock.classes.tabTitle} data-dock-tab-title>
							{#if dock.renderTab && tab}
								{@render dock.renderTab(tab)}
							{:else}
								{tab?.title ?? id}
							{/if}
						</span>

						{#if tab?.closable !== false}
							<span class={dock.classes.tabClose} data-dock-close aria-hidden="true">
								{@render dock.renderIcon?.("close")}
							</span>
						{/if}
					</TabsTab>
				{/each}
			</TabsList>

			<div data-dock-fill style:flex="1" style:min-width="0"></div>

			<Toolbar
				class={dock.classes.toolbar}
				aria-label={`${label} actions`}
				data-dock-toolbar
				style="display: flex; flex-shrink: 0"
			>
				{#if dock.renderToolbar}
					{@render dock.renderToolbar(group, defaults)}
				{:else}
					{@render defaults()}
				{/if}
			</Toolbar>
		</div>

		<div
			class={dock.classes.body}
			hidden={collapsed || undefined}
			data-dock-body={stack.id}
			style:position="relative"
			style:flex="1"
			style:min-height="0"
		>
			{#each panels as id (id)}
				<TabsPanel value={id} keepMounted>
					{#snippet render({ props })}
						<div
							{...props}
							class={dock.classes.panel}
							data-dock-panel
							style:position="absolute"
							style:inset="0"
							style:overflow="auto"
							{@attach dock.content.slot(id)}
						></div>
					{/snippet}
				</TabsPanel>
			{/each}
		</div>
	</Tabs>

	{#if dock.options.menu}
		<Menu controller={menu} onAction={(value) => void action(value)}>
			<MenuContent
				class={dock.classes.menu}
				data-dock-menu
				finalFocus={() => dock.tabElement(menuTab() ?? "")}
			>
				{#snippet children(state)}
					{const tab = $derived(
						typeof state.payload === "string" && stack.tabs.includes(state.payload)
							? state.payload
							: stack.active,
					)}

					{const data = $derived(tab ? dock.tab(tab) : undefined)}
					{const index = $derived(tab ? stack.tabs.indexOf(tab) : -1)}

					{#if data && data.closable !== false}
						<MenuItem class={dock.classes.menuItem} value="close">
							Close {data.title}
						</MenuItem>
					{/if}

					{#if stack.tabs.length > 1}
						<MenuItem class={dock.classes.menuItem} value="close-others">
							Close others
						</MenuItem>

						<MenuSeparator />
					{/if}

					{#if index > 0}
						<MenuItem class={dock.classes.menuItem} value="move-left"
							>Move left</MenuItem
						>
					{/if}

					{#if index >= 0 && index < stack.tabs.length - 1}
						<MenuItem class={dock.classes.menuItem} value="move-right"
							>Move right</MenuItem
						>
					{/if}

					{#if docked && !maximized && stack.tabs.length > 1}
						<MenuItem class={dock.classes.menuItem} value="split-right">
							Split right
						</MenuItem>

						<MenuItem class={dock.classes.menuItem} value="split-down"
							>Split down</MenuItem
						>
					{/if}

					{#if others.length > 0}
						<MenuSub>
							<MenuSubTrigger class={dock.classes.menuItem}>Move to</MenuSubTrigger>

							<MenuSubContent class={dock.classes.menu} data-dock-menu>
								{#each others as other (other.stack.id)}
									<MenuItem
										class={dock.classes.menuItem}
										value={`move-to:${other.stack.id}`}
										>{dock.stackLabel(other.stack.id)}</MenuItem
									>
								{/each}
							</MenuSubContent>
						</MenuSub>
					{/if}

					{#if data && dock.options.floating && data.floatable !== false && !(container.type === "floating" && stack.tabs.length === 1)}
						<MenuItem class={dock.classes.menuItem} value="float">
							Float {data.title}
						</MenuItem>
					{/if}

					{#if data && dock.options.popouts && data.popoutable !== false && !(container.type === "popout" && stack.tabs.length === 1)}
						<MenuItem class={dock.classes.menuItem} value="popout">
							Open {data.title} in new window
						</MenuItem>
					{/if}

					<MenuSeparator />

					{#if collapsible && docked && !maximized}
						<MenuItem class={dock.classes.menuItem} value="collapse">
							{collapsed ? "Expand" : "Collapse"}
							{label}
						</MenuItem>
					{/if}

					{#if canMaximize}
						<MenuItem class={dock.classes.menuItem} value="maximize">
							{maximized ? "Restore" : "Maximize"}
							{label}
						</MenuItem>
					{/if}

					{#if docked && dock.options.floating && dock.canDetach({ type: "stack", id: stack.id }, "float")}
						<MenuItem class={dock.classes.menuItem} value="float-group">
							Float {label}
						</MenuItem>
					{/if}

					{#if container.type !== "popout" && dock.options.popouts && dock.canDetach({ type: "stack", id: stack.id }, "popout")}
						<MenuItem class={dock.classes.menuItem} value="popout-group">
							Open {label} in new window
						</MenuItem>
					{/if}

					{#if container.type !== "dock"}
						<MenuItem class={dock.classes.menuItem} value="dock">
							Dock {label}
						</MenuItem>
					{/if}
				{/snippet}
			</MenuContent>
		</Menu>
	{/if}
</div>

{#snippet defaults()}
	{#if group.canDock}
		<ToolbarButton
			class={dock.classes.action}
			aria-label={`Dock ${label}`}
			data-action="dock"
			onclick={(event) => group.dock(event)}
		>
			{@render dock.renderIcon?.("dock")}
		</ToolbarButton>
	{/if}

	{#if group.canCollapse}
		<Toggle
			class={dock.classes.action}
			pressed={collapsed}
			aria-label={`Collapse ${label}`}
			data-action="collapse"
			onPressedChange={(_pressed, details) => {
				if (!group.toggleCollapsed(details.event)) {
					details.cancel();
				}
			}}
		>
			{@render dock.renderIcon?.(collapsed ? "expand" : "collapse")}
		</Toggle>
	{/if}

	{#if group.canMaximize}
		<Toggle
			class={dock.classes.action}
			pressed={maximized}
			aria-label={`Maximize ${label}`}
			data-action="maximize"
			onPressedChange={(_pressed, details) => {
				if (!group.toggleMaximized(details.event)) {
					details.cancel();
				}
			}}
		>
			{@render dock.renderIcon?.(maximized ? "restore" : "maximize")}
		</Toggle>
	{/if}

	{#if dock.options.menu}
		<ToolbarButton>
			{#snippet render({ props })}
				<MenuTrigger
					{...props}
					class={dock.classes.action}
					controller={menu}
					payload={stack.active ?? undefined}
					aria-label={`More actions for ${label}`}
					data-action="more"
				>
					{@render dock.renderIcon?.("more")}
				</MenuTrigger>
			{/snippet}
		</ToolbarButton>
	{/if}
{/snippet}
