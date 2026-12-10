import type { DockContext } from "./dock.svelte.js";
import type { DockTab, DropTarget, WorkspaceLayout } from "./model/index.js";

export interface WorkspaceController<T extends DockTab = DockTab> {
	/**
	 * Connects the controller to a workspace, and returns a function that disconnects it.
	 * `Workspace` calls this method. Do not call it yourself.
	 */
	connect(next: DockContext<T>): () => void;

	/**
	 * Returns the current layout, or `undefined` when no workspace is connected.
	 */
	getLayout(): WorkspaceLayout<T> | undefined;

	/**
	 * Adds a tab at `target`. If the workspace already contains the tab, this method updates the
	 * tab data and moves the tab to `target`. See `addTab`.
	 */
	add(tab: T, target?: DropTarget): boolean;

	/**
	 * Closes a tab. This method does nothing when the `closable` value of the tab is `false`.
	 */
	close(tab: string): boolean;

	/**
	 * Closes all the other tabs in the group that contains `tab`. Tabs with `closable` set to
	 * `false` stay open.
	 */
	closeOthers(tab: string): boolean;

	/**
	 * Makes a tab the active tab of its group. If the tab is in a floating window, the window also
	 * moves to the top.
	 */
	activate(tab: string): boolean;

	/**
	 * Moves a tab to `target`. See `moveTab`.
	 */
	move(tab: string, target: DropTarget): boolean;

	/**
	 * Moves a tab `by` positions in its group. A negative value moves the tab to the start.
	 */
	moveBy(tab: string, by: number): boolean;

	/**
	 * Moves a group, with all its tabs, to `target`. See `moveStack`.
	 */
	moveStack(stack: string, target: DropTarget): boolean;

	/**
	 * Moves a tab into a new floating window. This method does nothing when the `floating` prop is
	 * `false` or when the `floatable` value of the tab is `false`.
	 */
	float(tab: string): boolean;

	/**
	 * Moves a group into a new floating window. This method does nothing when the `floating` prop
	 * is `false` or when a tab in the group has `floatable` set to `false`.
	 */
	floatStack(stack: string): boolean;

	/**
	 * Moves a tab into a new browser window. This method does nothing when the `popouts` prop is
	 * `false` or when the `popoutable` value of the tab is `false`.
	 */
	popout(tab: string): boolean;

	/**
	 * Moves a group into a new browser window. This method does nothing when the `popouts` prop is
	 * `false` or when a tab in the group has `popoutable` set to `false`.
	 */
	popoutStack(stack: string): boolean;

	/**
	 * Returns `true` if a tab or a group can move into a floating window (`how` is `"float"`) or
	 * into a browser window (`how` is `"popout"`). Use it to enable or disable a menu item.
	 */
	canDetach(source: { type: "tab" | "stack"; id: string }, how: "float" | "popout"): boolean;

	/**
	 * Moves the group in a floating window or a browser window back into the docked layout.
	 * `window` is the window ID, not the group ID. See `dockWindow`.
	 */
	dock(window: string, target?: DropTarget): boolean;

	/**
	 * Collapses or expands a docked group. Only a group in a split can collapse.
	 */
	toggleCollapsed(stack: string): boolean;

	/**
	 * Makes a docked group fill the workspace, or stops it. Only a group in a split can fill the
	 * workspace.
	 */
	toggleMaximized(stack: string): boolean;

	/**
	 * Moves the keyboard focus to a tab.
	 */
	focusTab(tab: string): void;

	/**
	 * Moves the keyboard focus to the active tab of a group.
	 */
	focusStack(stack: string): void;
}

/**
 * Makes a controller that changes a workspace from outside it, for example from the View menu of a
 * menu bar. Give the controller to the `controller` prop of `Workspace`.
 *
 * Each change goes through `onLayoutChange`, so the app can cancel it. Each method that changes the
 * layout returns `true` if the layout changed. When no workspace is connected, the methods do
 * nothing and return `false` or `undefined`.
 *
 * @example
 * 	```svelte
 * 	<script lang="ts">
 * 	const controller = createWorkspaceController();
 * 	</script>
 *
 * 	<button onclick={() => controller.activate("console")}>Show console</button>
 * 	<Workspace {controller} {content} />
 * 	```;
 */
export function createWorkspaceController<T extends DockTab = DockTab>(): WorkspaceController<T> {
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
