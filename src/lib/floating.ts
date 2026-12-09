import {
	createChange,
	createResize,
	definePrimitive,
	live,
	type ChangeDetails,
	type ResizeBox,
	type ResizeDraft,
	type ResizeHandle,
	type ResizeReason,
} from "@ui-sdk/core";

// resize.keydown ignores the move handle, though the docs say it moves the box.
const ARROWS: Record<string, [number, number]> = {
	ArrowLeft: [-1, 0],
	ArrowRight: [1, 0],
	ArrowUp: [0, -1],
	ArrowDown: [0, 1],
};

const EDGE = 8;
const CORNER = 14;
const HANDLE_STYLES: Record<string, string> = {
	n: `top: -${EDGE / 2}px; left: ${EDGE}px; right: ${EDGE}px; height: ${EDGE}px`,
	s: `bottom: -${EDGE / 2}px; left: ${EDGE}px; right: ${EDGE}px; height: ${EDGE}px`,
	w: `left: -${EDGE / 2}px; top: ${EDGE}px; bottom: ${EDGE}px; width: ${EDGE}px`,
	e: `right: -${EDGE / 2}px; top: ${EDGE}px; bottom: ${EDGE}px; width: ${EDGE}px`,
	nw: `top: -${CORNER / 2}px; left: -${CORNER / 2}px; width: ${CORNER}px; height: ${CORNER}px`,
	ne: `top: -${CORNER / 2}px; right: -${CORNER / 2}px; width: ${CORNER}px; height: ${CORNER}px`,
	sw: `bottom: -${CORNER / 2}px; left: -${CORNER / 2}px; width: ${CORNER}px; height: ${CORNER}px`,
	se: `bottom: -${CORNER / 2}px; right: -${CORNER / 2}px; width: ${CORNER}px; height: ${CORNER}px`,
};
for (const handle in HANDLE_STYLES)
	HANDLE_STYLES[handle] = `position: absolute; ${HANDLE_STYLES[handle]}`;

export type FloatingBoxes = Record<string, ResizeBox>;

export type FloatingOptions = {
	boxes?: FloatingBoxes;
	defaultBoxes?: FloatingBoxes;
	onBoxesChange?: (boxes: FloatingBoxes, details: ChangeDetails<ResizeReason>) => void;
	onDraftChange?: (draft: ResizeDraft | null, event: PointerEvent) => void;
	minWidth?: number;
	minHeight?: number;
	bounds?: () => { left: number; top: number; right: number; bottom: number } | undefined;
	label?: (key: string) => string | undefined;
};

export const floating = definePrimitive({
	name: "dock-floating",
	options: {
		boxes: "value",
		defaultBoxes: "value",
		onBoxesChange: "callback",
		onDraftChange: "callback",
		minWidth: "number",
		minHeight: "number",
		bounds: "value",
		label: "value",
	},
	controlled: ["boxes"],
	state: (options: FloatingOptions) => ({
		boxes: options.boxes ?? options.defaultBoxes ?? {},
		draft: null as ResizeDraft | null,
	}),
	sync: (options) => (options.boxes === undefined ? {} : { boxes: options.boxes }),
	live: ["draft"],
	api: (context) => {
		const change = createChange(context);
		const resize = createResize(context, {
			boxes: (state) => state.boxes,
			draft: "draft",
			set: (value, details) => change("boxes", value, details),
			min: () => ({
				width: context.options().minWidth ?? 200,
				height: context.options().minHeight ?? 120,
			}),
			bounds: () => context.options().bounds?.(),
			label: (key) => context.options().label?.(key),
			onDraftChange: (draft, { event }) => context.options().onDraftChange?.(draft, event),
		});
		return {
			resize,
			resizeTo: (key: string, box: ResizeBox) => resize.resizeTo(key, box),
		};
	},
	slots: (slot) => ({
		root: slot({}),
		window: slot<{ value: string }>({
			props: { value: "string" },
			attrs: (state, { api, key }) => ({
				style: `${api.resize.boxStyle(state, key) ?? ""}; display: flex; pointer-events: auto`,
			}),
			live: live((state, { api, key }) => ({
				style: api.resize.style(state, key),
				"data-dragging": api.resize.dragging(state, key) ? "" : undefined,
			})),
		}),
		grip: slot<{ value: string }>({
			props: { value: { kind: "string", from: "window" } },
			attrs: (_state, { api }) => ({ type: "button", ...api.resize.handleAttrs("move") }),
			on: {
				pointerdown: (event, { el, api, key }) =>
					api.resize.pointerdown(event as PointerEvent, key, "move", el!),
				keydown: (event, { api, key }) => {
					const keyboard = event as KeyboardEvent;
					if (api.resize.keydown(keyboard, key, "move")) return;
					const [dx, dy] = ARROWS[keyboard.key] ?? [0, 0];
					if (
						keyboard.altKey ||
						keyboard.ctrlKey ||
						keyboard.metaKey ||
						(dx === 0 && dy === 0)
					)
						return;
					const step = keyboard.shiftKey ? 10 : 1;
					if (
						api.resize.resizeBy(key, "move", dx * step, dy * step, {
							reason: "resize-key",
							event: keyboard,
						})
					)
						keyboard.preventDefault();
				},
			},
		}),
		handle: slot<{ value: string; handle: ResizeHandle }>({
			props: { value: { kind: "string", from: "window" }, handle: "string" },
			attrs: (_state, { props, api }) => {
				const attrs = api.resize.handleAttrs(props.handle);
				return {
					type: "button",
					tabindex: props.handle === "se" ? undefined : "-1",
					...attrs,
					style: `${attrs.style ?? ""}; ${HANDLE_STYLES[props.handle]}`,
				};
			},
			on: {
				pointerdown: (event, { el, api, key, props }) =>
					api.resize.pointerdown(event as PointerEvent, key, props.handle, el!),
				keydown: (event, { api, key, props }) => {
					api.resize.keydown(event as KeyboardEvent, key, props.handle);
				},
			},
		}),
	}),
	agent: { actions: ["resizeTo"], shown: (state) => Object.keys(state.boxes).length > 0 },
});
