import { warnOnce } from "../dev";
import { isControlWithin } from "../dom";
import type { DragNode, DragSource, TabDropTarget, TabNode } from "../model/index";
import type { WorkspaceView } from "../context.svelte";
import { isTabDragDisabled } from "../state";
import { getCopyModifierKey, isCopyModifierPressed } from "./copy-modifier";
import { isSameDropTarget } from "./drop-target";
import { followPress } from "./gesture";
import { startNativeDrag } from "./native-drag";
import { positionPreview } from "./preview";

const DRAG_THRESHOLD = 5;

/**
 * What the drag preview shows: a tab or tabset from this workspace, or a new
 * tab.
 */
export interface DragPreviewState {
	/**
	 * Whether dropping adds a copy and leaves the original where it is.
	 */
	isCopy: boolean;
}

/**
 * A tab dragged in from outside, with `startExternalDrag`.
 */
export interface ExternalDragOptions {
	tab: TabNode;

	/**
	 * What the drag preview shows. The tab's title by default.
	 */
	preview?: string;
}

/**
 * Where an external drag dropped its tab.
 */
export interface ExternalDragDrop {
	target: TabDropTarget;
}

/**
 * Where an external drag dropped its tab, or `null` if it didn't.
 */
export type ExternalDragResult = ExternalDragDrop | null;

interface NewTab {
	tab: TabNode;
	preview: string | undefined;
	resolve: (result: ExternalDragResult) => void;
}

/**
 * Follows a pointer that drags a tab, a tabset or a new tab, and drops it where
 * it's released.
 */
export class TabDragging {
	/**
	 * What's being dragged from this workspace, once the pointer passes the
	 * threshold.
	 */
	public source = $state.raw<DragSource | null>(null);

	/**
	 * A tab dragged in with `startExternalDrag`, once the pointer passes the
	 * threshold.
	 */
	public newTab = $state.raw<NewTab | null>(null);

	public target = $state.raw<TabDropTarget | undefined>();
	public isCopy = $state(false);

	/**
	 * Whether something dragged with the browser's drag and drop, like a file,
	 * is over the workspace.
	 */
	public external = $state(false);

	/**
	 * The preview element, which the workspace renders while something is
	 * dragged.
	 */
	public preview: HTMLElement | null = null;

	readonly #view: WorkspaceView;
	#stopTracking: (() => void) | undefined;

	public constructor(view: WorkspaceView) {
		this.#view = view;
	}

	public get active() {
		return !!this.source || !!this.newTab;
	}

	public pressTab(event: PointerEvent, tabId: string, el: HTMLElement) {
		if (event.button !== 0 || event.defaultPrevented || isControlWithin(el, event.target)) {
			return;
		}

		const tab = this.#view.index.tabsById.get(tabId);

		if (!tab || isTabDragDisabled(this.#view, tab)) {
			return;
		}

		this.start({ type: "tab", tabId }, event, el);
	}

	/**
	 * Starts following a press that drags a tabset by its header.
	 */
	public pressTabset(event: PointerEvent, tabsetId: string, header: HTMLElement) {
		this.start({ type: "tabset", tabsetId }, event, header);
	}

	/**
	 * Follows a press from outside the workspace, and adds `tab` where it's
	 * released.
	 */
	public startNew(event: PointerEvent, tab: TabNode, preview: string | undefined) {
		return new Promise<ExternalDragResult>((resolve) => {
			const el = (event.currentTarget ?? event.target) as HTMLElement | null;

			if (!el || el.ownerDocument !== this.#view.root?.ownerDocument) {
				warnOnce(
					"startExternalDrag requires an event for an element in the same document as the workspace",
				);

				return resolve(null);
			}

			if (event.button !== 0 || event.buttons === 0) {
				return resolve(null);
			}

			this.start(null, event, el, { tab, preview, resolve });
		});
	}

	/**
	 * Shows where something dragged with the browser's drag and drop would
	 * drop, or that it wouldn't.
	 */
	public showDrop(target: TabDropTarget | undefined, isCopy: boolean) {
		this.external = true;
		this.target = target;
		this.isCopy = isCopy && !!target;
	}

	public hideDrop() {
		this.external = false;
		this.target = undefined;
		this.isCopy = false;
	}

	public cancel() {
		this.#stopTracking?.();
	}

	private start(source: DragSource | null, down: PointerEvent, el: HTMLElement, newTab?: NewTab) {
		if (!this.#view.root) {
			return newTab?.resolve(null);
		}

		this.cancel();

		const dragGroup = this.#view.dragGroup;

		if (source && dragGroup && down.pointerType === "mouse") {
			this.#stopTracking = startNativeDrag(this.#view, source, el, {
				dragGroup,
				shareWithPages: !this.#view.disableDragBetweenApps,
				sourceInfo: this.#view.dragSourceInfo,
			});

			return;
		}

		const win = el.ownerDocument.defaultView ?? window;
		const html = el.ownerDocument.documentElement;
		const cursor = html.style.cursor;

		let point = { clientX: down.clientX, clientY: down.clientY };
		let isCopy = false;
		let canMove = true;

		const node = (): DragNode | undefined =>
			newTab ? { type: "tab", tab: newTab.tab } : this.#view.api.internal.nodeOf(source!);

		const hitTest = (isExternal: boolean) => {
			const { clientX, clientY } = point;
			if (
				clientX < 0 ||
				clientY < 0 ||
				clientX >= win.innerWidth ||
				clientY >= win.innerHeight
			) {
				return undefined;
			}

			return this.#view.dropTargetAt(point, source ?? undefined, isExternal);
		};

		const updateTarget = (copyKey: boolean) => {
			const dragged = node();
			if (!dragged) return this.cancel();

			isCopy = copyKey && !newTab && this.#view.api.internal.canCopy();

			let next = hitTest(!!newTab || isCopy);
			canMove = !isCopy || this.#view.isMoveTarget(next, point, source ?? undefined);

			const rejected =
				!!next &&
				this.#view.api.internal.dropDisabled(
					dragged,
					next,
					isCopy,
					newTab ? "new" : "local",
				);

			if (rejected) next = undefined;

			html.style.cursor = rejected ? "not-allowed" : isCopy && next ? "copy" : cursor;

			if (!isSameDropTarget(this.target, next)) {
				this.target = next;
			}

			this.isCopy = isCopy && !!next;
		};

		const stop = followPress(down, el, {
			threshold: DRAG_THRESHOLD,
			move: (event, first) => {
				point = { clientX: event.clientX, clientY: event.clientY };

				if (first) {
					if (newTab) {
						this.newTab = newTab;
					} else {
						this.source = source;
					}
				}

				positionPreview(this.preview, point);
				updateTarget(isCopyModifierPressed(event, win));
			},
			key: (event) => {
				if (event.key === getCopyModifierKey(win)) {
					updateTarget(isCopyModifierPressed(event, win));
				}
			},
			end: ({ active, commit, event }) => {
				if (this.#stopTracking === stop) {
					this.#stopTracking = undefined;
				}

				const dropped = commit && active ? this.target : undefined;

				if (active) {
					this.source = null;
					this.newTab = null;
					this.target = undefined;
					this.isCopy = false;
				}

				const dragged = node();

				if (!dropped || !dragged) {
					return newTab?.resolve(null);
				}

				if (newTab) {
					const added = this.#view.api.internal.drop(dragged, dropped, {
						source: "new",
						event,
					});

					return newTab.resolve(added ? { target: dropped } : null);
				}

				this.#view.api.internal.drop(dragged, dropped, {
					source: "local",
					isCopy,
					canMove,
					event,
				});
			},
		});

		this.#stopTracking = stop;
	}
}
