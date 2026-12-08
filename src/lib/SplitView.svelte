<script lang="ts">
	import { idPart } from "@ui-sdk/core";
	import { untrack } from "svelte";
	import { createAttachmentKey } from "svelte/attachments";
	import {
		createResizableController,
		Resizable,
		ResizableHandle,
		ResizablePanel,
		type ResizableLayoutChangeDetails,
		type ResizableLayoutCommitDetails,
		type ResizableSize,
	} from "@ui-sdk/svelte/resizable";
	import { getView } from "./context.svelte";
	import WorkspaceNode from "./WorkspaceNode.svelte";
	import {
		getResizeReason,
		isCollapsedTabset,
		parseLength,
		toPercentage,
		type SplitNode,
		type WorkspaceNode as Node,
	} from "./model/index";
	import { sizeToPixels } from "./size-limits";
	import { isTabsetCollapsible } from "./state";

	interface Props {
		split: SplitNode;
	}

	let { split }: Props = $props();

	const view = getView();
	const controller = createResizableController();
	const vertical = $derived(split.orientation === "vertical");
	const axis = $derived(vertical ? ("height" as const) : ("width" as const));

	function panelId(child: Node) {
		return `${view.id}-${idPart(child.id)}`;
	}

	/**
	 * A model size as the group takes it: a percentage, or a length it reads
	 * (`px`, `rem`) or that's converted to pixels.
	 */
	function sizeOf(size: number | string | undefined): ResizableSize | undefined {
		if (size === undefined) {
			return undefined;
		}

		const percentage = toPercentage(size);
		if (percentage !== undefined) {
			return percentage;
		}

		const length = parseLength(size);
		if (length?.unit === "px" || length?.unit === "rem") {
			return `${length.value}${length.unit}`;
		}

		const pixels = length && sizeToPixels(size as string, view.layout ?? null);

		return pixels === undefined ? undefined : `${pixels}px`;
	}

	function collapsedSizeOf(child: Node) {
		return view.collapsedSizes.get(child.id) ?? 32;
	}

	function collapsible(child: Node) {
		return child.type === "tabset" && isTabsetCollapsible(split, child);
	}

	/**
	 * The smallest a child gets: its content's minimum and chrome, or its
	 * children's for a split. A collapsible tabset gets at least twice its
	 * collapsed size, since it only counts as collapsed below its minimum.
	 */
	function minimumOf(child: Node): ResizableSize | undefined {
		const limit = view.limits.minimumSizes.get(child.id)?.[axis] ?? 0;
		const floor = collapsible(child) ? collapsedSizeOf(child) * 2 : 0;
		const pixels = Math.max(limit, floor);

		return pixels > 0 ? `${Math.ceil(pixels)}px` : undefined;
	}

	function maximumOf(child: Node): ResizableSize | undefined {
		const limit = view.limits.maximumSizes.get(child.id)?.[axis];
		if (limit === undefined || !Number.isFinite(limit)) {
			return undefined;
		}

		const minimum = view.limits.minimumSizes.get(child.id)?.[axis] ?? 0;

		return `${Math.floor(Math.max(limit, minimum))}px`;
	}

	/**
	 * What a separator resizes: the tabset before it, by its selected tab, or
	 * the split.
	 */
	function labelOf(child: Node | undefined): string {
		if (!child) {
			return "panes";
		}

		if (child.type === "split") {
			return labelOf(child.children[0]);
		}

		const selected = child.tabs.find((tab) => tab.id === child.selectedId) ?? child.tabs[0];

		return selected?.title ?? selected?.id ?? "pane";
	}

	/**
	 * Moves the group to match the model: collapsed tabsets, then sizes the
	 * model gives in percent.
	 */
	function apply() {
		const children = split.children;
		if (controller.getLayout().length !== children.length) {
			return false;
		}

		children.forEach((child, index) => {
			if (child.type !== "tabset") {
				return;
			}

			if (child.collapsed && !controller.isCollapsed(index)) {
				controller.collapse(index);
			} else if (!child.collapsed && controller.isCollapsed(index)) {
				controller.expand(index);
			}
		});

		const current = controller.getLayout();
		const open = children.flatMap((child, index) => (isCollapsedTabset(child) ? [] : [index]));
		const weights = open.map((index) => children[index].size);

		if (weights.every((weight) => typeof weight === "number")) {
			const space =
				100 -
				current.reduce((sum, size, index) => (open.includes(index) ? sum : sum + size), 0);
			const total = (weights as number[]).reduce((sum, weight) => sum + weight, 0);
			const next = [...current];

			open.forEach((index, at) => {
				next[index] =
					total > 0 ? ((weights[at] as number) / total) * space : space / open.length;
			});

			if (next.some((size, index) => Math.abs(size - current[index]) > 0.01)) {
				controller.setLayout(next);
			}
		} else {
			children.forEach((child, index) => {
				const size = sizeOf(child.size);
				if (typeof size === "string" && !isCollapsedTabset(child)) {
					controller.resize(index, size);
				}
			});
		}

		untrack(fitCheck);

		return true;
	}

	// Every model change copies the whole tree, so this follows what `apply` reads instead of
	// the children's identity. Otherwise a change elsewhere, like the other split of an
	// intersection drag committing first, would put this split back mid-drag.
	const shape = $derived(
		JSON.stringify([
			split?.orientation,
			children().map((child) => [child.id, child.size, isCollapsedTabset(child)]),
		]),
	);

	$effect(() => {
		void shape;

		let frame = 0;

		function tryApply() {
			if (!untrack(apply)) {
				frame = requestAnimationFrame(tryApply);
			}
		}

		tryApply();

		return () => cancelAnimationFrame(frame);
	});

	/**
	 * Checks queued on a microtask can run once this node is gone, or has
	 * become a tabset.
	 */
	function children() {
		return split?.type === "split" ? split.children : [];
	}

	function shownCollapsed() {
		const ids = new Set<string>();

		children().forEach((child, index) => {
			if (child.type === "tabset" && controller.isCollapsed(index)) {
				ids.add(child.id);
			}
		});

		return ids;
	}

	/**
	 * Tabsets the group had to collapse because the split is too small for
	 * them, though the model has them open.
	 */
	function fitCheck() {
		const collapsed = shownCollapsed();

		for (const child of children()) {
			if (child.type !== "tabset") {
				continue;
			}

			const toFit = collapsed.has(child.id) && !child.collapsed;
			if (toFit && !view.collapseToFit.get(child.id)) {
				view.collapseToFit.set(child.id, true);
			} else if (!toFit && view.collapseToFit.has(child.id)) {
				view.collapseToFit.delete(child.id);
			}
		}
	}

	function clearPreview() {
		for (const child of children()) {
			view.collapsePreview.delete(child.id);
		}
	}

	function change(_layout: number[], details: ResizableLayoutChangeDetails) {
		if (details.reason === "resize" || details.reason === "imperative") {
			queueMicrotask(fitCheck);
			return;
		}

		queueMicrotask(() => {
			const collapsed = shownCollapsed();

			for (const child of children()) {
				if (child.type !== "tabset") {
					continue;
				}

				const shown = collapsed.has(child.id);
				if (shown !== !!child.collapsed) {
					view.collapsePreview.set(child.id, shown);
				} else {
					view.collapsePreview.delete(child.id);
				}
			}
		});
	}

	function commit(layout: number[], details: ResizableLayoutCommitDetails) {
		clearPreview();

		if (details.reason === "imperative" || details.reason === "resize") {
			return;
		}

		const children = split.children;
		const collapsedIds = shownCollapsed();
		const byId = Object.fromEntries(children.map((child, index) => [child.id, layout[index]]));
		const reason = getResizeReason(children, collapsedIds);
		const applied = view.api.internal.splitResized(split.id, byId, collapsedIds, reason, {
			event: details.event,
			source: details.source,
		});

		if (!applied) {
			apply();
		}
	}

	let group = $state.raw<HTMLElement>();
	const groupKey = createAttachmentKey();

	function trackGroup(el: HTMLElement) {
		group = el;

		return () => {
			if (group === el) {
				group = undefined;
			}
		};
	}

	$effect(() => {
		const id = split.id;
		const el = group;
		if (!el) {
			return;
		}

		const measure = () => {
			let total = 0;

			for (const child of el.children) {
				if (child.getAttribute("data-slot") !== "resizable-handle") {
					continue;
				}

				total += vertical
					? (child as HTMLElement).offsetHeight
					: (child as HTMLElement).offsetWidth;
			}

			if (view.separatorSizes.get(id) !== total) {
				view.separatorSizes.set(id, total);
			}
		};

		untrack(measure);

		const observer = new ResizeObserver(measure);
		observer.observe(el);

		return () => {
			observer.disconnect();
			view.separatorSizes.delete(id);
		};
	});

	// An Escape during a drag puts the panels back without a commit, so the preview ends with the drag.
	$effect(() => () => clearPreview());
</script>

<Resizable
	{controller}
	orientation={split.orientation}
	disabled={view.disabled}
	data-split=""
	data-split-id={split.id}
	style="height: 100%; width: 100%"
	onLayoutChange={change}
	onLayoutCommit={commit}
	{...{ [groupKey]: trackGroup }}
>
	{#each split.children as child, index (child.id)}
		{#if index > 0}
			<ResizableHandle aria-label={`Resize ${labelOf(split.children[index - 1])}`} />
		{/if}
		<ResizablePanel
			id={panelId(child)}
			defaultSize={isCollapsedTabset(child) ? undefined : sizeOf(child.size)}
			minSize={minimumOf(child)}
			maxSize={maximumOf(child)}
			collapsible={collapsible(child)}
			collapsedSize={collapsible(child) ? `${collapsedSizeOf(child)}px` : undefined}
			style="overflow: hidden"
		>
			<WorkspaceNode node={child} parent={split} />
		</ResizablePanel>
	{/each}
</Resizable>
