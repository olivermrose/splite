import type { WorkspaceView } from "./context.svelte";
import {
	canCollapseTabset,
	getModelIndex,
	type SplitNode,
	type TabNode,
	type TabsetNode,
	type WorkspaceModel,
} from "./model/index";

export interface ParentTabsetState {
	isActive: boolean;
	/**
	 * How the tabset is shown, which can differ from the model while a
	 * separator is dragged or when it is collapsed to fit.
	 */
	isCollapsed: boolean;
	/**
	 * Collapsed only because it doesn't fit; the model has it expanded, and it
	 * can't be expanded until it fits.
	 */
	isCollapsedToFit: boolean;
	isCollapsible: boolean;
	isDragDisabled: boolean;
	isFloating: boolean;
	isMaximized: boolean;
	isRoot: boolean;
	selectedTabId: string | undefined;
}

export interface ParentTabState {
	isCloseDisabled: boolean;
	isDragDisabled: boolean;
	/**
	 * True even if the tabset is covered by another, maximized tabset.
	 */
	isSelected: boolean;
	/**
	 * Selected, in a tabset that is neither collapsed nor covered by a
	 * maximized tabset.
	 */
	isVisible: boolean;
	tabsetId: string;
}

interface DisabledState {
	disabled: boolean;
}

interface TabsetDragState extends DisabledState {
	model: WorkspaceModel;
	dragGroup: string | undefined;
}

export function getTabsetState(view: WorkspaceView, tabset: TabsetNode): ParentTabsetState {
	const { model, index } = view;
	const isCollapsed = view.isCollapsed(tabset);
	const isFloating = index.floatingTabsetIds.has(tabset.id);

	return {
		isActive: view.activeTabsetId === tabset.id,
		isCollapsed,
		isCollapsedToFit: isCollapsed && view.collapseToFit.get(tabset.id) === true,
		isCollapsible:
			!view.disabled &&
			(isFloating || isTabsetCollapsible(index.parentsById.get(tabset.id), tabset)),
		isDragDisabled: isTabsetDragDisabled(view, tabset),
		isFloating,
		isMaximized: model.maximizedTabsetId === tabset.id,
		isRoot: model.root.id === tabset.id,
		selectedTabId: tabset.selectedId,
	};
}

export function getTabState(view: WorkspaceView, tabset: TabsetNode, tab: TabNode): ParentTabState {
	return {
		isCloseDisabled: isTabCloseDisabled(view, tab),
		isDragDisabled: isTabDragDisabled(view, tab),
		isSelected: tabset.selectedId === tab.id,
		isVisible: isTabVisible(view, tabset, tab),
		tabsetId: tabset.id,
	};
}

/**
 * `disabled` locks the arrangement, which also stops tabs from closing and
 * moving.
 */
export function isTabCloseDisabled({ disabled }: DisabledState, tab: TabNode) {
	return disabled || !!tab.disableClose;
}

export function isTabDragDisabled({ disabled }: DisabledState, tab: TabNode) {
	return disabled || !!tab.disableDrag;
}

/**
 * Whether a tabset in a split can collapse, or expand once collapsed.
 */
export function isTabsetCollapsible(parent: SplitNode | undefined, tabset: TabsetNode) {
	return !!tabset.collapsed || canCollapseTabset(parent, tabset);
}

/**
 * Whether a tab is selected in a tabset that is shown open and not covered by a
 * maximized tabset (floating tabsets never are).
 */
export function isTabVisible(view: WorkspaceView, tabset: TabsetNode, tab: TabNode) {
	if (tabset.selectedId !== tab.id) {
		return false;
	}

	const { maximizedTabsetId } = view.model;

	return maximizedTabsetId === undefined || view.index.floatingTabsetIds.has(tabset.id)
		? !view.isCollapsed(tabset)
		: maximizedTabsetId === tabset.id;
}

/**
 * Whether a tabset can't be dragged as a whole: dragging is disabled, a tab
 * disables it, a tabset is maximized, or it's the root with nowhere else to go.
 * A floating tabset is only blocked by `disabled` and its own flag, since
 * dragging it moves it.
 */
export function isTabsetDragDisabled(view: TabsetDragState, tabset: TabsetNode) {
	const { model, disabled, dragGroup } = view;
	if (disabled || tabset.disableDrag) {
		return true;
	}

	if (getModelIndex(model).floatingTabsetIds.has(tabset.id)) {
		return false;
	}

	return (
		tabset.tabs.some(({ disableDrag }) => disableDrag) ||
		(model.root.id === tabset.id && (dragGroup === undefined || !!tabset.keepWhenEmpty)) ||
		model.maximizedTabsetId !== undefined
	);
}
