import type { DockContext } from "./dock.svelte.js";
import type { DockTab, DropTarget, WorkspaceLayout } from "./model/index.js";

// Changes a workspace from outside it, like a menu bar's View menu. Each change still
// runs onLayoutChange, so the app can refuse it.
export function createWorkspaceController<T extends DockTab = DockTab>() {
	let dock: DockContext<T> | null = null;

	function run<R>(fn: (dock: DockContext<T>) => R, fallback: R): R {
		return dock ? fn(dock) : fallback;
	}

	return {
		connect(next: DockContext<T>) {
			dock = next;

			return () => {
				if (dock === next) {
					dock = null;
				}
			};
		},
		getLayout: (): WorkspaceLayout<T> | undefined => dock?.layout,
		add: (tab: T, target?: DropTarget) => run((d) => d.add(tab, target), false),
		close: (tab: string) => run((d) => d.close(tab), false),
		closeOthers: (tab: string) => run((d) => d.closeOthers(tab), false),
		activate: (tab: string) => run((d) => d.activate(tab, undefined, "programmatic"), false),
		move: (tab: string, target: DropTarget) => run((d) => d.move(tab, target), false),
		moveBy: (tab: string, by: number) => run((d) => d.moveBy(tab, by), false),
		moveStack: (stack: string, target: DropTarget) =>
			run((d) => d.moveStack(stack, target), false),
		float: (tab: string) => run((d) => d.float({ type: "tab", id: tab }), false),
		floatStack: (stack: string) => run((d) => d.float({ type: "stack", id: stack }), false),
		popout: (tab: string) => run((d) => d.popout({ type: "tab", id: tab }), false),
		popoutStack: (stack: string) => run((d) => d.popout({ type: "stack", id: stack }), false),
		canDetach: (source: { type: "tab" | "stack"; id: string }, how: "float" | "popout") =>
			run(
				(d) =>
					(how === "float" ? d.options.floating : d.options.popouts) &&
					d.canDetach(source, how),
				false,
			),
		dock: (window: string, target?: DropTarget) => run((d) => d.dock(window, target), false),
		toggleCollapsed: (stack: string) => run((d) => d.toggleCollapsed(stack), false),
		toggleMaximized: (stack: string) => run((d) => d.toggleMaximized(stack), false),
		focusTab: (tab: string) => run((d) => d.focusTab(tab), undefined),
		focusStack: (stack: string) => run((d) => d.focusStack(stack), undefined),
	};
}

export type WorkspaceController<T extends DockTab = DockTab> = ReturnType<
	typeof createWorkspaceController<T>
>;
