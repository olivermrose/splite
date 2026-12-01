import {
	createChange,
	createController,
	definePrimitive,
	idPart,
	sourceOf,
	type ChangeDetails,
	type ChangeSource,
	type PrimitiveOptions,
} from "@ui-sdk/core";
import {
	addTab,
	closeTab,
	closeTabset,
	collapseTabset,
	expandTabset,
	findTabset,
	floatTab,
	floatTabset,
	raiseFloatingTabset,
	findTabsetContainingTab,
	findTab,
	getModelIndex,
	getRemovedTabs,
	getReplacementTabId,
	maximizeTabset,
	moveTab,
	moveTabset,
	reorderTab,
	resizeSplit,
	restoreTabset,
	selectTab,
	setSplitLayout,
	toModel,
	toModelSides,
	updateRecentTabIds,
	updateTab,
	updateTabset,
	type AddTabOptions,
	type DragNode,
	type DragSource,
	type FloatingTabsetRect,
	type Layout,
	type TabChanges,
	type TabDropTarget,
	type TabNode,
	type TabRemovalSelectionBehavior,
	type TabsetChanges,
	type WorkspaceChangeReason,
	type WorkspaceModel,
	type WorkspaceModelInput,
} from "./model/index";
import {
	applyDrop,
	isDropDisabled,
	nodeOf,
	refusesAllDrops,
	type CopyTab,
	type CopyTabset,
	type DisableDrop,
	type DropOrigin,
	type DropSource,
} from "./drag/drop";
import { isControlWithin, isHTMLElement, isRightToLeft, ownElements, ownerOf } from "./dom";
import type { ExternalDragOptions, ExternalDragResult } from "./drag/dragging.svelte";
import { getDefaultFloatingRect } from "./floating/geometry";
import { isTabCloseDisabled, isTabDragDisabled } from "./state";
import type { TabListOverflowOptions, TabLists } from "./tab-list/tab-lists.svelte";

/**
 * What `onModelChange` receives after the model: why it changed, the model
 * before, and any tabs it removes.
 */
export type WorkspaceModelChangeDetails = ChangeDetails<WorkspaceChangeReason> & {
	previous: WorkspaceModel;
	removedTabs: TabNode[];
};

export interface WorkspaceChangeOptions {
	event?: Event;
	/**
	 * Who caused it, when there's no event to tell, like the end of a drag.
	 */
	source?: ChangeSource;
}

export interface WorkspaceOptions extends PrimitiveOptions {
	/**
	 * The layout. Pass it, or bind it with `bind:model`, to control the
	 * workspace.
	 */
	model?: WorkspaceModel;
	/**
	 * The layout at first, when uncontrolled. Ids of splits and tabsets may be
	 * left out.
	 */
	defaultModel?: WorkspaceModelInput;
	/**
	 * Runs before every change to the model. `details.cancel()` keeps the model
	 * as it is.
	 */
	onModelChange?: (model: WorkspaceModel, details: WorkspaceModelChangeDetails) => void;
	/**
	 * Locks the arrangement: no resizing, closing, collapsing or reordering.
	 * Tabs can still be selected and maximized.
	 */
	disabled?: boolean;
	/**
	 * Turns off reordering tabs with Ctrl+Shift+PageUp and PageDown.
	 */
	disableReorder?: boolean;
	/**
	 * Which tab is selected when the selected one closes: the one beside it, or
	 * the one selected before it.
	 */
	tabRemovalSelectionBehavior?: TabRemovalSelectionBehavior;
	/**
	 * Refuses drops: `true` refuses all of them, and keyboard reordering; a
	 * function decides each one.
	 */
	disableDrop?: DisableDrop;
	/**
	 * Makes the copy a copy drag drops, with the copy key held: Ctrl, or Option
	 * on Apple platforms. Return `null` to move instead.
	 */
	copyTab?: CopyTab;
	/**
	 * Makes the copy of a dragged tabset. Return `null` to move instead.
	 */
	copyTabset?: CopyTabset;
	/**
	 * Lets tabs move between workspaces that share it, in other windows and
	 * browser tabs too.
	 */
	dragGroup?: string;
	/**
	 * Keeps drags between workspaces within this page and its popouts.
	 */
	disableDragBetweenApps?: boolean;
	/**
	 * Sent along with tabs dragged out of this workspace, for `disableDrop` and
	 * `onModelChange` elsewhere. It must survive `structuredClone` to reach
	 * other pages.
	 */
	dragSourceInfo?: unknown;
	/**
	 * Changes the workspace from anywhere. Create one with
	 * `createWorkspaceController()`.
	 */
	controller?: WorkspaceController;
}

/**
 * What the workspace's elements provide, which the model alone can't.
 */
export interface WorkspaceDom {
	isRightToLeft: () => boolean;
	defaultFloatingRect: (
		tabsetId: string | undefined,
		rect: Partial<FloatingTabsetRect> | undefined,
	) => FloatingTabsetRect;
	startExternalDrag: (
		event: PointerEvent,
		options: ExternalDragOptions,
	) => Promise<ExternalDragResult>;
	tabLists: TabLists;
}

/**
 * Changes and reads a workspace. Every write returns whether the model changed.
 */
export interface WorkspaceController {
	getModel: () => WorkspaceModel;
	getActiveTabsetId: () => string | undefined;
	setModel: (input: WorkspaceModelInput, options?: WorkspaceChangeOptions) => boolean;
	addTab: (tab: TabNode, add?: AddTabOptions, options?: WorkspaceChangeOptions) => boolean;
	selectTab: (tabId: string, options?: WorkspaceChangeOptions) => boolean;
	closeTab: (tabId: string, options?: WorkspaceChangeOptions) => boolean;
	closeTabset: (tabsetId: string, options?: WorkspaceChangeOptions) => boolean;
	collapseTabset: (tabsetId: string, options?: WorkspaceChangeOptions) => boolean;
	expandTabset: (tabsetId: string, options?: WorkspaceChangeOptions) => boolean;
	maximizeTabset: (tabsetId: string, options?: WorkspaceChangeOptions) => boolean;
	restoreTabset: (options?: WorkspaceChangeOptions) => boolean;
	moveTab: (tabId: string, target: TabDropTarget, options?: WorkspaceChangeOptions) => boolean;
	moveTabset: (
		tabsetId: string,
		target: TabDropTarget,
		options?: WorkspaceChangeOptions,
	) => boolean;
	updateTab: (tabId: string, changes: TabChanges, options?: WorkspaceChangeOptions) => boolean;
	updateTabset: (
		tabsetId: string,
		changes: TabsetChanges,
		options?: WorkspaceChangeOptions,
	) => boolean;
	resizeSplit: (
		splitId: string,
		sizes: Record<string, number | string>,
		options?: WorkspaceChangeOptions,
	) => boolean;
	/**
	 * Moves a tab into a new floating tabset, at `rect` or offset from where
	 * its tabset is.
	 */
	floatTab: (
		tabId: string,
		rect?: Partial<FloatingTabsetRect>,
		options?: WorkspaceChangeOptions,
	) => boolean;
	/**
	 * Floats a tabset, at `rect` or offset from where it is.
	 */
	floatTabset: (
		tabsetId: string,
		rect?: Partial<FloatingTabsetRect>,
		options?: WorkspaceChangeOptions,
	) => boolean;
	/**
	 * Follows a press like a dragged tab, and adds `tab` where it's released.
	 */
	startExternalDrag: WorkspaceDom["startExternalDrag"];
	getTabListFreeSpace: (tabsetId: string) => number | undefined;
	getTabListOverflow: (
		tabsetId: string,
		options?: TabListOverflowOptions,
	) => string[] | undefined;
	subscribeToTabListFreeSpace: (
		tabsetId: string,
		listener: (value: number | undefined) => void,
	) => () => void;
	subscribeToTabListOverflow: (
		tabsetId: string,
		listener: (value: string[] | undefined) => void,
		options?: TabListOverflowOptions,
	) => () => void;
}

interface State {
	model: WorkspaceModel;
	activeTabsetId: string | undefined;
	disabled: boolean;
	disableReorder: boolean;

	/**
	 * A tab that takes focus once it renders, after a close or a reorder moves
	 * it.
	 */
	focus: string | null;
}

interface TabProps {
	value: string;
}

interface ListProps {
	value: string;
	orientation?: "horizontal" | "vertical";
}

interface TabSlotState {
	selected: boolean;
	disabled: boolean;
}

/**
 * The parts of a slot handler's context that `activateTabsetOf` reads.
 */
interface ActivateContext {
	api: ActivateApi;
	el?: HTMLElement | null;
}

interface ActivateApi {
	internal: ActivateInternal;
}

interface ActivateInternal {
	activate: (tabsetId: string) => void;
}

/**
 * How a drop came about, for `internal.drop`.
 */
export interface DropOptions {
	source: DropSource;
	isCopy?: boolean;
	canMove?: boolean;
	event?: Event | undefined;
	origin?: DropOrigin | undefined;
}

function tabElementId(id: string, tabId: string) {
	return `${id}-tab-${idPart(tabId)}`;
}

function panelElementId(id: string, tabId: string) {
	return `${id}-panel-${idPart(tabId)}`;
}

/**
 * Makes the tabset an event happened in the active one, if it's this
 * workspace's own rather than a nested workspace's.
 */
function activateTabsetOf(event: Event, { api, el }: ActivateContext) {
	const tabset =
		el && isHTMLElement(event.target)
			? ownerOf(event.target, "[data-tabset-id]", el)
			: undefined;

	if (tabset) {
		api.internal.activate(tabset.dataset.tabsetId!);
	}
}

function tabsOfList(el: HTMLElement) {
	const list = el.closest("[data-tab-list]");

	return list ? ownElements(list, "[data-tab]", "[data-tab-list]") : [el];
}

export const workspace = definePrimitive({
	name: "workspace",
	options: {
		model: "value",
		defaultModel: "value",
		onModelChange: "callback",
		disabled: "boolean",
		disableReorder: "boolean",
		tabRemovalSelectionBehavior: "string",
		disableDrop: "value",
		copyTab: "value",
		copyTabset: "value",
		dragGroup: "string",
		disableDragBetweenApps: "boolean",
		dragSourceInfo: "value",
		controller: "value",
	},
	controlled: ["model"],
	state: (options: WorkspaceOptions): State => {
		const model = options.model ?? toModel(options.defaultModel);

		return {
			model: updateRecentTabIds(model, options.tabRemovalSelectionBehavior ?? "adjacent"),
			activeTabsetId: undefined,
			disabled: options.disabled ?? false,
			disableReorder: options.disableReorder ?? false,
			focus: null,
		};
	},
	sync: (options) => ({
		...(options.model === undefined ? {} : { model: options.model }),
		disabled: options.disabled ?? false,
		disableReorder: options.disableReorder ?? false,
	}),
	api: (context) => {
		const { store } = context;
		const change = createChange(context);

		/**
		 * Runs every model change, so `onModelChange` sees it and can cancel
		 * it.
		 */
		function update(
			reason: WorkspaceChangeReason,
			operation: (model: WorkspaceModel) => WorkspaceModel,
			{ event, source }: WorkspaceChangeOptions = {},
		) {
			const behavior = context.options().tabRemovalSelectionBehavior ?? "adjacent";
			const previous = updateRecentTabIds(store.get().model, behavior);
			const updated = operation(previous);
			if (updated === previous) {
				return false;
			}

			const next = updateRecentTabIds(updated, behavior);
			// ui-sdk's shared vocabulary gives these two no event, so pass who caused them instead.
			const eventless = reason === "restore" || reason === "resize";

			return change("model", next, {
				reason,
				event: eventless ? undefined : event,
				source: source ?? (eventless && event ? sourceOf(event) : undefined),
				previous: store.get().model,
				removedTabs: getRemovedTabs(store.get().model, next),
			});
		}

		function tabsetOf(tabId: string) {
			return findTabsetContainingTab(store.get().model, tabId);
		}

		let dom: WorkspaceDom | undefined;

		function dropDisabled(
			node: DragNode,
			target: TabDropTarget,
			isCopy: boolean,
			source: DropSource,
			origin?: DropOrigin,
		) {
			const { disableDrop } = context.options();
			const { disabled, model } = store.get();

			return isDropDisabled({
				disabled,
				disableDrop,
				model,
				node,
				target,
				isCopy,
				source,
				origin,
			});
		}

		/**
		 * Targets come in screen sides; the model's functions take `children`
		 * order.
		 */
		function inModelOrder(target: TabDropTarget) {
			return toModelSides(target, dom?.isRightToLeft() ?? false);
		}

		function float(
			operation: (model: WorkspaceModel, rect: FloatingTabsetRect) => WorkspaceModel,
			sourceTabsetId: string | undefined,
			rect: Partial<FloatingTabsetRect> | undefined,
			options?: WorkspaceChangeOptions,
		) {
			const resolved = dom
				? dom.defaultFloatingRect(sourceTabsetId, rect)
				: getDefaultFloatingRect(null, undefined, rect);

			return update("float", (model) => operation(model, resolved), options);
		}

		function isMaximized(tabsetId: string) {
			return store.get().model.maximizedTabsetId === tabsetId;
		}

		function select(tabId: string, event?: Event) {
			const state = store.get();
			const tabset = tabsetOf(tabId);
			if (!tabset) {
				return false;
			}

			if (tabset.collapsed && !state.disabled) {
				return update(
					"expand",
					(model) => expandTabset(selectTab(model, tabId), tabset.id),
					{
						event,
					},
				);
			}

			if (tabset.selectedId === tabId) {
				if (state.disabled || isMaximized(tabset.id)) {
					return false;
				}

				return update("collapse", (model) => collapseTabset(model, tabset.id), { event });
			}

			return update("select", (model) => selectTab(model, tabId), { event });
		}

		function canClose(tabId: string) {
			const tab = findTab(store.get().model, tabId);

			return !!tab && !isTabCloseDisabled(store.get(), tab);
		}

		function refusesDrops() {
			return refusesAllDrops({
				disabled: store.get().disabled,
				disableDrop: context.options().disableDrop,
			});
		}

		/**
		 * Whether a tab can move with Ctrl+Shift+PageUp and PageDown, if
		 * there's room.
		 */
		function canReorder(tabId: string) {
			const state = store.get();
			const tab = findTab(state.model, tabId);

			return (
				!!tab && !isTabDragDisabled(state, tab) && !state.disableReorder && !refusesDrops()
			);
		}

		function close(tabId: string, event?: Event) {
			const tabset = tabsetOf(tabId);
			if (!tabset || !canClose(tabId)) {
				return false;
			}

			const index = tabset.tabs.findIndex((each) => each.id === tabId);
			const focusId =
				tabset.selectedId === tabId
					? getReplacementTabId(tabset, tabId)
					: (tabset.tabs[index + 1] ?? tabset.tabs[index - 1])?.id;
			const closed = update("close", (model) => closeTab(model, tabId), { event });
			if (closed && focusId) {
				store.set({ focus: focusId });
			}

			return closed;
		}

		function reorder(tabId: string, offset: -1 | 1, event: KeyboardEvent) {
			const tabset = tabsetOf(tabId);
			const tab = tabset?.tabs.find((each) => each.id === tabId);
			if (!tabset || !tab || !canReorder(tabId)) {
				return false;
			}

			event.preventDefault();

			const next = tabset.tabs.indexOf(tab) + offset;
			if (next < 0 || next >= tabset.tabs.length) {
				return false;
			}

			const target = { index: offset < 0 ? next : next + 1, tabsetId: tabset.id };
			if (dropDisabled({ type: "tab", tab }, target, false, "local")) {
				return false;
			}

			const moved = update("move", (model) => reorderTab(model, tabId, offset), { event });
			if (moved) {
				store.set({ focus: tabId });
			}

			return moved;
		}

		function keydown(event: KeyboardEvent, tabId: string, el: HTMLElement) {
			if (event.target !== el || event.defaultPrevented) {
				return;
			}

			const tabs = tabsOfList(el);
			const at = tabs.indexOf(el);
			const vertical =
				el.closest("[data-tab-list]")?.getAttribute("aria-orientation") === "vertical";
			const rtl = isRightToLeft(el);
			const next = vertical ? "ArrowDown" : rtl ? "ArrowLeft" : "ArrowRight";
			const previous = vertical ? "ArrowUp" : rtl ? "ArrowRight" : "ArrowLeft";

			function focusAt(index: number) {
				event.preventDefault();
				tabs[(index + tabs.length) % tabs.length]?.focus();
			}

			if (event.ctrlKey && event.shiftKey && !event.altKey && !event.metaKey) {
				if (event.key === "PageUp") {
					return void reorder(tabId, -1, event);
				}

				if (event.key === "PageDown") {
					return void reorder(tabId, 1, event);
				}
			}

			if (event.altKey || event.ctrlKey || event.metaKey) {
				return;
			}

			switch (event.key) {
				case next:
					return focusAt(at + 1);
				case previous:
					return focusAt(at - 1);
				case "Home":
					return focusAt(0);
				case "End":
					return focusAt(tabs.length - 1);
				case "Enter":
				case " ":
					event.preventDefault();
					return void select(tabId, event);
				case "Delete":
				case "Backspace":
					if (!canClose(tabId)) {
						return;
					}

					event.preventDefault();
					return void close(tabId, event);
			}
		}

		const api = {
			getModel: () => store.get().model,
			getActiveTabsetId() {
				const { activeTabsetId, model } = store.get();

				return activeTabsetId && findTabset(model, activeTabsetId)
					? activeTabsetId
					: undefined;
			},
			/**
			 * Replaces the whole layout.
			 */
			setModel: (input: WorkspaceModelInput, options?: WorkspaceChangeOptions) =>
				update("set-model", () => toModel(input), options),
			/**
			 * Adds a tab, or selects it if it's already there.
			 */
			addTab(
				tab: TabNode,
				{ tabsetId, ...rest }: AddTabOptions = {},
				options?: WorkspaceChangeOptions,
			) {
				const exists = getModelIndex(store.get().model).tabsById.has(tab.id);

				return update(
					exists ? "select" : "add",
					(model) =>
						addTab(model, tab, {
							...rest,
							tabsetId: tabsetId ?? api.getActiveTabsetId(),
							target: rest.target && inModelOrder(rest.target),
						}),
					options,
				);
			},
			selectTab: (tabId: string, options?: WorkspaceChangeOptions) =>
				update("select", (model) => selectTab(model, tabId), options),
			closeTab: (tabId: string, options?: WorkspaceChangeOptions) =>
				update("close", (model) => closeTab(model, tabId), options),
			closeTabset: (tabsetId: string, options?: WorkspaceChangeOptions) =>
				update("close", (model) => closeTabset(model, tabsetId), options),
			collapseTabset: (tabsetId: string, options?: WorkspaceChangeOptions) =>
				update("collapse", (model) => collapseTabset(model, tabsetId), options),
			expandTabset: (tabsetId: string, options?: WorkspaceChangeOptions) =>
				update("expand", (model) => expandTabset(model, tabsetId), options),
			maximizeTabset: (tabsetId: string, options?: WorkspaceChangeOptions) =>
				update("maximize", (model) => maximizeTabset(model, tabsetId), options),
			restoreTabset: (options?: WorkspaceChangeOptions) =>
				update("restore", (model) => restoreTabset(model), options),
			moveTab: (tabId: string, target: TabDropTarget, options?: WorkspaceChangeOptions) =>
				update("move", (model) => moveTab(model, tabId, inModelOrder(target)), options),
			moveTabset: (
				tabsetId: string,
				target: TabDropTarget,
				options?: WorkspaceChangeOptions,
			) =>
				update(
					"move",
					(model) => moveTabset(model, tabsetId, inModelOrder(target)),
					options,
				),
			updateTab: (tabId: string, changes: TabChanges, options?: WorkspaceChangeOptions) =>
				update("update", (model) => updateTab(model, tabId, changes), options),
			updateTabset: (
				tabsetId: string,
				changes: TabsetChanges,
				options?: WorkspaceChangeOptions,
			) => update("update", (model) => updateTabset(model, tabsetId, changes), options),
			floatTab: (
				tabId: string,
				rect?: Partial<FloatingTabsetRect>,
				options?: WorkspaceChangeOptions,
			) =>
				float(
					(model, at) => floatTab(model, tabId, at),
					tabsetOf(tabId)?.id,
					rect,
					options,
				),
			floatTabset: (
				tabsetId: string,
				rect?: Partial<FloatingTabsetRect>,
				options?: WorkspaceChangeOptions,
			) => float((model, at) => floatTabset(model, tabsetId, at), tabsetId, rect, options),
			startExternalDrag: (event: PointerEvent, options: ExternalDragOptions) =>
				dom?.startExternalDrag(event, options) ?? Promise.resolve(null),
			getTabListFreeSpace: (tabsetId: string) => dom?.tabLists.freeSpace.get(tabsetId),
			getTabListOverflow: (tabsetId: string, options?: TabListOverflowOptions) =>
				dom?.tabLists.overflowOf(tabsetId, options),
			subscribeToTabListFreeSpace: (
				tabsetId: string,
				listener: (value: number | undefined) => void,
			) => dom?.tabLists.freeSpace.subscribe(tabsetId, listener) ?? (() => {}),
			subscribeToTabListOverflow: (
				tabsetId: string,
				listener: (value: string[] | undefined) => void,
				options?: TabListOverflowOptions,
			) => dom?.tabLists.subscribeToOverflow(tabsetId, listener, options) ?? (() => {}),
			/**
			 * Sets the sizes of a split's children, by id, in percent or with a
			 * unit.
			 */
			resizeSplit: (
				splitId: string,
				sizes: Record<string, number | string>,
				options?: WorkspaceChangeOptions,
			) => update("resize", (model) => resizeSplit(model, splitId, sizes), options),
			internal: {
				setDom(next: WorkspaceDom | undefined) {
					dom = next;
				},
				nodeOf: (source: DragSource) => nodeOf(store.get().model, source),
				canCopy: () => {
					const { copyTab, copyTabset } = context.options();

					return !store.get().disabled && !!(copyTab || copyTabset);
				},
				dropDisabled,
				canReorder,
				refusesDrops,
				/**
				 * Drops a dragged node at a target in screen sides: moves one
				 * from this workspace, inserts one from elsewhere, or adds a
				 * copy. A copy the app declines moves instead, if the drag
				 * allows it.
				 */
				drop(
					node: DragNode,
					target: TabDropTarget,
					{ source, isCopy = false, canMove = true, event, origin }: DropOptions,
				) {
					const { copyTab, copyTabset } = context.options();
					const modelTarget = inModelOrder(target);

					if (isCopy) {
						if (dropDisabled(node, target, true, source, origin)) {
							return false;
						}

						let declined = false;
						const copied = update(
							"copy",
							(model) => {
								const next = applyDrop(model, {
									node,
									target: modelTarget,
									mode: "copy",
									copyTab,
									copyTabset,
								});
								if (!next) {
									declined = true;
								}

								return next ?? model;
							},
							{ event },
						);

						if (copied || !declined || !canMove) {
							return copied;
						}
					}

					if (dropDisabled(node, target, false, source, origin)) {
						return false;
					}

					const mode = source === "local" ? "move" : "insert";

					return update(
						source === "local" ? "move" : source === "external" ? "transfer" : "add",
						(model) => applyDrop(model, { node, target: modelTarget, mode }) ?? model,
						{ event },
					);
				},
				/**
				 * Takes out a tab or tabset another workspace accepted.
				 */
				removeTransferred(source: DragSource, options?: WorkspaceChangeOptions) {
					return update(
						"transfer",
						(model) =>
							source.type === "tab"
								? closeTab(model, source.tabId)
								: closeTabset(model, source.tabsetId),
						options,
					);
				},
				raise(tabsetId: string, event?: Event) {
					return update("raise", (model) => raiseFloatingTabset(model, tabsetId), {
						event,
					});
				},
				/**
				 * Moves or resizes a floating tabset after a gesture.
				 */
				placeFloating(
					tabsetId: string,
					rect: Partial<FloatingTabsetRect>,
					reason: "move" | "resize",
					event?: Event,
				) {
					return update(reason, (model) => updateTabset(model, tabsetId, rect), {
						event,
					});
				},
				select,
				close,
				keydown,
				tabElementId: (tabId: string) => tabElementId(context.id, tabId),
				panelElementId: (tabId: string) => panelElementId(context.id, tabId),
				/**
				 * A resize a person made: the sizes and which tabsets ended up
				 * collapsed.
				 */
				splitResized(
					splitId: string,
					layout: Layout,
					collapsedIds: Set<string>,
					reason: WorkspaceChangeReason,
					options?: WorkspaceChangeOptions,
				) {
					return update(
						reason,
						(model) => setSplitLayout(model, splitId, layout, collapsedIds),
						options,
					);
				},
				activate(tabsetId: string) {
					if (store.get().activeTabsetId !== tabsetId) {
						store.set({ activeTabsetId: tabsetId });
					}
				},
				/**
				 * Focuses a tab a close or reorder asked for, once the page
				 * shows the change.
				 */
				takeFocus(tabId: string, el: HTMLElement | null) {
					if (store.get().focus !== tabId || !el) {
						return;
					}

					store.set({ focus: null });
					el.focus();
				},
			},
		};

		return api;
	},
	slots: (slot) => ({
		root: slot({
			attrs: (state) => ({
				"data-workspace": "",
				"data-disabled": state.disabled ? "" : undefined,
				"data-maximized": state.model.maximizedTabsetId ? "" : undefined,
			}),
			on: {
				focusin: activateTabsetOf,
				pointerdown: activateTabsetOf,
			},
		}),
		list: slot<ListProps>({
			props: { value: "string", orientation: "string" },
			role: "tablist",
			keys: { none: "Each tab handles its own keys." },
			attrs: (_state, { props }) => ({
				"aria-orientation": props.orientation ?? "horizontal",
				"data-orientation": props.orientation ?? "horizontal",
				"data-tab-list": "",
			}),
		}),
		tab: slot<TabProps, TabSlotState>({
			props: { value: "string" },
			role: "tab",
			focus: "roving",
			press: ({ api, props }, event) => {
				const el = event?.currentTarget as HTMLElement | undefined;
				if (el && isControlWithin(el, event?.target ?? null)) {
					return;
				}

				api.internal.select(props.value, event);
			},
			keys: [
				"ArrowLeft",
				"ArrowRight",
				"ArrowUp",
				"ArrowDown",
				"Home",
				"End",
				"Enter",
				" ",
				"Delete",
				"Backspace",
				"PageUp",
				"PageDown",
			],
			state: (state, { props }) => {
				const tabset = findTabsetContainingTab(state.model, props.value);

				return { selected: tabset?.selectedId === props.value, disabled: state.disabled };
			},
			attrs: (state, { props, api }) => {
				const tabset = findTabsetContainingTab(state.model, props.value);
				const selected = tabset?.selectedId === props.value;
				const movable = api.internal.canReorder(props.value);

				return {
					id: api.internal.tabElementId(props.value),
					"aria-selected": String(selected),
					"aria-controls": api.internal.panelElementId(props.value),
					"aria-keyshortcuts": movable
						? "Control+Shift+PageUp Control+Shift+PageDown"
						: undefined,
					tabindex: selected ? "0" : "-1",
					"data-tab": "",
					"data-tab-id": props.value,
					"data-tab-selected": selected ? "" : undefined,
				};
			},
			on: {
				keydown: (event, { el, props, api }) => {
					if (el) {
						api.internal.keydown(event as KeyboardEvent, props.value, el);
					}
				},
			},
		}),
		panel: slot<TabProps>({
			props: { value: "string" },
			role: "tabpanel",
			attrs: (_state, { props, api }) => ({
				id: api.internal.panelElementId(props.value),
				"aria-labelledby": api.internal.tabElementId(props.value),
				"data-tab-content": "",
			}),
		}),
	}),
	agent: {
		actions: [
			"selectTab",
			"closeTab",
			"closeTabset",
			"collapseTabset",
			"expandTabset",
			"maximizeTabset",
			"restoreTabset",
			"moveTab",
			"addTab",
		],
		items: (api) =>
			[...getModelIndex(api.getModel()).tabsById.values()].map((tab) => ({
				value: tab.id,
				label: tab.title ?? tab.id,
			})),
	},
});

/**
 * Changes and reads a workspace from outside it. Pass it as the `controller`
 * option.
 */
export function createWorkspaceController() {
	return createController<WorkspaceController>();
}
