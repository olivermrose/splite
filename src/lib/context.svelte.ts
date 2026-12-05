import type { PrimitiveHandle } from "@ui-sdk/svelte/primitive";
import { getContext, setContext, type Snippet } from "svelte";
import { SvelteMap } from "svelte/reactivity";
import {
	type AddTabOptions,
	findTabset,
	findTabsetContainingTab,
	getModelIndex,
	type DragSource,
	type FloatingTabsetRect,
	type TabDropTarget,
	type TabPlacement,
	type TabNode,
	type TabsetNode,
	type WorkspaceModel,
} from "./model/index";
import { TabDragging } from "./drag/dragging.svelte";
import { getDropTarget, isSameDropTarget, type TabsetElements } from "./drag/drop-target";
import { calculateSizeLimits, sizeToPixels, type Size } from "./size-limits";
import { getTabsetState, getTabState, type ParentTabsetState, type ParentTabState } from "./state";
import type { TabListOverflowOptions, TabLists } from "./tab-list/tab-lists.svelte";
import type { WorkspaceController, workspace } from "./workspace";

export type { TabPlacement };
export type HiddenTabBehavior = "keep-mounted" | "unmount";

/**
 * What a `tab` snippet receives: the attributes and attachment to spread on its
 * element.
 */
export type TabAttributes = Record<string | symbol, unknown>;

interface WorkspaceSnippets {
	content: Snippet<[TabNode]>;
	tab?: Snippet<[TabNode, TabAttributes]>;
	toolbar?: Snippet<[TabsetNode]>;
	empty?: Snippet<[TabsetNode]>;
}

interface ViewOptions {
	id: string;
	tabPlacement: TabPlacement;
	hiddenTabBehavior: HiddenTabBehavior | ((tab: TabNode) => HiddenTabBehavior);
	lazyTabContent: boolean | ((tab: TabNode) => boolean);
	serverRenderTabContent: boolean | ((tab: TabNode) => boolean);
	dragGroup: string | undefined;
	disableDragBetweenApps: boolean;
	dragSourceInfo: unknown;
	snippets: WorkspaceSnippets;
	controller: WorkspaceController;
}

interface ClientPoint {
	clientX: number;
	clientY: number;
}

/**
 * A value read through `current`, kept current.
 */
export interface Box<T> {
	readonly current: T;
}

/**
 * The workspace's state as Svelte state, for its parts and for the helpers
 * below.
 */
export class WorkspaceView {
	public model = $state.raw<WorkspaceModel>() as WorkspaceModel;
	public activeTabsetId = $state<string>();
	public disabled = $state(false);
	public focus = $state<string | null>(null);
	/**
	 * Whether the workspace has mounted in the browser, after which tab content
	 * lives in its hosts.
	 */
	public hydrated = $state(false);
	public index = $derived(getModelIndex(this.model));
	/**
	 * How thick each tabset's header is, which is how small the tabset
	 * collapses.
	 */
	public collapsedSizes = new SvelteMap<string, number>();
	/**
	 * Each shown tabset's elements: its panels are where its tabs' content
	 * goes, and drags hit test them.
	 */
	public tabsets = new SvelteMap<string, TabsetElements>();
	/**
	 * Each tabset's size outside its panels: its header, padding and border.
	 */
	public chromeSizes = new SvelteMap<string, Size>();
	/**
	 * The room each split's separators take along it.
	 */
	separatorSizes = new SvelteMap<string, number>();
	/**
	 * Changes when the window resizes, so sizes in `vh` and `vw` are worked out
	 * again.
	 */
	public viewport = $state(0);
	/**
	 * The smallest and largest each tabset and split can be, in pixels.
	 */
	public limits = $derived.by(() => {
		void this.viewport;
		const element = this.layout ?? null;

		return calculateSizeLimits(this.model.root, {
			getChromeSize: (id) => this.chromeSizes.get(id),
			getCollapsedSize: (id) => this.collapsedSizes.get(id),
			getContentMinimumSize: (tabset) => ({
				width: sizeToPixels(tabset.minWidth, element) ?? 0,
				height: sizeToPixels(tabset.minHeight, element) ?? 0,
			}),
			getContentMaximumSize: (tabset) => ({
				width: sizeToPixels(tabset.maxWidth, element) ?? Infinity,
				height: sizeToPixels(tabset.maxHeight, element) ?? Infinity,
			}),
			getSeparatorsSize: (id) => this.separatorSizes.get(id),
		});
	});
	/**
	 * Tabsets shown collapsed or open unlike the model while a separator is
	 * dragged.
	 */
	public collapsePreview = new SvelteMap<string, boolean>();
	/**
	 * Tabsets shown collapsed because their split is too small for them, though
	 * the model has them open.
	 */
	public collapseToFit = new SvelteMap<string, boolean>();
	public readonly drag: TabDragging;
	/**
	 * The workspace's root element, and the element its splits fill.
	 */
	public root = $state.raw<HTMLElement>();
	public layout = $state.raw<HTMLElement>();

	public readonly handle: PrimitiveHandle<typeof workspace>;
	private readonly options: () => ViewOptions;

	public readonly tabLists: TabLists;

	public constructor(
		handle: PrimitiveHandle<typeof workspace>,
		tabLists: TabLists,
		options: () => ViewOptions,
	) {
		this.handle = handle;
		this.tabLists = tabLists;
		this.options = options;
		this.drag = new TabDragging(this);

		this.read();
		handle.instance.subscribe(() => this.read());
	}

	private read() {
		const state = this.handle.instance.get();

		if (this.model !== state.model) {
			this.model = state.model;
		}

		if (this.activeTabsetId !== state.activeTabsetId) {
			this.activeTabsetId = state.activeTabsetId;
		}

		if (this.disabled !== state.disabled) {
			this.disabled = state.disabled;
		}

		if (this.focus !== state.focus) {
			this.focus = state.focus;
		}
	}

	public get id() {
		return this.options().id;
	}

	public get api() {
		return this.handle.api;
	}

	public get snippets() {
		return this.options().snippets;
	}

	public get tabPlacement() {
		return this.options().tabPlacement;
	}

	public get dragGroup() {
		return this.options().dragGroup;
	}

	public get disableDragBetweenApps() {
		return this.options().disableDragBetweenApps;
	}

	public get dragSourceInfo() {
		return this.options().dragSourceInfo;
	}

	/**
	 * Where a drag at a point would drop, in screen sides; see `getDropTarget`.
	 */
	public dropTargetAt(point: ClientPoint, source: DragSource | undefined, isExternal: boolean) {
		if (!this.root) {
			return undefined;
		}

		return getDropTarget({
			clientX: point.clientX,
			clientY: point.clientY,
			isExternal,
			layoutElement: this.layout,
			model: this.model,
			rootElement: this.root,
			source,
			tabsetElements: (id) => this.tabsets.get(id),
		});
	}

	/**
	 * Whether a copy dropped at `target` would land where moving the source
	 * would, so a declined copy can move instead.
	 */
	public isMoveTarget(
		target: TabDropTarget | undefined,
		point: ClientPoint,
		source: DragSource | undefined,
	) {
		return isSameDropTarget(target, this.dropTargetAt(point, source, false));
	}

	/**
	 * Whether a tabset is shown collapsed, which a resize in progress or a
	 * split that's too small can change.
	 */
	public isCollapsed(tabset: TabsetNode) {
		return (
			this.collapsePreview.get(tabset.id) ??
			this.collapseToFit.get(tabset.id) ??
			!!tabset.collapsed
		);
	}

	public hiddenTabBehavior(tab: TabNode) {
		const behavior = this.options().hiddenTabBehavior;
		return typeof behavior === "function" ? behavior(tab) : behavior;
	}

	public rendersOnServer(tab: TabNode) {
		const render = this.options().serverRenderTabContent;
		return typeof render === "function" ? render(tab) : render;
	}

	public isLazy(tab: TabNode) {
		const lazy = this.options().lazyTabContent;
		return typeof lazy === "function" ? lazy(tab) : lazy;
	}

	public get controller() {
		return this.options().controller;
	}
}

/**
 * The nearest workspace, from `getParentWorkspace()`.
 */
export interface ParentWorkspace extends WorkspaceController {
	readonly id: string;
}

/**
 * The nearest tabset, from `getParentTabset()`.
 */
export interface ParentTabset {
	readonly id: string;
	readonly workspaceId: string;
	addTab: (tab: TabNode, options?: Omit<AddTabOptions, "tabsetId" | "target">) => boolean;
	close: () => boolean;
	collapse: () => boolean;
	expand: () => boolean;
	maximize: () => boolean;
	/**
	 * Restores the workspace, if this tabset is the maximized one.
	 */
	restore: () => boolean;
	/**
	 * Selects a tab, if it's in this tabset.
	 */
	selectTab: (tabId: string) => boolean;
	isCollapsed: () => boolean;
	isMaximized: () => boolean;
	isFloating: () => boolean;
	/**
	 * Floats the tabset, at `rect` or offset from where it is.
	 */
	float: (rect?: Partial<FloatingTabsetRect>) => boolean;
}

/**
 * The nearest tab, from `getParentTab()`.
 */
export interface ParentTab {
	readonly id: string;
	readonly workspaceId: string;
	close: () => boolean;
	select: () => boolean;
	isSelected: () => boolean;
	/**
	 * The id of the tabset the tab is in now, or `""` once it's gone.
	 */
	getTabsetId: () => string;
	/**
	 * Moves the tab into a new floating tabset, at `rect` or offset from its
	 * tabset.
	 */
	float: (rect?: Partial<FloatingTabsetRect>) => boolean;
}

const VIEW = Symbol("workspace");
const TABSET_ID = Symbol("tabset");
const TAB_ID = Symbol("tab");

export function setView(view: WorkspaceView) {
	return setContext(VIEW, view);
}

export function setTabsetId(id: () => string) {
	return setContext(TABSET_ID, id);
}

export function setTabId(id: () => string) {
	return setContext(TAB_ID, id);
}

/**
 * The workspace around one of its own parts.
 */
export function getView() {
	return getContext<WorkspaceView>(VIEW);
}

/**
 * The workspace around any component, if there's one.
 */
function findView() {
	return getContext<WorkspaceView | undefined>(VIEW);
}

function findTabsetId() {
	return getContext<(() => string) | undefined>(TABSET_ID);
}

function findTabId() {
	return getContext<(() => string) | undefined>(TAB_ID);
}

/**
 * The workspace's controller, which hands out everything but its internals,
 * with the workspace's id.
 */
function parentWorkspace(view: WorkspaceView): ParentWorkspace {
	return new Proxy({} as ParentWorkspace, {
		get: (_, key) => (key === "id" ? view.id : Reflect.get(view.controller, key)),
	});
}

function parentTabset(view: WorkspaceView, id: () => string): ParentTabset {
	function tabset() {
		return findTabset(view.model, id());
	}

	return {
		get id() {
			return id();
		},
		get workspaceId() {
			return view.id;
		},
		addTab: (tab, options) => view.api.addTab(tab, { ...options, tabsetId: id() }),
		close: () => view.api.closeTabset(id()),
		collapse: () => view.api.collapseTabset(id()),
		expand: () => view.api.expandTabset(id()),
		maximize: () => view.api.maximizeTabset(id()),
		restore: () => view.model.maximizedTabsetId === id() && view.api.restoreTabset(),
		selectTab: (tabId) =>
			!!tabset()?.tabs.some((tab) => tab.id === tabId) && view.api.selectTab(tabId),
		isCollapsed: () => !!tabset()?.collapsed,
		isMaximized: () => view.model.maximizedTabsetId === id(),
		isFloating: () => view.index.floatingTabsetIds.has(id()),
		float: (rect) => view.api.floatTabset(id(), rect),
	};
}

function parentTab(view: WorkspaceView, id: () => string): ParentTab {
	return {
		get id() {
			return id();
		},
		get workspaceId() {
			return view.id;
		},
		close: () => view.api.closeTab(id()),
		select: () => view.api.selectTab(id()),
		isSelected: () => findTabsetContainingTab(view.model, id())?.selectedId === id(),
		getTabsetId: () => findTabsetContainingTab(view.model, id())?.id ?? "",
		float: (rect) => view.api.floatTab(id(), rect),
	};
}

/**
 * The workspace around this component, or `null` outside one.
 */
export function getParentWorkspace(): ParentWorkspace | null {
	const view = findView();

	return view ? parentWorkspace(view) : null;
}

/**
 * The tabset around this component, in its toolbar or a tab's content, or
 * `null` outside one.
 */
export function getParentTabset(): ParentTabset | null {
	const view = findView();
	const id = findTabsetId();

	return view && id ? parentTabset(view, id) : null;
}

/**
 * The tab around this component, in a `tab` snippet or a tab's content, or
 * `null` outside one.
 */
export function getParentTab(): ParentTab | null {
	const view = findView();
	const id = findTabId();

	return view && id ? parentTab(view, id) : null;
}

/**
 * The surrounding tabset's state, kept current. `null` outside a tabset.
 */
export function getParentTabsetState(): Box<ParentTabsetState | undefined> | null {
	const view = findView();
	const id = findTabsetId();
	if (!view || !id) {
		return null;
	}

	return {
		get current() {
			const tabset = findTabset(view.model, id());
			return tabset ? getTabsetState(view, tabset) : undefined;
		},
	};
}

/**
 * The tabs the surrounding tabset's list hides, kept current. Empty outside a
 * tabset or before it's measured.
 */
export function getTabListOverflow(options?: TabListOverflowOptions): Box<string[]> {
	const view = findView();
	const id = findTabsetId();
	if (!view || !id) {
		return { current: [] };
	}

	const reader = view.tabLists.reader(id);

	return {
		get current() {
			return reader.overflow(options);
		},
	};
}

/**
 * How much room the surrounding tabset's list has after its tabs, in pixels,
 * kept current.
 */
export function getTabListFreeSpace(): Box<number | undefined> {
	const view = findView();
	const id = findTabsetId();
	if (!view || !id) {
		return { current: undefined };
	}

	const reader = view.tabLists.reader(id);

	return {
		get current() {
			return reader.freeSpace();
		},
	};
}

/**
 * The surrounding tab's state, kept current. `null` outside a tab.
 */
export function getParentTabState(): Box<ParentTabState | undefined> | null {
	const view = findView();
	const id = findTabId();
	if (!view || !id) {
		return null;
	}

	return {
		get current() {
			const tabset = findTabsetContainingTab(view.model, id());
			const tab = tabset?.tabs.find((each) => each.id === id());
			return tabset && tab ? getTabState(view, tabset, tab) : undefined;
		},
	};
}
