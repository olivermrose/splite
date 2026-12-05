import type { WorkspaceView } from "../context.svelte";
import { isHTMLElement } from "../dom";
import type { TabDropTarget, TabNode } from "../model/index";
import { watchDragOver } from "./drag-over";
import { WORKSPACE_DRAG_TYPE } from "./native-drag";

/**
 * Lets the workspace take drags from outside it, like files or links, and turn
 * them into tabs.
 */
export interface AcceptExternalDrop {
	/**
	 * The data types to accept, like `"Files"` or `"text/uri-list"`. Compared
	 * without case.
	 */
	types: string[];

	/**
	 * The tab to add for what was dropped, or nothing to refuse it.
	 */
	createTab: (dataTransfer: DataTransfer, target: TabDropTarget) => TabNode | null | undefined;
}

/**
 * Listens for drags from outside the page over the workspace. Returns the
 * cleanup.
 */
export function bindExternalDrop(
	view: WorkspaceView,
	options: () => AcceptExternalDrop | undefined,
) {
	const root = view.root;
	if (!root) return () => {};

	function accepts(event: DragEvent) {
		const accepted = options()?.types.map((type) => type.toLowerCase()) ?? [];
		const types = [...(event.dataTransfer?.types ?? [])].map((type) => type.toLowerCase());

		return (
			accepted.some((type) => types.includes(type)) && !types.includes(WORKSPACE_DRAG_TYPE)
		);
	}

	function targetOf(event: DragEvent) {
		const over = isHTMLElement(event.target) ? event.target.closest("[data-workspace]") : null;
		if (over !== root || view.api.internal.refusesDrops()) {
			return undefined;
		}

		return view.dropTargetAt(event, undefined, true);
	}

	return watchDragOver(root.ownerDocument, {
		takes: accepts,
		over: (event) => {
			if (!accepts(event) || event.defaultPrevented || !event.dataTransfer) {
				return false;
			}

			const effect = getExternalDropEffect(event.dataTransfer.effectAllowed);
			if (!effect) return false;

			const target = targetOf(event);
			view.drag.showDrop(target, false);

			if (target) {
				event.preventDefault();
				event.dataTransfer.dropEffect = effect;
			}

			return true;
		},
		leave: () => view.drag.hideDrop(),
		drop: (event) => {
			if (!accepts(event) || !event.dataTransfer) {
				return;
			}

			const target = targetOf(event);
			view.drag.hideDrop();

			if (!target) return;

			event.preventDefault();

			const tab = options()?.createTab(event.dataTransfer, target);

			if (tab) {
				view.api.internal.drop(
					{
						type: "tab",
						tab,
					},
					target,
					{
						source: "new",
						event,
					},
				);
			}
		},
	});
}

/**
 * The drop effect for a drag from outside any workspace: one the source allows,
 * preferring `"copy"`; `undefined` if none is allowed.
 */
function getExternalDropEffect(effectAllowed: string): "copy" | "link" | "move" | undefined {
	switch (effectAllowed) {
		case "all":
		case "copy":
		case "copyLink":
		case "copyMove":
		case "uninitialized":
			return "copy";
		case "linkMove":
		case "move":
			return "move";
		case "link":
			return "link";
		default:
			return undefined;
	}
}
