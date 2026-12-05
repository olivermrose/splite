<script lang="ts">
	import { getView } from "../context.svelte";
	import { getClientScale } from "../dom";
	import { followPress } from "../drag/gesture";
	import type { FloatingTabsetNode, FloatingTabsetRect } from "../model/index";
	import { sizeToPixels } from "../size-limits";
	import { isTabsetDragDisabled } from "../state";
	import TabsetView from "../TabsetView.svelte";
	import { clampFloatingPosition, measureHeaderBox } from "./geometry";

	type Edge =
		| "top"
		| "right"
		| "bottom"
		| "left"
		| "top-left"
		| "top-right"
		| "bottom-left"
		| "bottom-right";

	interface LayoutSize {
		width: number;
		height: number;
	}

	interface Props {
		tabset: FloatingTabsetNode;
		stack: number;
		layout: LayoutSize | undefined;
	}

	let { tabset, stack, layout }: Props = $props();

	const view = getView();

	const THRESHOLD = 3;
	const CURSORS: Record<Edge | "move", string> = {
		move: "",
		top: "ns-resize",
		bottom: "ns-resize",
		left: "ew-resize",
		right: "ew-resize",
		"top-left": "nwse-resize",
		"bottom-right": "nwse-resize",
		"top-right": "nesw-resize",
		"bottom-left": "nesw-resize",
	};

	const collapsed = $derived(view.isCollapsed(tabset));
	const sidewaysHeader = $derived(
		(tabset.tabPlacement ?? view.tabPlacement) === "left" ||
			(tabset.tabPlacement ?? view.tabPlacement) === "right",
	);

	const edges = $derived.by((): Edge[] => {
		if (isTabsetDragDisabled(view, tabset)) {
			return [];
		}

		if (collapsed) {
			return sidewaysHeader ? ["top", "bottom"] : ["left", "right"];
		}

		return [
			"top",
			"right",
			"bottom",
			"left",
			"top-left",
			"top-right",
			"bottom-left",
			"bottom-right",
		];
	});

	let frame = $state<HTMLElement>();
	let gesture = $state(false);

	function header() {
		return view.tabsets.get(tabset.id)?.header;
	}

	/**
	 * Keeps the header inside the layout, on the page only: the model keeps
	 * where it was put.
	 */
	$effect(() => {
		void tabset.x;
		void tabset.y;
		void layout;

		if (!frame || gesture || !layout) {
			return;
		}

		const position = clampFloatingPosition(
			{ x: tabset.x, y: tabset.y },
			measureHeaderBox(frame, header()),
			layout,
		);

		frame.style.left = `${position.x}px`;
		frame.style.top = `${position.y}px`;
	});

	function raise(event: PointerEvent) {
		return view.api.internal.raise(tabset.id, event);
	}

	function minimumSize() {
		const headerEl = header();
		const minWidth = sizeToPixels(tabset.minWidth, frame ?? null) ?? 0;
		const minHeight = sizeToPixels(tabset.minHeight, frame ?? null) ?? 0;

		return {
			width: Math.max(80, minWidth + (sidewaysHeader ? (headerEl?.offsetWidth ?? 0) : 0)),
			height: Math.max(40, minHeight + (sidewaysHeader ? 0 : (headerEl?.offsetHeight ?? 0))),
		};
	}

	/**
	 * Moves or resizes the frame as the pointer goes, then writes the result to
	 * the model on release.
	 */
	function follow(event: PointerEvent, edge: Edge | "move") {
		if (event.button !== 0 || !frame || isTabsetDragDisabled(view, tabset)) {
			return;
		}

		const el = frame;
		const html = el.ownerDocument.documentElement;

		const from: FloatingTabsetRect = {
			x: el.offsetLeft,
			y: el.offsetTop,
			width: el.offsetWidth,
			height: el.offsetHeight,
		};

		const saved = {
			left: el.style.left,
			top: el.style.top,
			width: el.style.width,
			height: el.style.height,
		};

		const scaleX = getClientScale(el, "horizontal");
		const scaleY = getClientScale(el, "vertical");

		const min = minimumSize();
		const size = layout ?? { width: Infinity, height: Infinity };

		let next: Partial<FloatingTabsetRect> = {};

		followPress(event, event.currentTarget as HTMLElement, {
			threshold: THRESHOLD,
			move: (move, first) => {
				if (first) {
					gesture = true;
					el.setAttribute("data-floating-gesture", "");
					if (CURSORS[edge]) {
						html.style.cursor = CURSORS[edge];
					}
				}

				const dx = (move.clientX - event.clientX) / scaleX;
				const dy = (move.clientY - event.clientY) / scaleY;
				next = edge === "move" ? moved(dx, dy) : resized(dx, dy);

				if (next.x !== undefined) {
					el.style.left = `${next.x}px`;
				}

				if (next.y !== undefined) {
					el.style.top = `${next.y}px`;
				}

				if (next.width !== undefined) {
					el.style.width = `${next.width}px`;
				}

				if (next.height !== undefined) {
					el.style.height = `${next.height}px`;
				}
			},
			end: ({ active, commit, event: ended }) => {
				if (!active) {
					return;
				}

				gesture = false;
				el.removeAttribute("data-floating-gesture");

				const rounded = Object.fromEntries(
					Object.entries(next).map(([field, value]) => [
						field,
						Math.round(value as number),
					]),
				);

				const placed =
					commit &&
					view.api.internal.placeFloating(
						tabset.id,
						rounded,
						edge === "move" ? "move" : "resize",
						ended,
					);

				if (!placed) {
					Object.assign(el.style, saved);
				}
			},
		});

		function moved(dx: number, dy: number) {
			return clampFloatingPosition(
				{ x: from.x + dx, y: from.y + dy },
				measureHeaderBox(el, header()),
				layout ?? { width: 0, height: 0 },
			);
		}

		function resized(dx: number, dy: number) {
			const rect: Partial<FloatingTabsetRect> = {};

			if (edge.includes("left")) {
				const right = from.x + from.width;
				rect.x = Math.max(Math.min(from.x + dx, right - min.width), Math.min(0, from.x));
				rect.width = right - rect.x;
			}

			if (edge.includes("right")) {
				rect.width = Math.min(
					Math.max(from.width + dx, min.width),
					Math.max(size.width - from.x, from.width),
				);
			}

			if (edge.includes("top")) {
				const bottom = from.y + from.height;
				rect.y = Math.max(Math.min(from.y + dy, bottom - min.height), Math.min(0, from.y));
				rect.height = bottom - rect.y;
			}

			if (edge.includes("bottom")) {
				rect.height = Math.min(
					Math.max(from.height + dy, min.height),
					Math.max(size.height - from.y, from.height),
				);
			}

			return rect;
		}
	}

	function handleStyle(edge: Edge) {
		const thickness = 8;
		const corner = 12;
		const half = thickness / 2;

		const styles: Record<Edge, string> = {
			top: `top: -${half}px; left: ${corner / 2}px; right: ${corner / 2}px; height: ${thickness}px`,
			bottom: `bottom: -${half}px; left: ${corner / 2}px; right: ${corner / 2}px; height: ${thickness}px`,
			left: `left: -${half}px; top: ${corner / 2}px; bottom: ${corner / 2}px; width: ${thickness}px`,
			right: `right: -${half}px; top: ${corner / 2}px; bottom: ${corner / 2}px; width: ${thickness}px`,
			"top-left": `top: -${half}px; left: -${half}px; width: ${corner}px; height: ${corner}px; z-index: 1`,
			"top-right": `top: -${half}px; right: -${half}px; width: ${corner}px; height: ${corner}px; z-index: 1`,
			"bottom-left": `bottom: -${half}px; left: -${half}px; width: ${corner}px; height: ${corner}px; z-index: 1`,
			"bottom-right": `bottom: -${half}px; right: -${half}px; width: ${corner}px; height: ${corner}px; z-index: 1`,
		};

		return `position: absolute; touch-action: none; cursor: ${CURSORS[edge]}; ${styles[edge]}`;
	}
</script>

<div
	data-floating-tabset={tabset.id}
	data-tabset-collapsed={collapsed ? "" : undefined}
	onpointerdowncapture={raise}
	style:position="absolute"
	style:left="{tabset.x}px"
	style:top="{tabset.y}px"
	style:width={collapsed && sidewaysHeader ? "auto" : `${tabset.width}px`}
	style:height={collapsed && !sidewaysHeader ? "auto" : `${tabset.height}px`}
	style:z-index={stack + 1}
	style:pointer-events="auto"
	bind:this={frame}
>
	<TabsetView
		{tabset}
		parent={undefined}
		floating
		onHeaderPress={(event) => follow(event, "move")}
	/>

	{#each edges as edge (edge)}
		<div
			aria-hidden="true"
			data-floating-resize-handle={edge}
			onpointerdown={(event) => follow(event, edge)}
			style={handleStyle(edge)}
		></div>
	{/each}
</div>
