import { bindDrag, bindDragPreview, dragThreshold, isRTL } from "@ui-sdk/core";
import type { DragPreview, ResizeDraft } from "@ui-sdk/core";

import type { DockContext } from "./dock.svelte.js";
import type { DockTab, DropTarget, Rect, StackNode } from "./model/index.js";

import { clientOrigin, domRect, isInside, MAIN, relativeRect } from "./dom.js";
import {
	bodyZone,
	contains,
	edgeAt,
	findStack,
	findTab,
	insertIndex,
	sideRect,
} from "./model/index.js";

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

const EDGE_REACH = 24;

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

		// oxlint-disable-next-line typescript/no-unsafe-type-assertion -- `?.` covers non-nodes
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
		// oxlint-disable-next-line typescript/no-unsafe-type-assertion -- bound on an element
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

		// oxlint-disable-next-line func-style -- hoisting drops root/key narrowing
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

		return undefined;
	}

	#isOnly(source: DragSource, stack: StackNode) {
		return source.type === "tab"
			? stack.tabs.length === 1 && stack.tabs[0] === source.id
			: source.type === "stack" && stack.id === source.id;
	}
}
