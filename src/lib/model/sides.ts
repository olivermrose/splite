import type {
	Orientation,
	Side,
	TabDropTarget,
	TabIndexDropTarget,
	TabRegionDropTarget,
} from "./types";

/**
 * A target on a tabset rather than at a workspace edge.
 */
export type TabsetDropTarget = TabIndexDropTarget | TabRegionDropTarget;

/**
 * The orientation of a split that puts something on this side.
 */
export function orientationOf(side: Side): Orientation {
	return side === "left" || side === "right" ? "horizontal" : "vertical";
}

/**
 * Whether this side comes first in a split's `children`.
 */
export function isLeading(side: Side) {
	return side === "left" || side === "top";
}

interface CenterDropTarget extends TabRegionDropTarget {
	region: "center";
}

/**
 * A target that adds to a tabset's tabs, rather than putting a tabset beside
 * it.
 */
type MergeTarget = TabIndexDropTarget | CenterDropTarget;

export function isMergeTarget(target: TabDropTarget): target is MergeTarget {
	return "index" in target || ("region" in target && target.region === "center");
}

/**
 * Turns screen sides into `children` order, where a right-to-left layout's
 * first child is on the right.
 */
export function toModelSides(target: TabDropTarget, isRightToLeft: boolean): TabDropTarget {
	if (!isRightToLeft || "index" in target) {
		return target;
	}

	const side = "edge" in target ? target.edge : target.region;
	if (side !== "left" && side !== "right") {
		return target;
	}

	const mirrored = side === "left" ? "right" : "left";

	return "edge" in target ? { edge: mirrored } : { ...target, region: mirrored };
}
