import { getClientScale } from "../dom";
import {
	findTabsetContainingTab,
	createId,
	insertTab,
	moveSource,
	orientationOf,
	toModelSides,
	type DragSource,
	type TabDropRegion,
	type WorkspaceDropEdge,
	type WorkspaceModel,
} from "../model/index";

export interface DropIndicatorInsets {
	bottom: number;
	left: number;
	right: number;
	top: number;
}

/**
 * Insets (in layout pixels) that place the drop indicator over a region of
 * `panelsElement` within `containerElement`; edge regions cover `fraction` of
 * it. Every region sets all four insets, so changes can be animated.
 */
export function measureDropIndicatorInsets(
	containerElement: HTMLElement,
	panelsElement: HTMLElement,
	region: TabDropRegion,
	fraction: number = 0.5,
): DropIndicatorInsets {
	const containerRect = containerElement.getBoundingClientRect();
	const panelsRect = panelsElement.getBoundingClientRect();

	const scaleX = getClientScale(containerElement, "horizontal");
	const scaleY = getClientScale(containerElement, "vertical");

	let left = (panelsRect.left - containerRect.left) / scaleX;
	let top = (panelsRect.top - containerRect.top) / scaleY;
	let width = panelsRect.width / scaleX;
	let height = panelsRect.height / scaleY;

	switch (region) {
		case "bottom": {
			top += height * (1 - fraction);
			height *= fraction;
			break;
		}
		case "left": {
			width *= fraction;
			break;
		}
		case "right": {
			left += width * (1 - fraction);
			width *= fraction;
			break;
		}
		case "top": {
			height *= fraction;
			break;
		}
	}

	return {
		bottom: containerRect.height / scaleY - top - height,
		left,
		right: containerRect.width / scaleX - left - width,
		top,
	};
}

/**
 * The fraction of the workspace a drop at an edge would fill, worked out by
 * dropping there: the source itself when it's from this workspace, or else a
 * stand-in tab.
 */
export function getWorkspaceEdgeShare(
	model: WorkspaceModel,
	edge: WorkspaceDropEdge,
	source: DragSource | undefined,
	isRightToLeft: boolean,
): number {
	const target = toModelSides({ edge }, isRightToLeft);
	const standIn = { id: createId(), data: null };
	const dropped = source ? moveSource(model, source, target) : insertTab(model, standIn, target);

	const { root } = dropped;
	const tabId = source?.type === "tab" ? source.tabId : standIn.id;

	const insertedId =
		source?.type === "tabset" ? source.tabsetId : findTabsetContainingTab(dropped, tabId)?.id;

	const inserted =
		root.type === "split" && root.orientation === orientationOf(edge)
			? root.children.find(({ id }) => id === insertedId)
			: undefined;

	return typeof inserted?.size === "number" ? inserted.size / 100 : 0.5;
}
