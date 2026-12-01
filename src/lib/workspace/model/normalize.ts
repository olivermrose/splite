import { DEV, warnOnce } from "../dev";
import { isCollapsedTabset, scaleSizes } from "./sizes";
import { getAllTabsets } from "./tree";
import type {
	FloatingTabsetNode,
	TabNode,
	TabsetNode,
	WorkspaceModel,
	WorkspaceModelInput,
	WorkspaceNode,
	WorkspaceNodeInput,
} from "./types";

/**
 * The size a floating tabset gets when its own is missing or invalid.
 */
export const DEFAULT_FLOATING_SIZE = { width: 320, height: 240 };

/**
 * Tidies a model whose nodes nothing else holds, in place: selects a tab in
 * each tabset, drops empty tabsets (unless kept) and splits with fewer than two
 * children, flattens splits into a parent of the same orientation, and scales
 * sizes to add up to 100. Nodes may be replaced, so find them again afterward.
 */
export function normalize<T, S>(model: WorkspaceModel<T, S>): WorkspaceModel<T, S> {
	// The fallback root keeps the model's root id so server and client renders match.
	const root = normalizeNode(model.root, true) ?? {
		id: model.root.id,
		tabs: [],
		type: "tabset",
	};

	if (root.type === "tabset") {
		delete root.collapsed;
	}

	const next: WorkspaceModel<T, S> = { root, version: 1 };
	const floating = (model.floating ?? []).flatMap(
		(tabset) => normalizeFloatingTabset(tabset) ?? [],
	);

	if (floating.length > 0) {
		next.floating = floating;
	}

	if (
		model.maximizedTabsetId !== undefined &&
		root.type === "split" &&
		getAllTabsets(root).some(({ id }) => id === model.maximizedTabsetId)
	) {
		next.maximizedTabsetId = model.maximizedTabsetId;
	}

	return next;
}

/**
 * Copies a model from outside the workspace, assigns missing ids, and tidies
 * it.
 */
export function normalizeModel<T, S>(input: WorkspaceModelInput<T, S>): WorkspaceModel<T, S> {
	if (input.version !== 1) {
		warnOnce(`Unsupported workspace model version: ${String(input.version)}`);
	}

	const next = normalize<T, S>({
		...assignIds(input),
		maximizedTabsetId: input.maximizedTabsetId,
		version: 1,
	});

	if (DEV) {
		warnAboutDuplicateIds(next);
	}

	return next;
}

/**
 * The model a workspace starts from or is set to: an empty workspace if there's
 * none, or if it isn't valid, since stored models may be corrupt.
 */
export function toModel<T, S>(input: WorkspaceModelInput<T, S> | undefined): WorkspaceModel<T, S> {
	if (input !== undefined && isValidModelInput<T, S>(input)) {
		return normalizeModel(input);
	}

	if (input !== undefined) {
		warnOnce("Invalid workspace model; using an empty workspace instead");
	}

	return normalizeModel({
		version: 1,
		root: {
			type: "tabset",
			tabs: [],
		},
	});
}

interface NormalizeWorkspaceModelOptions<TabData> {
	mapTab?: ((tab: TabNode<TabData>) => TabNode<TabData> | null) | undefined;
}

/**
 * Validates and tidies a model, like one loaded from storage; `mapTab` runs on
 * each tab first, and tabs it maps to `null` are removed. Returns `null` if the
 * value isn't a model or has an unsupported version, where `setModel` would
 * start an empty workspace or warn and carry on.
 */
export function normalizeWorkspaceModel<TabData = unknown, TabsetData = unknown>(
	value: unknown,
	{ mapTab }: NormalizeWorkspaceModelOptions<TabData> = {},
): WorkspaceModel<TabData, TabsetData> | null {
	if (!isValidModelInput<TabData, TabsetData>(value) || value.version !== 1) {
		return null;
	}

	if (!mapTab) {
		return normalizeModel(value);
	}

	// An arrow, since a function declaration would lose the narrowing of `mapTab`.
	const mapTabs = (tabs: TabNode<TabData>[]) => tabs.flatMap((tab) => mapTab(tab) ?? []);

	function mapNode(
		node: WorkspaceNodeInput<TabData, TabsetData>,
	): WorkspaceNodeInput<TabData, TabsetData> {
		return node.type === "split"
			? { ...node, children: node.children.map(mapNode) }
			: { ...node, tabs: mapTabs(node.tabs) };
	}

	return normalizeModel({
		...value,
		floating: value.floating?.map((tabset) => ({ ...tabset, tabs: mapTabs(tabset.tabs) })),
		root: mapNode(value.root),
	});
}

/**
 * Whether the value has a model's structure; other fields (sizes, rects) are
 * tidied by normalizing.
 */
function isValidModelInput<T, S>(value: unknown): value is WorkspaceModelInput<T, S> {
	return (
		isObject(value) &&
		isValidNode(value.root) &&
		(value.floating === undefined ||
			(Array.isArray(value.floating) &&
				value.floating.every(
					(tabset) => isObject(tabset) && tabset.type === "tabset" && isValidNode(tabset),
				)))
	);
}

function normalizeNode<Node extends WorkspaceNode>(node: Node, isRoot: boolean): Node | null {
	if (node.type === "tabset") {
		tidyTabset(node);

		if (!node.collapsible) {
			delete node.collapsed;
		}

		return isRoot || isKept(node) ? node : null;
	}

	const children: WorkspaceNode[] = [];

	for (const child of node.children) {
		const normalized = normalizeNode(child, false);
		if (normalized === null) continue;

		if (normalized.type === "split" && normalized.orientation === node.orientation) {
			for (const grandchild of normalized.children) {
				children.push({
					...grandchild,
					size:
						typeof grandchild.size === "number" && typeof normalized.size === "number"
							? (grandchild.size * normalized.size) / 100
							: undefined,
				});
			}
		} else {
			children.push(normalized);
		}
	}

	if (children.length === 0) {
		return null;
	}

	if (children.length === 1) {
		return { ...children[0], size: node.size } as Node;
	}

	if (children.every(isCollapsedTabset)) {
		delete (children.at(-1) as TabsetNode).collapsed;
	}

	const expanded = children.filter((child) => !isCollapsedTabset(child));
	scaleSizes(expanded, 100);

	return { ...node, children } as Node;
}

/**
 * A floating tabset as given, which may still have the fields only layout
 * tabsets have.
 */
interface UntidyFloatingTabset<T, S> extends FloatingTabsetNode<T, S> {
	collapsible?: unknown;
	size?: unknown;
}

/**
 * Tidies a floating tabset in place, fixing an invalid rect; returns `null` if
 * it should be removed. Floating tabsets can always collapse.
 */
function normalizeFloatingTabset<T, S>(
	tabset: FloatingTabsetNode<T, S>,
): FloatingTabsetNode<T, S> | null {
	const node = tabset as UntidyFloatingTabset<T, S>;

	delete node.collapsible;
	delete node.size;

	node.x = isFiniteNumber(node.x) ? node.x : 0;
	node.y = isFiniteNumber(node.y) ? node.y : 0;
	node.width =
		isFiniteNumber(node.width) && node.width > 0 ? node.width : DEFAULT_FLOATING_SIZE.width;
	node.height =
		isFiniteNumber(node.height) && node.height > 0 ? node.height : DEFAULT_FLOATING_SIZE.height;

	tidyTabset(node as unknown as TabsetNode<T, S>);

	if (node.collapsed !== true) {
		delete node.collapsed;
	}

	return isKept(node) ? node : null;
}

function tidyTabset(tabset: TabsetNode) {
	if (!tabset.tabs.some(({ id }) => id === tabset.selectedId)) {
		tabset.selectedId = tabset.tabs[0]?.id;
	}

	if (tabset.recentTabIds !== undefined) {
		const recentTabIds = Array.isArray(tabset.recentTabIds)
			? tabset.recentTabIds.filter(
					(id, index, ids) =>
						ids.indexOf(id) === index && tabset.tabs.some((tab) => tab.id === id),
				)
			: [];

		if (recentTabIds.length > 0) {
			tabset.recentTabIds = recentTabIds;
		} else {
			delete tabset.recentTabIds;
		}
	}
}

function isKept(tabset: Pick<TabsetNode, "keepWhenEmpty" | "tabs">) {
	return tabset.tabs.length > 0 || !!tabset.keepWhenEmpty;
}

/**
 * Copies a model's nodes, assigning missing ids from their position
 * (`tabset-0-1`, `floating-0`) rather than at random, so server and client
 * renders match. Assigned ids avoid every id the model gives.
 */
function assignIds<T, S>(input: WorkspaceModelInput<T, S>) {
	const used = new Set<string>();

	function collect(node: WorkspaceNodeInput<T, S>) {
		if (node.id !== undefined) {
			used.add(node.id);
		}

		if (node.type === "split") {
			node.children.forEach(collect);
		}
	}

	collect(input.root);

	const floatingInput = Array.isArray(input.floating) ? input.floating : undefined;

	for (const tabset of floatingInput ?? []) {
		if (tabset.id !== undefined) {
			used.add(tabset.id);
		}
	}

	function unique(given: string | undefined, base: string) {
		if (given !== undefined) {
			return given;
		}

		let id = base;

		for (let suffix = 2; used.has(id); suffix++) {
			id = `${base}-${suffix}`;
		}

		used.add(id);
		return id;
	}

	function copyTabs(tabs: TabNode<T>[]) {
		return tabs.map((tab) => ({ ...tab }));
	}

	function copy(node: WorkspaceNodeInput<T, S>, path: number[]): WorkspaceNode<T, S> {
		const base = `${node.type}-${path.length > 0 ? path.join("-") : "root"}`;

		if (node.type === "split") {
			const children = node.children.map((child, index) => copy(child, [...path, index]));

			return {
				...node,
				children,
				id: unique(node.id, base),
			};
		}

		return {
			...node,
			id: unique(node.id, base),
			tabs: copyTabs(node.tabs),
		};
	}

	const root = copy(input.root, []);
	const floating = floatingInput?.map((tabset, index): FloatingTabsetNode<T, S> => ({
		...tabset,
		id: unique(tabset.id, `floating-${index}`),
		tabs: copyTabs(tabset.tabs),
	}));

	return { root, floating };
}

function warnAboutDuplicateIds(model: WorkspaceModel) {
	const ids = new Set<string>();

	function visit(id: string) {
		if (ids.has(id)) {
			warnOnce(`Duplicate id found in workspace model: "${id}"`);
		}

		ids.add(id);
	}

	function visitNode(node: WorkspaceNode) {
		visit(node.id);

		if (node.type === "split") {
			node.children.forEach(visitNode);
		} else {
			node.tabs.forEach(({ id }) => visit(id));
		}
	}

	visitNode(model.root);
	model.floating?.forEach(visitNode);
}

interface UnknownRecord {
	[key: string]: unknown;
}

function isObject(value: unknown): value is UnknownRecord {
	return typeof value === "object" && value !== null;
}

function isOptionalString(value: unknown) {
	return value === undefined || typeof value === "string";
}

function isFiniteNumber(value: unknown): value is number {
	return typeof value === "number" && Number.isFinite(value);
}

function isValidNode(node: unknown): boolean {
	if (!isObject(node) || !isOptionalString(node.id)) {
		return false;
	}

	switch (node.type) {
		case "split":
			return (
				(node.orientation === "horizontal" || node.orientation === "vertical") &&
				Array.isArray(node.children) &&
				node.children.every(isValidNode)
			);
		case "tabset":
			return (
				Array.isArray(node.tabs) &&
				node.tabs.every(
					(tab) =>
						isObject(tab) && typeof tab.id === "string" && isOptionalString(tab.title),
				)
			);
		default:
			return false;
	}
}
