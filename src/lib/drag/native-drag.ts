import type { WorkspaceView } from "../context.svelte";
import { isHTMLElement } from "../dom";
import { createId, type DragNode, type DragSource } from "../model/index";
import { isCopyModifierPressed } from "./copy-modifier";
import { watchDragOver } from "./drag-over";

/**
 * The type a workspace's own drags carry, which external drops leave to the
 * workspaces that share them.
 */
export const WORKSPACE_DRAG_TYPE = "application/x-splite-workspace";

/**
 * A tab or tabset dragged with the browser's drag and drop, so it can land in
 * another workspace that shares its `dragGroup`: in this page, a popout, or
 * another page.
 */
interface NativeDrag {
	id: string;
	dragGroup: string;
	node: DragNode;
	source: DragSource;
	sourceInfo: unknown;
	sourceWorkspaceId: string | undefined;

	/**
	 * The workspace it came from, or `null` for a drag from another page.
	 */
	owner: WorkspaceView | null;

	/**
	 * Takes the node out of the workspace it came from, once another one
	 * accepted it.
	 */
	removeFromSource: () => void;
}

/**
 * Tells other pages a drag started, with what they need to take it.
 */
interface StartMessage {
	version: 1;
	type: "start";
	dragGroup: string;
	id: string;
	node: DragNode;
	source: DragSource;
	sourceInfo: unknown;
	sourceWorkspaceId: string | undefined;
}

/**
 * Tells the page a drag came from to remove its node, or other pages that it
 * ended.
 */
interface RemoveOrEndMessage {
	version: 1;
	type: "remove" | "end";
	id: string;
}

type Message = StartMessage | RemoveOrEndMessage;

const CHANNEL = "splite-workspace";
const REMOVE_WINDOW = 5000;

const listeners = new Set<() => void>();

let current: NativeDrag | null = null;
let channel: BroadcastChannel | undefined;
let channelUsers = 0;

/**
 * Drags this page shared, which another page can still take for a moment after
 * they end.
 */
const shared = new Map<string, NativeDrag>();

function dragType(id: string) {
	return `${WORKSPACE_DRAG_TYPE};id=${id}`;
}

function getNativeDrag() {
	return current;
}

function setNativeDrag(drag: NativeDrag | null) {
	if (current === drag) return;

	const previous = current;
	current = drag;

	if (previous && shared.has(previous.id)) {
		post({
			version: 1,
			type: "end",
			id: previous.id,
		});

		setTimeout(() => shared.delete(previous.id), REMOVE_WINDOW);
	}

	for (const listener of listeners) {
		listener();
	}
}

function subscribe(listener: () => void) {
	listeners.add(listener);
	return () => listeners.delete(listener);
}

function post(message: Message) {
	try {
		channel?.postMessage(message);
		return true;
	} catch {
		// Data that can't be cloned keeps the drag within this page.
		return false;
	}
}

function receive({ data }: MessageEvent<Message>) {
	if (data?.version !== 1) return;

	if (data.type === "start") {
		setNativeDrag({
			id: data.id,
			dragGroup: data.dragGroup,
			node: data.node,
			source: data.source,
			sourceInfo: data.sourceInfo,
			sourceWorkspaceId: data.sourceWorkspaceId,
			owner: null,
			removeFromSource: () => post({ version: 1, type: "remove", id: data.id }),
		});
	} else if (data.type === "remove") {
		const drag = shared.get(data.id);
		if (!drag) return;

		shared.delete(data.id);
		drag.removeFromSource();
	} else if (data.type === "end" && current?.id === data.id && !current.owner) {
		setNativeDrag(null);
	}
}

/**
 * Opens the channel to other pages while a workspace that shares drags with
 * them is mounted.
 */
export function joinChannel() {
	if (typeof BroadcastChannel === "undefined") {
		return () => {};
	}

	if (channelUsers++ === 0) {
		channel = new BroadcastChannel(CHANNEL);
		channel.addEventListener("message", receive);
	}

	return () => {
		if (--channelUsers > 0) return;

		channel?.removeEventListener("message", receive);
		channel?.close();
		channel = undefined;
	};
}

/**
 * Tells other pages about a drag, so their workspaces can take it.
 */
function shareNativeDrag(drag: NativeDrag) {
	const sent = post({
		version: 1,
		type: "start",
		dragGroup: drag.dragGroup,
		id: drag.id,
		node: drag.node,
		source: drag.source,
		sourceInfo: drag.sourceInfo,
		sourceWorkspaceId: drag.sourceWorkspaceId,
	});

	if (sent) {
		shared.set(drag.id, drag);
	}
}

/**
 * The group a native drag joins, whether other pages can take it, and the
 * `sourceInfo` it carries.
 */
interface NativeDragOptions {
	dragGroup: string;
	shareWithPages: boolean;
	sourceInfo: unknown;
}

/**
 * Lets a press on a tab or header start the browser's drag and drop, with the
 * node as a drag other workspaces in the same `dragGroup` can take. Returns the
 * cleanup for a press that never became a drag.
 */
export function startNativeDrag(
	view: WorkspaceView,
	source: DragSource,
	el: HTMLElement,
	options: NativeDragOptions,
) {
	const doc = el.ownerDocument;
	const draggable = el.getAttribute("draggable");
	el.draggable = true;

	let drag: NativeDrag | null = null;

	function restore() {
		if (draggable === null) {
			el.removeAttribute("draggable");
		} else {
			el.setAttribute("draggable", draggable);
		}
	}

	function stop() {
		doc.removeEventListener("pointerup", released, true);
		doc.removeEventListener("pointercancel", released, true);

		el.removeEventListener("dragstart", dragstart);
		el.removeEventListener("dragend", dragend);

		restore();
	}

	function released() {
		if (!drag) stop();
	}

	function dragstart(event: DragEvent) {
		const from = event.target as HTMLElement;
		if (from !== el && from.getAttribute("draggable") === "true") {
			return;
		}

		const node = view.api.internal.nodeOf(source);
		if (!node || !event.dataTransfer) {
			event.preventDefault();
			return stop();
		}

		const id = createId();

		event.dataTransfer.effectAllowed = "copyMove";
		event.dataTransfer.setData(WORKSPACE_DRAG_TYPE, "");
		event.dataTransfer.setData(dragType(id), "");

		drag = {
			id,
			dragGroup: options.dragGroup,
			node,
			source,
			sourceInfo: options.sourceInfo,
			sourceWorkspaceId: view.id,
			owner: view,
			removeFromSource: () => view.api.internal.removeTransferred(source),
		};

		if (options.shareWithPages) {
			shareNativeDrag(drag);
		}

		setNativeDrag(drag);
		view.drag.source = source;
	}

	function dragend() {
		if (drag && getNativeDrag() === drag) {
			setNativeDrag(null);
		}

		view.drag.source = null;
		stop();
	}

	doc.addEventListener("pointerup", released, true);
	doc.addEventListener("pointercancel", released, true);

	el.addEventListener("dragstart", dragstart);
	el.addEventListener("dragend", dragend);

	return stop;
}

/**
 * Takes native drags in this workspace's `dragGroup` that are dragged over it.
 * Returns the cleanup.
 */
export function bindNativeDrop(view: WorkspaceView, dragGroup: string) {
	const root = view.root;
	if (!root) return () => {};

	const doc = root.ownerDocument;
	const win = doc.defaultView ?? window;

	function resolve(event: DragEvent) {
		const drag = getNativeDrag();
		if (!drag || drag.dragGroup !== dragGroup || !event.dataTransfer) {
			return undefined;
		}

		const types = [...event.dataTransfer.types].map((type) => type.toLowerCase());
		if (!drag.owner && !types.includes(dragType(drag.id).toLowerCase())) {
			return undefined;
		}

		const path = event.composedPath()[0];
		const over = isHTMLElement(path) ? path.closest("[data-workspace]") : null;

		if (over !== root) return undefined;

		const local = drag.owner === view;
		const isCopy = isCopyModifierPressed(event, win) && view.api.internal.canCopy();
		const target = view.dropTargetAt(event, drag.source, !local || isCopy);

		const origin = {
			sourceInfo: drag.sourceInfo,
			sourceWorkspaceId: drag.sourceWorkspaceId,
		};

		const rejected =
			!target ||
			view.api.internal.dropDisabled(
				drag.node,
				target,
				isCopy,
				local ? "local" : "external",
				origin,
			);

		// A copy the app declines can move instead only within this workspace,
		// and only to the same place.
		const canMove = local && (!isCopy || view.isMoveTarget(target, event, drag.source));

		return {
			drag,
			local,
			isCopy,
			canMove,
			target: rejected ? undefined : target,
			origin,
		};
	}

	const unsubscribe = subscribe(() => {
		if (!getNativeDrag()) {
			view.drag.hideDrop();
		}
	});

	const stopWatching = watchDragOver(doc, {
		takes: (event) =>
			[...(event.dataTransfer?.types ?? [])].some(
				(type) => type.toLowerCase() === WORKSPACE_DRAG_TYPE,
			),
		over: (event) => {
			const resolved = resolve(event);
			if (!resolved) return false;

			view.drag.showDrop(resolved.target, resolved.isCopy);

			if (resolved.target) {
				event.preventDefault();
				event.dataTransfer!.dropEffect = resolved.isCopy ? "copy" : "move";
			}

			return true;
		},
		leave: () => view.drag.hideDrop(),
		drop: (event) => {
			const resolved = resolve(event);
			view.drag.hideDrop();

			if (!resolved?.target) return;

			event.preventDefault();

			const { drag, local, isCopy, canMove, target, origin } = resolved;
			setNativeDrag(null);

			const dropped = view.api.internal.drop(drag.node, target, {
				source: local ? "local" : "external",
				isCopy,
				canMove,
				origin,
				event,
			});

			if (dropped && !local && !isCopy) {
				drag.removeFromSource();
			}
		},
	});

	return () => {
		unsubscribe();
		stopWatching();
	};
}
