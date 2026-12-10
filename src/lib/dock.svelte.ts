import {
	announce,
	bindDrag,
	bindDragPreview,
	dragThreshold,
	isRTL,
	keepFocus,
	matchesShortcut,
	nearestInDirection,
	sourceOf,
} from "@ui-sdk/core";
import type { ChangeSource, DragPreview, ResizeBox, ResizeDraft } from "@ui-sdk/core";
import type { ResizableController } from "@ui-sdk/svelte/resizable";
import { getContext, setContext } from "svelte";
import type { Snippet } from "svelte";

import type {
	DockTab,
	DropTarget,
	LayoutNode,
	Rect,
	Side,
	StackNode,
	WorkspaceLayout,
} from "./model/index.js";

import { ContentHost } from "./content.js";
import {
	activateTab,
	addTab,
	bodyZone,
	closeTab,
	contains,
	dockWindow,
	edgeAt,
	findStack,
	findTab,
	insertIndex,
	moveStack,
	moveTab,
	moveTabBy,
	raiseWindow,
	setCollapsed,
	setMaximized,
	setSizes,
	setWindowRect,
	sideRect,
	stacks,
	toPixels,
} from "./model/index.js";

export type WorkspaceChangeReason =
	| "activate"
	| "add"
	| "close"
	| "move"
	| "resize"
	| "collapse"
	| "maximize"
	| "float"
	| "popout"
	| "dock"
	| "external-drop"
	| "imperative";

export interface WorkspaceChangeDetails {
	reason: WorkspaceChangeReason;
	event?: Event;
	source: ChangeSource;
	cancel: () => void;
}

export interface WorkspaceCommitDetails {
	reason: WorkspaceChangeReason;
	source: ChangeSource;
}

export interface WorkspaceMessages {
	moved: (title: string, where: string) => string;
	closed: (title: string) => string;
	floated: (title: string) => string;
	poppedOut: (title: string) => string;
	docked: (title: string) => string;
	group: (index: number) => string;
	floatingWindows: string;
}

export const defaultMessages: WorkspaceMessages = {
	moved: (title, where) => `${title} moved to ${where}.`,
	closed: (title) => `${title} closed.`,
	floated: (title) => `${title} is floating.`,
	poppedOut: (title) => `${title} opened in a new window.`,
	docked: (title) => `${title} docked.`,
	floatingWindows: "Floating windows",
	group: (index) => `Group ${index}`,
};

export type ExternalDrop<T extends DockTab> = (
	data: DataTransfer,
	target: DropTarget | null,
) => Added<T> | Promise<Added<T>>;

type Added<T> = T | T[] | null | undefined | void;

export type WorkspaceIcon =
	| "close"
	| "collapse"
	| "expand"
	| "maximize"
	| "restore"
	| "more"
	| "dock"
	| "grip";

export interface DockOptions<T extends DockTab> {
	layout: () => WorkspaceLayout<T>;
	setLayout: (layout: WorkspaceLayout<T>) => void;
	onLayoutChange?: (layout: WorkspaceLayout<T>, details: WorkspaceChangeDetails) => void;
	onLayoutCommit?: (layout: WorkspaceLayout<T>, details: WorkspaceCommitDetails) => void;
	onExternalDrop?: ExternalDrop<T>;
	acceptExternal?: (data: DataTransfer) => boolean;
	headerSize: number;
	floating: boolean;
	popouts: boolean;
	snapThreshold: number;
	messages: WorkspaceMessages;
	tab?: Snippet<[T]>;
	icon?: Snippet<[WorkspaceIcon]>;
}

export type DragSource =
	| { type: "tab"; id: string }
	| { type: "stack"; id: string }
	| { type: "window"; id: string }
	| { type: "external" };

export interface DropHint {
	target: DropTarget;
	rect: Rect | null;
	view: string | null;
}

type Pixels = `${number}px`;

export interface PanelConstraints {
	min?: Pixels;
	max?: Pixels;
	snaps: number[];
	collapsible: boolean;
	collapsedSize: Pixels;
}

const MAIN = "main";
const EDGE_REACH = 24;
const SIDE_WORDS: Record<Side, string> = {
	left: "beside",
	right: "beside",
	top: "above",
	bottom: "below",
};

function clientOrigin(view: Window) {
	const border = Math.max(0, (view.outerWidth - view.innerWidth) / 2);
	return {
		x: view.screenX + border,
		y: view.screenY + Math.max(0, view.outerHeight - view.innerHeight - border),
	};
}

function relativeRect(rect: Rect, to: Element): Rect {
	const box = to.getBoundingClientRect();
	return { x: rect.x - box.left, y: rect.y - box.top, width: rect.width, height: rect.height };
}

function domRect(el: Element): Rect {
	const box = el.getBoundingClientRect();
	return { x: box.left, y: box.top, width: box.width, height: box.height };
}

function isEditable(target: EventTarget | null) {
	const el = target as HTMLElement | null;

	return Boolean(
		el?.closest?.("input, textarea, select, [contenteditable]:not([contenteditable='false'])"),
	);
}

function isInside(w: Window, px: number, py: number) {
	return px >= 0 && py >= 0 && px <= w.innerWidth && py <= w.innerHeight;
}

export class DockDrag<T extends DockTab> {
	public source = $state.raw<DragSource | null>(null);
	public hint = $state.raw<DropHint | null>(null);

	#dock: DockContext<T>;
	#stop: (() => void) | undefined;
	#windowTarget: DropTarget | null = null;

	public constructor(dock: DockContext<T>) {
		this.#dock = dock;
	}

	public start(source: DragSource, event: PointerEvent, el: HTMLElement) {
		if (event.button !== 0) {
			return;
		}

		this.#stop?.();
		const view = el.ownerDocument.defaultView;

		if (!view) {
			return;
		}

		let preview: DragPreview | undefined;

		const release = bindDrag(el, event, {
			threshold: dragThreshold,
			cancelOnEscape: true,
			onStart: () => {
				this.source = source;
				preview = bindDragPreview(el, { x: event.clientX, y: event.clientY });
				preview.el.setAttribute("data-dock-preview", "");
			},
			onMove: ({ x, y }) => {
				preview?.move(x, y);
				this.hint = this.hitTest(source, view, x, y);
			},
			onEnd: (end, canceled) => {
				const hint = this.hint;
				const started = this.source !== null;
				this.#stop?.();

				if (started && !canceled && hint) {
					this.#dock.drop(source, hint.target, end);
				}
			},
		});

		this.#stop = () => {
			release();
			preview?.remove();
			this.source = null;
			this.hint = null;
			this.#stop = undefined;
		};
	}

	public cancel() {
		this.#stop?.();
	}

	public windowDraft(id: string, draft: ResizeDraft | null, event: PointerEvent) {
		if (!draft) {
			this.#windowTarget = this.hint?.target ?? null;
			this.source = null;
			this.hint = null;
			return;
		}

		if (draft.handle !== "move") {
			return;
		}

		const view = (event.target as Element | null)?.ownerDocument?.defaultView ?? window;

		this.source = { type: "window", id };
		this.#windowTarget = null;
		this.hint = this.hitTest(this.source, view, event.clientX, event.clientY);
	}

	public takeWindowTarget() {
		const target = this.#windowTarget;
		this.#windowTarget = null;
		return target;
	}

	public external(event: DragEvent): DropHint | null {
		const view = (event.currentTarget as Element).ownerDocument.defaultView;

		if (!view) {
			return null;
		}
		const hint = this.hitTest({ type: "external" }, view, event.clientX, event.clientY);
		return hint && (hint.target.type === "stack" || hint.target.type === "split") ? hint : null;
	}

	public hitTest(source: DragSource, view: Window, x: number, y: number): DropHint | null {
		if (isInside(view, x, y)) {
			return this.#hitIn(source, view, x, y);
		}

		const origin = clientOrigin(view);
		const screen = { x: origin.x + x, y: origin.y + y };

		for (const other of this.#dock.views()) {
			if (other === view) {
				continue;
			}
			const at = clientOrigin(other);
			const px = screen.x - at.x;
			const py = screen.y - at.y;

			if (isInside(other, px, py)) {
				return this.#hitIn(source, other, px, py);
			}
		}

		if (!this.#dock.options.popouts || source.type === "external" || source.type === "window") {
			return null;
		}

		if (!this.#dock.canDetach(source, "popout")) {
			return null;
		}

		const size = this.#dock.sourceSize(source);

		return {
			target: {
				type: "popout",
				rect: {
					x: screen.x - 40,
					y: screen.y - 16,
					width: size.width,
					height: size.height,
				},
			},
			rect: null,
			view: null,
		};
	}

	#hitIn(source: DragSource, view: Window, x: number, y: number): DropHint | null {
		const doc = view.document;
		const key = this.#dock.viewKey(view);
		const root = doc.querySelector<HTMLElement>(
			`[data-dock-workspace="${CSS.escape(this.#dock.id)}"]`,
		);

		if (!root || key === null) {
			return null;
		}

		let hit: Element | null = null;

		for (const el of doc.elementsFromPoint(x, y)) {
			if (el.closest("[data-dock-preview]")) {
				continue;
			}

			if (
				source.type === "window" &&
				el.closest(`[data-dock-window="${CSS.escape(source.id)}"]`)
			) {
				continue;
			}
			hit = el;
			break;
		}
		const owner = hit?.closest("[data-dock-workspace]");

		if (owner && owner !== root) {
			return null;
		}

		const layout = this.#dock.layout;
		const area = root.querySelector("[data-dock-area]");
		const overWindow = hit?.closest("[data-dock-window]");

		// oxlint-disable-next-line func-style
		const hint = (target: DropTarget, rect: Rect | null): DropHint => {
			return {
				target,
				rect: rect && relativeRect(rect, root),
				view: key,
			};
		};

		const bar = hit?.closest<HTMLElement>("[data-dock-tabbar]");

		if (bar && owner) {
			const stack = bar.dataset.dockTabbar!;

			if (
				(source.type === "stack" || source.type === "window") &&
				this.#stackOf(source) === stack
			) {
				return null;
			}

			const tabs = [...bar.querySelectorAll<HTMLElement>("[data-dock-tab]")].map((tab) =>
				tab.getBoundingClientRect(),
			);
			const rtl = isRTL(bar);
			const index = insertIndex(tabs, x, rtl);
			const barRect = domRect(bar);
			const last = tabs.at(-1);
			let edge = barRect.x;

			if (tabs[index]) {
				edge = rtl ? tabs[index].right : tabs[index].left;
			} else if (last) {
				edge = rtl ? last.left : last.right;
			}

			return hint(
				{ type: "stack", stack, index },
				{ x: edge - 1, y: barRect.y, width: 2, height: barRect.height },
			);
		}

		if (
			area &&
			key === MAIN &&
			!overWindow &&
			!hit?.closest("[data-dock-header]") &&
			layout.root &&
			!layout.maximized
		) {
			const areaRect = domRect(area);
			const side = edgeAt(areaRect, x, y, EDGE_REACH);

			if (side && !(source.type === "stack" && layout.root.id === source.id)) {
				const single = layout.root.type === "stack" && this.#isOnly(source, layout.root);

				if (!single) {
					return hint(
						{ type: "split", node: layout.root.id, side, size: 0.3 },
						sideRect(areaRect, side, 0.3),
					);
				}
			}
		}

		const stackEl = hit?.closest<HTMLElement>("[data-dock-stack]");

		if (stackEl && owner) {
			if (source.type === "window") {
				return null;
			}

			const stack = stackEl.dataset.dockStack!;
			const location = findStack(layout, stack);

			if (!location) {
				return null;
			}

			const body = stackEl.querySelector("[data-dock-body]:not([hidden])") ?? stackEl;
			const bodyRect = domRect(body);
			const splittable = location.container.type === "dock" && !layout.maximized;
			const zone = splittable ? bodyZone(bodyRect, x, y) : "center";
			const own = this.#stackOf(source) === stack;

			if (
				own &&
				(zone === "center" ||
					this.#isOnly(source, location.stack) ||
					source.type === "stack")
			) {
				return null;
			}

			if (zone === "center") {
				return hint({ type: "stack", stack }, bodyRect);
			}

			return hint({ type: "split", node: stack, side: zone }, sideRect(bodyRect, zone, 0.5));
		}

		if (key === MAIN && !contains(domRect(root), x, y) && source.type !== "external") {
			if (!this.#dock.options.floating || !this.#dock.canDetach(source, "float")) {
				return null;
			}

			const size = this.#dock.sourceSize(source);
			const rect = { x: x - 40, y: y - 16, width: size.width, height: size.height };

			return hint({ type: "float", rect: relativeRect(rect, root) }, rect);
		}
		return null;
	}

	#stackOf(source: DragSource) {
		const layout = this.#dock.layout;

		if (source.type === "tab") {
			return findTab(layout, source.id)?.stack.id;
		}

		if (source.type === "stack") {
			return source.id;
		}

		if (source.type === "window") {
			return [...layout.floating, ...layout.popouts].find((w) => w.id === source.id)?.stack
				.id;
		}
	}

	#isOnly(source: DragSource, stack: StackNode) {
		return source.type === "tab"
			? stack.tabs.length === 1 && stack.tabs[0] === source.id
			: source.type === "stack" && stack.id === source.id;
	}
}

export class DockContext<T extends DockTab> {
	public readonly id: string;
	public readonly content = new ContentHost();
	public readonly drag: DockDrag<T>;

	public root = $state<HTMLElement | null>(null);

	public labels = $derived.by(() => {
		const labels = new Map<string, string>();
		let index = 0;

		for (const { stack } of stacks(this.layout)) {
			index++;
			labels.set(stack.id, stack.title ?? this.options.messages.group(index));
		}

		return labels;
	});

	public stackElement = (id: string) => (el: HTMLElement) => {
		this.#stacks.set(id, el);
		return () => {
			if (this.#stacks.get(id) === el) {
				this.#stacks.delete(id);
			}
		};
	};

	public keydown = (event: KeyboardEvent) => {
		if (event.defaultPrevented) {
			return;
		}

		const target = event.target as Element | null;

		if (matchesShortcut(event, "F6") || matchesShortcut(event, "shift+F6")) {
			if (this.cycle(event.shiftKey ? -1 : 1, target)) {
				event.preventDefault();
			}

			return;
		}

		const directions: [string, readonly [number, number]][] = [
			["ArrowLeft", [-1, 0]],
			["ArrowRight", [1, 0]],
			["ArrowUp", [0, -1]],
			["ArrowDown", [0, 1]],
		];

		for (const [key, direction] of directions) {
			if (target && matchesShortcut(event, `mod+alt+${key}`)) {
				const rtl = isRTL(target) && direction[1] === 0;

				if (this.focusDirection(target, rtl ? [-direction[0], 0] : direction)) {
					event.preventDefault();
				}
				return;
			}
		}
	};

	public dragover = (event: DragEvent) => {
		if (!this.accepts(event)) {
			return;
		}
		event.preventDefault();
		event.dataTransfer!.dropEffect = "copy";
		this.#external = this.drag.external(event);
		this.drag.hint = this.#external;
	};

	public dragleave = (event: DragEvent) => {
		const related = event.relatedTarget as Node | null;

		if (related && (event.currentTarget as Node).contains(related)) {
			return;
		}

		if (this.drag.hint === this.#external) {
			this.drag.hint = null;
		}
		this.#external = null;
	};

	public dropExternal = (event: DragEvent) => {
		if (!this.accepts(event)) {
			return;
		}

		event.preventDefault();

		const hint = this.drag.external(event);
		this.drag.hint = null;
		this.#external = null;

		const created = this.options.onExternalDrop!(event.dataTransfer!, hint?.target ?? null);

		if (created instanceof Promise) {
			void created.then((tabs) => this.#addDropped(tabs, hint?.target, event));
		} else {
			this.#addDropped(created, hint?.target, event);
		}
	};

	#options: () => DockOptions<T>;

	#splits = new Map<string, ResizableController>();
	#stacks = new Map<string, HTMLElement>();
	#menus = new Map<string, (tab: string, anchor: HTMLElement) => void>();
	#views = new Map<string, Window>();

	#collapsing = false;
	#collapsedSizes = false;
	#expandedSizes = new Map<string, number>();

	#external: DropHint | null = null;

	public constructor(id: string, options: () => DockOptions<T>) {
		this.id = id;
		this.#options = options;
		this.drag = new DockDrag(this);
	}

	public get layout() {
		return this.#options().layout();
	}

	public get options() {
		return this.#options();
	}

	public get renderIcon() {
		return this.options.icon;
	}

	public get renderTab(): Snippet<[DockTab]> | undefined {
		return this.options.tab as Snippet<[DockTab]> | undefined;
	}

	public change(
		next: WorkspaceLayout<T>,
		reason: WorkspaceChangeReason,
		event?: Event,
		source?: ChangeSource,
	) {
		if (next === this.layout) {
			return false;
		}

		let canceled = false;

		this.options.onLayoutChange?.(next, {
			reason,
			event,
			source: source ?? sourceOf(event),
			cancel: () => {
				canceled = true;
			},
		});

		if (canceled) {
			return false;
		}

		this.options.setLayout(next);
		return true;
	}

	public commit(reason: WorkspaceChangeReason, event?: Event, source?: ChangeSource) {
		this.options.onLayoutCommit?.(this.layout, { reason, source: source ?? sourceOf(event) });
	}

	public apply(
		next: WorkspaceLayout<T>,
		reason: WorkspaceChangeReason,
		event?: Event,
		source?: ChangeSource,
	) {
		const changed = this.change(next, reason, event, source);

		if (changed) {
			this.commit(reason, event, source);
		}
		return changed;
	}

	public tab(id: string): T | undefined {
		return this.layout.tabs[id];
	}

	public title(id: string) {
		return this.tab(id)?.title ?? id;
	}

	public windowLabel(id: string) {
		const window = [...this.layout.floating, ...this.layout.popouts].find((w) => w.id === id);
		return window ? this.stackLabel(window.stack.id) : undefined;
	}

	public stackLabel(id: string) {
		return this.labels.get(id) ?? id;
	}

	public nodeLabel(node: LayoutNode): string {
		return node.type === "stack" ? this.stackLabel(node.id) : this.nodeLabel(node.children[0]);
	}

	public panelId(node: string) {
		return `${this.id}-${node}`;
	}

	public views(): Window[] {
		const views: Window[] = [];
		const main = this.root?.ownerDocument.defaultView;

		if (main) {
			views.push(main);
		}

		for (const view of this.#views.values()) {
			if (!view.closed) {
				views.push(view);
			}
		}
		return views;
	}

	public viewKey(view: Window) {
		if (view === this.root?.ownerDocument.defaultView) {
			return MAIN;
		}

		for (const [key, other] of this.#views) {
			if (other === view) {
				return key;
			}
		}
		return null;
	}

	public registerView(key: string, view: Window) {
		this.#views.set(key, view);
		return () => {
			if (this.#views.get(key) === view) {
				this.#views.delete(key);
			}
		};
	}

	public registerSplit(id: string, controller: ResizableController) {
		this.#splits.set(id, controller);
		return () => {
			if (this.#splits.get(id) === controller) {
				this.#splits.delete(id);
			}
		};
	}

	public registerMenu(stack: string, open: (tab: string, anchor: HTMLElement) => void) {
		this.#menus.set(stack, open);
		return () => {
			if (this.#menus.get(stack) === open) {
				this.#menus.delete(stack);
			}
		};
	}

	public tabElement(tab: string): HTMLElement | undefined {
		const location = findTab(this.layout, tab);
		const stack = location && this.#stacks.get(location.stack.id);
		return (
			stack?.querySelector<HTMLElement>(`[data-dock-tab="${CSS.escape(tab)}"]`) ?? undefined
		);
	}

	public focusTab(tab: string) {
		this.tabElement(tab)?.focus();
	}

	public focusStack(id: string) {
		const location = findStack(this.layout, id);

		if (location?.stack.active) {
			this.focusTab(location.stack.active);
		}
	}

	public openMenu(tab: string, anchor: HTMLElement) {
		const location = findTab(this.layout, tab);

		if (location) {
			this.#menus.get(location.stack.id)?.(tab, anchor);
		}
	}

	public constraints(node: LayoutNode, group: number, siblings: number): PanelConstraints {
		const header = this.options.headerSize;
		const collapsedSize: Pixels = `${header}px`;

		if (node.type === "split") {
			return { snaps: [], collapsible: false, collapsedSize };
		}

		const tabs = node.tabs.map((id) => this.tab(id)).filter((tab): tab is T => Boolean(tab));

		function px(size: NonNullable<DockTab["minSize"]>) {
			return toPixels(size, group);
		}

		const mins = tabs.flatMap((tab) => (tab.minSize === undefined ? [] : [px(tab.minSize)]));
		const maxes = tabs.flatMap((tab) => (tab.maxSize === undefined ? [] : [px(tab.maxSize)]));

		const min = Math.max(header * 2, ...mins);
		const max = maxes.length ? Math.max(min, Math.min(...maxes)) : undefined;

		const snaps =
			group > 0
				? tabs.flatMap((tab) =>
						(tab.snapPoints ?? []).map((point) => (px(point) / group) * 100),
					)
				: [];

		return {
			min: `${min}px`,
			max: max === undefined ? undefined : `${max}px`,
			snaps: [...new Set(snaps)],
			collapsible: siblings > 1,
			collapsedSize,
		};
	}

	public sourceSize(source: DragSource) {
		let stack: string | undefined;

		if (source.type === "tab") {
			stack = findTab(this.layout, source.id)?.stack.id;
		} else if (source.type === "stack") {
			stack = source.id;
		}

		const el = stack ? this.#stacks.get(stack) : undefined;
		const box = el?.getBoundingClientRect();

		return {
			width: Math.round(Math.min(Math.max(box?.width ?? 360, 240), 640)),
			height: Math.round(Math.min(Math.max(box?.height ?? 260, 160), 480)),
		};
	}

	public canDetach(source: DragSource, how: "float" | "popout") {
		let ids: string[] = [];

		if (source.type === "tab") {
			ids = [source.id];
		} else if (source.type === "stack") {
			ids = findStack(this.layout, source.id)?.stack.tabs ?? [];
		}

		const flag = how === "float" ? "floatable" : "popoutable";

		return ids.length > 0 && ids.every((id) => this.tab(id)?.[flag] !== false);
	}

	public drop(source: DragSource, target: DropTarget, event?: Event) {
		if (source.type === "tab") {
			this.move(source.id, target, event);
		} else if (source.type === "stack") {
			this.moveStack(source.id, target, event);
		}
	}

	public activate(tab: string, event?: Event, source?: ChangeSource) {
		return this.apply(activateTab(this.layout, tab), "activate", event, source);
	}

	public add(tab: T, target?: DropTarget, event?: Event) {
		return this.apply(addTab(this.layout, tab, target), "add", event);
	}

	public close(tab: string, event?: Event) {
		const data = this.tab(tab);

		if (!data || data.closable === false) {
			return false;
		}

		const location = findTab(this.layout, tab);
		const focused = this.tabElement(tab)?.matches(":focus") ?? false;
		const next = closeTab(this.layout, tab);

		if (!this.apply(next, "close", event)) {
			return false;
		}

		announce(this.options.messages.closed(data.title));

		if (focused) {
			const stack = location && findStack(next, location.stack.id);
			const fallback = stack?.stack.active ?? [...stacks(next)][0]?.stack.active;

			if (fallback) {
				keepFocus(() => this.tabElement(fallback));
			}
		}

		return true;
	}

	public closeOthers(tab: string, event?: Event) {
		const location = findTab(this.layout, tab);

		if (!location) {
			return false;
		}
		let next = this.layout;

		for (const other of location.stack.tabs) {
			if (other !== tab && next.tabs[other]?.closable !== false) {
				next = closeTab(next, other);
			}
		}

		return this.apply(next, "close", event);
	}

	public move(tab: string, target: DropTarget, event?: Event, options: { focus?: boolean } = {}) {
		const where = this.#where(target);
		const focused =
			options.focus ?? (this.tabElement(tab)?.matches(":focus") || event?.type === "keydown");

		if (!this.apply(moveTab(this.layout, tab, target), this.#reasonFor(target), event)) {
			return false;
		}

		announce(this.options.messages.moved(this.title(tab), where));

		if (focused && target.type !== "popout") {
			keepFocus(() => this.tabElement(tab));
		}

		return true;
	}

	public moveBy(tab: string, by: number, event?: Event) {
		const location = findTab(this.layout, tab);

		if (!this.apply(moveTabBy(this.layout, tab, by), "move", event)) {
			return false;
		}

		if (location) {
			const index = findTab(this.layout, tab)!.stack.tabs.indexOf(tab);
			announce(`${this.title(tab)}, tab ${index + 1} of ${location.stack.tabs.length}.`);
		}

		keepFocus(() => this.tabElement(tab));
		return true;
	}

	public moveStack(id: string, target: DropTarget, event?: Event) {
		const location = findStack(this.layout, id);

		if (!location) {
			return false;
		}

		const where = this.#where(target);

		if (!this.apply(moveStack(this.layout, id, target), this.#reasonFor(target), event)) {
			return false;
		}

		announce(this.options.messages.moved(this.stackLabel(id), where));
		return true;
	}

	public defaultFloatRect(source: DragSource): Rect {
		const size = this.sourceSize(source);
		const box = this.root?.getBoundingClientRect();

		const width = box?.width ?? 800;
		const height = box?.height ?? 600;

		const offset = (this.layout.floating.length % 6) * 24;

		return {
			x: Math.max(0, Math.round((width - size.width) / 2) + offset),
			y: Math.max(0, Math.round((height - size.height) / 2) + offset),
			...size,
		};
	}

	public popoutRect(source: DragSource): Rect {
		const size = this.sourceSize(source);
		const view = this.root?.ownerDocument.defaultView;

		if (!view) {
			return { x: 0, y: 0, ...size };
		}

		const origin = clientOrigin(view);

		return {
			x: Math.round(origin.x + (view.innerWidth - size.width) / 2),
			y: Math.round(origin.y + (view.innerHeight - size.height) / 2),
			...size,
		};
	}

	public float(source: { type: "tab" | "stack"; id: string }, event?: Event) {
		if (!this.options.floating || !this.canDetach(source, "float")) {
			return false;
		}

		const target: DropTarget = {
			type: "float",
			rect: this.defaultFloatRect(source),
		};

		const moved =
			source.type === "tab"
				? this.move(source.id, target, event, { focus: false })
				: this.moveStack(source.id, target, event);

		if (moved) {
			const title =
				source.type === "tab" ? this.title(source.id) : this.stackLabel(source.id);

			announce(this.options.messages.floated(title));

			const tab =
				source.type === "tab" ? source.id : findStack(this.layout, source.id)?.stack.active;

			if (tab) {
				keepFocus(() => this.tabElement(tab));
			}
		}

		return moved;
	}

	public popout(source: { type: "tab" | "stack"; id: string }, event?: Event) {
		if (!this.options.popouts || !this.canDetach(source, "popout")) {
			return false;
		}

		const target: DropTarget = {
			type: "popout",
			rect: this.popoutRect(source),
		};

		const moved =
			source.type === "tab"
				? this.move(source.id, target, event, { focus: false })
				: this.moveStack(source.id, target, event);

		if (moved) {
			const title =
				source.type === "tab" ? this.title(source.id) : this.stackLabel(source.id);
			announce(this.options.messages.poppedOut(title));
		}

		return moved;
	}

	public popoutBlocked(id: string) {
		const window = this.layout.popouts.find((popout) => popout.id === id);

		if (!window) {
			return;
		}

		const next = this.options.floating
			? moveStack(this.layout, window.stack.id, {
					type: "float",
					rect: this.defaultFloatRect({ type: "stack", id: window.stack.id }),
				})
			: dockWindow(this.layout, id);

		this.apply(next, this.options.floating ? "float" : "dock", undefined, "programmatic");
	}

	public dock(id: string, target?: DropTarget, event?: Event) {
		const window = [...this.layout.floating, ...this.layout.popouts].find((w) => w.id === id);

		if (!window) {
			return false;
		}

		const label = this.stackLabel(window.stack.id);

		if (!this.apply(dockWindow(this.layout, id, target), "dock", event)) {
			return false;
		}

		announce(this.options.messages.docked(label));
		const tab = window.stack.active;

		if (tab && event?.type !== "pagehide") {
			keepFocus(() => this.tabElement(tab));
		}

		return true;
	}

	public raise(id: string) {
		const next = raiseWindow(this.layout, id);

		if (next !== this.layout) {
			this.change(next, "imperative", undefined, "programmatic");
		}
	}

	public setWindowRects(boxes: Record<string, ResizeBox>, reason: string, event?: Event) {
		let next = this.layout;
		let resized = false;

		for (const window of next.floating) {
			const box = boxes[window.id];

			if (
				box &&
				(box.x !== window.rect.x ||
					box.y !== window.rect.y ||
					box.width !== window.rect.width ||
					box.height !== window.rect.height)
			) {
				resized ||= box.width !== window.rect.width || box.height !== window.rect.height;
				next = setWindowRect(next, window.id, {
					x: box.x,
					y: box.y,
					width: box.width,
					height: box.height,
				});
			}
		}

		let change: WorkspaceChangeReason = resized ? "resize" : "move";

		if (reason === "imperative") {
			change = "imperative";
		}

		return this.apply(next, change, event);
	}

	public setPopoutRect(id: string, rect: Rect) {
		const window = this.layout.popouts.find((popout) => popout.id === id);

		if (
			!window ||
			(window.rect &&
				window.rect.x === rect.x &&
				window.rect.y === rect.y &&
				window.rect.width === rect.width &&
				window.rect.height === rect.height)
		) {
			return;
		}

		this.change(setWindowRect(this.layout, id, rect), "imperative", undefined, "programmatic");
	}

	public setSizes(split: string, sizes: number[]) {
		const changed = this.change(
			setSizes(this.layout, split, sizes),
			this.#collapsing ? "collapse" : "resize",
		);

		if (this.#collapsing && changed) {
			this.#collapsedSizes = true;
		}

		return changed;
	}

	public syncCollapsed(
		split: string,
		controller: ResizableController,
		reason: WorkspaceChangeReason,
		source?: ChangeSource,
	) {
		const location = [...stacks(this.layout)].filter((l) => l.parent?.id === split);
		let next = this.layout;

		for (const { stack } of location) {
			next = setCollapsed(next, stack.id, controller.isCollapsed(this.panelId(stack.id)));
		}

		if (next !== this.layout) {
			this.change(next, "collapse", undefined, source);
		}

		this.commit(reason, undefined, source);
	}

	public toggleCollapsed(id: string, event?: Event) {
		const location = findStack(this.layout, id);

		if (!location?.parent) {
			return false;
		}

		const controller = this.#splits.get(location.parent.id);

		if (!controller) {
			return false;
		}

		const panel = this.panelId(id);
		const collapse = !controller.isCollapsed(panel);
		const sizes = controller.getLayout();

		this.#collapsing = true;
		this.#collapsedSizes = false;

		try {
			let done: boolean;

			if (collapse) {
				this.#expandedSizes.set(id, sizes[location.index]);
				done = controller.collapse(panel, { event });
			} else {
				const restored = this.#expandedSizes.get(id);
				done =
					restored === undefined
						? controller.expand(panel, { event })
						: controller.setLayout(expandTo(sizes, location.index, restored), {
								event,
							});
			}

			// Controlled sizes reach the controller on the next render, so it can report false for
			// a change it made.
			done ||= this.#collapsedSizes;

			if (done) {
				this.change(setCollapsed(this.layout, id, collapse), "collapse", event);
				this.commit("collapse", event);
			}

			return done;
		} finally {
			this.#collapsing = false;
		}
	}

	public toggleMaximized(id: string, event?: Event) {
		const next = setMaximized(this.layout, this.layout.maximized === id ? null : id);
		return this.apply(next, "maximize", event);
	}

	public cycle(by: 1 | -1, from: Element | null) {
		const doc = from?.ownerDocument ?? this.root?.ownerDocument;
		const ids = [...stacks(this.layout)]
			.map(({ stack }) => stack.id)
			.filter(
				(id) =>
					this.#stacks.get(id)?.ownerDocument === doc &&
					this.#stacks.get(id)?.isConnected,
			);

		if (ids.length === 0) {
			return false;
		}

		const current = ids.findIndex((id) => this.#stacks.get(id)?.contains(from));
		const next = ids[(current + by + ids.length) % ids.length];
		this.focusStack(next);

		return true;
	}

	public focusDirection(from: Element, direction: readonly [number, number]) {
		const doc = from.ownerDocument;
		const own = [...this.#stacks].find(([, el]) => el.contains(from));

		if (!own) {
			return false;
		}

		const candidates = [...this.#stacks]
			.filter(([id, el]) => id !== own[0] && el.ownerDocument === doc && el.isConnected)
			.map(([key, el]) => ({ key, rect: el.getBoundingClientRect() }));

		const target = nearestInDirection(own[1].getBoundingClientRect(), candidates, direction);

		if (!target) {
			return false;
		}

		this.focusStack(target);
		return true;
	}

	public tabKeydown(tab: string, event: KeyboardEvent) {
		const el = event.currentTarget as HTMLElement;

		if (
			event.key === "Delete" &&
			!event.altKey &&
			!event.ctrlKey &&
			!event.metaKey &&
			!event.shiftKey
		) {
			if (this.close(tab, event)) {
				event.preventDefault();
			}
			return;
		}

		if (matchesShortcut(event, "shift+F10") || event.key === "ContextMenu") {
			event.preventDefault();
			this.openMenu(tab, el);
			return;
		}

		const rtl = isRTL(el);

		if (matchesShortcut(event, "alt+shift+ArrowLeft")) {
			event.preventDefault();
			this.moveBy(tab, rtl ? 1 : -1, event);
		} else if (matchesShortcut(event, "alt+shift+ArrowRight")) {
			event.preventDefault();
			this.moveBy(tab, rtl ? -1 : 1, event);
		}
	}

	public accepts(event: DragEvent) {
		if (!this.options.onExternalDrop || !event.dataTransfer || isEditable(event.target)) {
			return false;
		}

		if (this.drag.source && this.drag.source.type !== "external") {
			return false;
		}

		return this.options.acceptExternal?.(event.dataTransfer) ?? true;
	}

	#where(target: DropTarget) {
		if (target.type === "stack") {
			return this.stackLabel(target.stack);
		}

		if (target.type === "split") {
			const where = findStack(this.layout, target.node)
				? this.stackLabel(target.node)
				: "the workspace";

			return `a new group ${SIDE_WORDS[target.side]} ${where}`;
		}

		return target.type === "float" ? "a floating window" : "a new window";
	}

	#reasonFor(target: DropTarget): WorkspaceChangeReason {
		if (target.type === "float" || target.type === "popout") {
			return target.type;
		}

		return "move";
	}

	#addDropped(created: Added<T>, target: DropTarget | undefined, event: DragEvent) {
		let tabs: T[] = [];

		if (Array.isArray(created)) {
			tabs = created;
		} else if (created) {
			tabs = [created];
		}

		if (tabs.length === 0) {
			return;
		}

		let next = addTab(this.layout, tabs[0], target);
		const stack = findTab(next, tabs[0].id)?.stack.id;

		for (const tab of tabs.slice(1)) {
			next = addTab(next, tab, stack ? { type: "stack", stack } : undefined);
		}

		if (stack) {
			next = activateTab(next, tabs[0].id);
		}

		this.apply(next, "external-drop", event);
	}
}

const key = Symbol("splite.workspace");

function expandTo(sizes: number[], index: number, size: number) {
	const next = [...sizes];
	const donor = next.reduce(
		(best, value, i) => (i !== index && (best < 0 || value > next[best]) ? i : best),
		-1,
	);

	if (donor < 0) {
		return next;
	}

	const delta = size - next[index];
	next[index] = size;
	next[donor] -= delta;

	return next;
}

export function setDock<T extends DockTab>(dock: DockContext<T>) {
	return setContext(key, dock);
}

export function getDock<T extends DockTab = DockTab>() {
	return getContext<DockContext<T>>(key);
}
