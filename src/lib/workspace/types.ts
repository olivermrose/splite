import type { PartProps } from "@ui-sdk/svelte/primitive";
import type { Snippet } from "svelte";
import type { HiddenTabBehavior, TabAttributes, TabPlacement } from "./context.svelte";
import type { TabNode, TabsetNode, WorkspaceModel } from "./model/index";
import type { DragPreviewState } from "./drag/dragging.svelte";
import type { AcceptExternalDrop } from "./drag/external-drop";
import type { WorkspaceOptions } from "./workspace";

export interface WorkspaceProps
	extends Omit<PartProps<"div">, "children">, Omit<WorkspaceOptions, "id"> {
	/**
	 * Each tab's content. It mounts once and moves with the tab, so it keeps
	 * its state.
	 */
	content: Snippet<[TabNode]>;
	/**
	 * Each tab's element. Spread the attributes it receives on it. Shows the
	 * title and a close button by default.
	 */
	tab?: Snippet<[TabNode, TabAttributes]>;
	/**
	 * Controls after each tabset's tabs, like a collapse or maximize button.
	 */
	toolbar?: Snippet<[TabsetNode]>;
	/**
	 * What a tabset with no tabs shows.
	 */
	empty?: Snippet<[TabsetNode]>;
	/**
	 * Takes drags from outside the page, like files or links, and adds the tabs
	 * `createTab` makes for them.
	 */
	acceptExternalDrop?: AcceptExternalDrop;
	/**
	 * What follows the pointer while a tab is dragged. Its title by default.
	 */
	dragPreview?: Snippet<[TabNode, DragPreviewState]>;
	/**
	 * What follows the pointer while a tabset is dragged. Its selected tab's
	 * title, and how many more, by default.
	 */
	tabsetDragPreview?: Snippet<[TabsetNode, DragPreviewState]>;
	/**
	 * Where tabs sit in each tabset, unless the tabset says otherwise.
	 */
	tabPlacement?: TabPlacement;
	/**
	 * What happens to the content of tabs that aren't shown: it stays mounted,
	 * or unmounts.
	 */
	hiddenTabBehavior?: HiddenTabBehavior | ((tab: TabNode) => HiddenTabBehavior);
	/**
	 * Renders the selected tabs' content on the server, so it's in the first
	 * paint. It mounts again once the page hydrates, in the element that keeps
	 * it as its tab moves.
	 */
	serverRenderTabContent?: boolean | ((tab: TabNode) => boolean);
	/**
	 * Waits to mount a tab's content until it's first shown.
	 */
	lazyTabContent?: boolean | ((tab: TabNode) => boolean);
	/**
	 * Logs every model change with its reason.
	 */
	debug?: boolean;
	/**
	 * The layout. Bind it to `$state.raw` with `bind:model` to control the
	 * workspace; models are compared by identity.
	 */
	model?: WorkspaceModel;
}
