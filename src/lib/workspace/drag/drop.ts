import { warnOnce } from "../dev";
import {
	createId,
	findTab,
	findTabset,
	findTabsetContainingTab,
	hasConflictingIds,
	insertTab,
	insertTabset,
	moveTab,
	moveTabset,
	type DragNode,
	type DragSource,
	type TabDropTarget,
	type TabNode,
	type TabsetNode,
	type WorkspaceModel,
} from "../model/index";

/**
 * Where a drop comes from: this workspace, another one, or a new tab from
 * `startExternalDrag` or an external drop.
 */
export type DropSource = "local" | "external" | "new";

/**
 * The workspace a node dragged in from another workspace came from.
 */
export interface DropOrigin {
	sourceInfo: unknown;
	sourceWorkspaceId: string | undefined;
}

/**
 * What `disableDrop` receives, once per dragged tab; a dragged tabset with no
 * tabs asks once with `tab` undefined.
 */
export interface DisableDropArgs {
	/**
	 * Whether the drop would add a copy and leave the original where it is.
	 */
	isCopy: boolean;

	model: WorkspaceModel;
	source: DropSource;
	sourceInfo: unknown;
	sourceWorkspaceId: string | undefined;
	tab: TabNode | undefined;
	tabset: TabsetNode | undefined;
	target: TabDropTarget;
}

export type DisableDrop = boolean | ((args: DisableDropArgs) => boolean);

export type CopyTab = (tab: TabNode, target: TabDropTarget) => TabNode | null | undefined;

export type CopyTabset = (
	tabset: TabsetNode,
	copyTab: (tab: TabNode) => TabNode,
	target: TabDropTarget,
) => TabsetNode | null | undefined;

/**
 * The drop settings a workspace was given.
 */
interface DropSettings {
	disabled: boolean;
	disableDrop: DisableDrop | undefined;
}

/**
 * A drop to check against a workspace's drop settings.
 */
interface DropRequest extends DropSettings {
	model: WorkspaceModel;
	node: DragNode;
	target: TabDropTarget;
	isCopy: boolean;
	source: DropSource;
	origin?: DropOrigin | undefined;
}

/**
 * A drop to apply to a model, and how to copy for a copy drop.
 */
interface DropOperation {
	node: DragNode;
	target: TabDropTarget;
	mode: "move" | "copy" | "insert";
	copyTab?: CopyTab | undefined;
	copyTabset?: CopyTabset | undefined;
}

/**
 * A node to copy for a copy drop, and the app's functions that copy it.
 */
interface CopyRequest {
	copyTab: CopyTab | undefined;
	copyTabset: CopyTabset | undefined;
	model: WorkspaceModel;
	node: DragNode;
	target: TabDropTarget;
}

/**
 * The dragged node a source names in `model`, if it's still there.
 */
export function nodeOf(model: WorkspaceModel, source: DragSource): DragNode | undefined {
	if (source.type === "tab") {
		const tab = findTab(model, source.tabId);
		return tab ? { type: "tab", tab } : undefined;
	}

	const tabset = findTabset(model, source.tabsetId);
	return tabset ? { type: "tabset", tabset } : undefined;
}

/**
 * Whether a workspace takes no drops at all, so nothing needs to be dragged
 * over it to tell.
 */
export function refusesAllDrops({ disabled, disableDrop }: DropSettings) {
	return disabled || disableDrop === true;
}

export function isDropDisabled({
	disabled,
	disableDrop,
	model,
	node,
	target,
	isCopy,
	source,
	origin,
}: DropRequest): boolean {
	if (refusesAllDrops({ disabled, disableDrop })) {
		return true;
	}

	if (source !== "local" && !isCopy) {
		if (node.type === "tabset" && node.tabset.keepWhenEmpty) {
			return true;
		}

		if (hasConflictingIds(model, node, target)) {
			return true;
		}
	}

	if (typeof disableDrop !== "function") {
		return false;
	}

	const base = {
		isCopy,
		model,
		source,
		sourceInfo: origin?.sourceInfo,
		sourceWorkspaceId: origin?.sourceWorkspaceId,
	};

	if (node.type === "tab") {
		const tabset = findTabsetContainingTab(model, node.tab.id);

		return disableDrop({
			...base,
			tab: node.tab,
			tabset,
			target,
		});
	}

	const tabs = node.tabset.tabs;

	if (tabs.length === 0) {
		return disableDrop({
			...base,
			tab: undefined,
			tabset: node.tabset,
			target,
		});
	}

	return tabs.some((tab, offset) =>
		disableDrop({
			...base,
			tab,
			tabset: node.tabset,
			target: "index" in target ? { ...target, index: target.index + offset } : target,
		}),
	);
}

/**
 * The model after a drop, with a target in model order: a move, a copy, or a
 * tab or tabset from elsewhere. A copy the app declines (`copyTab` returns
 * `null`) returns `undefined`, so the caller can move instead.
 */
export function applyDrop(
	model: WorkspaceModel,
	{ node, target, mode, copyTab, copyTabset }: DropOperation,
): WorkspaceModel | undefined {
	if (mode === "move") {
		return node.type === "tab"
			? moveTab(model, node.tab.id, target)
			: moveTabset(model, node.tabset.id, target);
	}

	const inserted =
		mode === "copy"
			? copyNode({
					copyTab,
					copyTabset,
					model,
					node,
					target,
				})
			: node;

	if (!inserted) return undefined;

	return inserted.type === "tab"
		? insertTab(model, inserted.tab, target)
		: insertTabset(model, inserted.tabset, target);
}

/**
 * The copy to drop for a copy drag, or `undefined` to move instead (the app
 * returned `null`, or a copy that is invalid or reuses ids).
 */
function copyNode({ copyTab, copyTabset, model, node, target }: CopyRequest): DragNode | undefined {
	let copy: DragNode;

	if (node.type === "tab") {
		const tab = copyTab?.(node.tab, target);
		if (!tab) return undefined;

		if (!isTab(tab)) {
			warnOnce("copyTab must return a tab (with an id) or null");
			return undefined;
		}

		copy = { tab, type: "tab" };
	} else {
		const tabset = copyTabset?.(
			node.tabset,
			(tab) => copyTab?.(tab, target) ?? { ...tab, id: createId() },
			target,
		);

		if (!tabset) return undefined;

		if (
			tabset.type !== "tabset" ||
			typeof tabset.id !== "string" ||
			!Array.isArray(tabset.tabs) ||
			!tabset.tabs.every(isTab)
		) {
			warnOnce("copyTabset must return a tabset (with an id and tabs) or null");
			return undefined;
		}

		const ids = new Set([tabset.id, ...tabset.tabs.map(({ id }) => id)]);

		if (ids.size !== tabset.tabs.length + 1) {
			warnOnce("copyTabset returned a tabset with duplicate ids");
			return undefined;
		}

		copy = {
			tabset: {
				...tabset,
				selectedId: copiedSelectedId(node.tabset, tabset),
			},
			type: "tabset",
		};
	}

	if (hasConflictingIds(model, copy, target)) {
		warnOnce(
			node.type === "tab"
				? "copyTab returned a tab with an id that's already in use"
				: "copyTabset returned a tabset with an id that's already in use",
		);

		return undefined;
	}

	return copy;
}

function isTab(tab: TabNode | null | undefined): tab is TabNode {
	return !!tab && typeof tab === "object" && typeof tab.id === "string";
}

/**
 * The copy's own selection, or else the tab at the original's selected
 * position.
 */
function copiedSelectedId(original: TabsetNode, copy: TabsetNode) {
	if (copy.tabs.some(({ id }) => id === copy.selectedId)) {
		return copy.selectedId;
	}

	const index = original.tabs.findIndex(({ id }) => id === original.selectedId);
	return copy.tabs[index]?.id ?? copy.tabs[0]?.id;
}
