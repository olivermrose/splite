import { warnOnce } from "../dev";
import type { TabsetNode, WorkspaceNode } from "./types";

/**
 * The units a size string may carry, besides `%`.
 */
export const LENGTH_UNITS = ["px", "em", "rem", "vh", "vw"] as const;

type LengthUnit = (typeof LENGTH_UNITS)[number];

const LENGTH = new RegExp(`^\\s*(\\d*\\.?\\d+)(${LENGTH_UNITS.join("|")})\\s*$`);
const PERCENTAGE = /^\s*(\d*\.?\d+)%?\s*$/;

interface CollapsedTabset extends TabsetNode {
	collapsed: true;
}

/**
 * A tabset shown as only its header, whose `size` is what it expands to.
 */
export function isCollapsedTabset(node: WorkspaceNode): node is CollapsedTabset {
	return node.type === "tabset" && !!node.collapsed;
}

/**
 * A number, or a string without a unit (`"30%"`, `"30"`), clamped to 0..100;
 * anything else is `undefined`.
 */
export function toPercentage(size: number | string): number | undefined {
	if (typeof size === "number") {
		return Number.isFinite(size) ? clampPercentage(size) : undefined;
	}

	const match = PERCENTAGE.exec(size);
	return match ? clampPercentage(parseFloat(match[1])) : undefined;
}

interface ParsedLength {
	value: number;
	unit: LengthUnit;
}

/**
 * A size string with a length unit, like `"240px"`, as its number and unit;
 * anything else is `undefined`.
 */
export function parseLength(size: unknown): ParsedLength | undefined {
	if (typeof size !== "string") {
		return undefined;
	}

	const match = LENGTH.exec(size);
	return match ? { value: parseFloat(match[1]), unit: match[2] as LengthUnit } : undefined;
}

/**
 * A size given to the workspace as the model stores it: a percentage, or a
 * string with a length unit. Anything else warns and is `undefined`.
 */
export function parseSize(size: number | string): number | string | undefined {
	const percentage = toPercentage(size);
	if (percentage !== undefined) {
		return percentage;
	}

	if (parseLength(size)) {
		return size;
	}

	warnOnce(
		`Workspace sizes must be percentages (numbers) or strings with units (${LENGTH_UNITS.join(", ")}); received ${JSON.stringify(size)}`,
	);

	return undefined;
}

interface Sized {
	size?: number | string | undefined;
}

interface PercentageSized {
	size: number;
}

/**
 * Whether every node's size is a percentage, so they can be scaled together.
 */
export function hasPercentageSizes<Node extends Sized>(
	nodes: Node[],
): nodes is (Node & PercentageSized)[] {
	return nodes.every(({ size }) => typeof size === "number");
}

/**
 * Scales percentage sizes in place to add up to `total`, keeping their
 * proportions; equal shares if they're all 0.
 */
export function scaleSizes(nodes: Sized[], total: number) {
	if (!hasPercentageSizes(nodes)) {
		return;
	}

	const sum = nodes.reduce((result, { size }) => result + size, 0);

	for (const node of nodes) {
		node.size = sum > 0 ? (node.size / sum) * total : total / nodes.length;
	}
}

/**
 * Rounds a percentage to the 3 decimals layouts are compared at.
 */
export function formatLayoutNumber(number: number) {
	return parseFloat(number.toFixed(3));
}

export function layoutNumbersEqual(actual: number, expected: number) {
	return formatLayoutNumber(actual) === formatLayoutNumber(expected);
}

export function sizesEqual(a: number | string | undefined, b: number | string | undefined) {
	return typeof a === "number" && typeof b === "number" ? layoutNumbersEqual(a, b) : a === b;
}

function clampPercentage(size: number) {
	return Math.max(0, Math.min(100, size));
}
