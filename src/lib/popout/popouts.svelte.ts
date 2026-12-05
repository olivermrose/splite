import { warnOnce } from "../dev";
import {
	getModelIndex,
	getModelTabsets,
	normalizeWorkspaceModel,
	type WorkspaceModel,
	type WorkspaceModelInput,
} from "../model/index";
import {
	createWorkspaceController,
	type WorkspaceController,
	type WorkspaceModelChangeDetails,
} from "../workspace";
import { copyStyleSheets } from "./copy-styles";

interface ScreenPosition {
	screenX: number;
	screenY: number;
}

/**
 * Where a popout window is on the screen, and its size.
 */
export interface PopoutWindowRect {
	screenX: number;
	screenY: number;
	width: number;
	height: number;
}

/**
 * A popout window and the element its workspace renders into.
 */
export interface PopoutWindow {
	id: string;
	container: HTMLElement;
	window: Window;
}

/**
 * The props to give the workspace in a popout window.
 */
export interface PopoutWorkspaceProps {
	defaultModel: WorkspaceModel;
	controller: WorkspaceController;
	onModelChange: (model: WorkspaceModel, details: WorkspaceModelChangeDetails) => void;
}

/**
 * A popout's model and where its window is, as `onCloseAll` receives it.
 */
export interface PopoutWindowState {
	model: WorkspaceModel;
	rect: PopoutWindowRect;
}

export interface PopoutWindowsOptions {
	/**
	 * The main workspace, which tabs return to when a person closes a popout
	 * window.
	 */
	workspace?: WorkspaceController;

	/**
	 * What happens to a popout's tabs when a person closes its window: they
	 * return to the main workspace (`"dock"`), they're dropped (`"discard"`),
	 * or a function gets its model.
	 */
	onClose?: "dock" | "discard" | ((model: WorkspaceModel) => void);

	/**
	 * Whether to copy the page's stylesheets into each popout window.
	 */
	copyStyles?: boolean;

	/**
	 * Runs once a popout window opens, like to set its title.
	 */
	onOpen?: (popout: PopoutWindow) => void;

	/**
	 * Runs before the page closes or unmounts the popouts, with each one's
	 * model and place, to save them.
	 */
	onCloseAll?: (state: PopoutWindowState[]) => void;
}

interface Entry {
	popout: PopoutWindow;
	props: PopoutWorkspaceProps;
	model: WorkspaceModel;
	openedAt: ScreenPosition;
	dispose: () => void;
	closed: boolean;
}

let nextId = 0;

/**
 * Opens tabs in popout windows, each with a workspace of its own. Render them
 * with `PopoutWindows`. A popout closes once its last tab leaves, and closing
 * one moves its tabs back to the main workspace.
 */
export class PopoutWindows {
	public entries = $state.raw<Entry[]>([]);
	public options: PopoutWindowsOptions;

	public constructor(options: PopoutWindowsOptions = {}) {
		this.options = options;
	}

	/**
	 * Opens a popout window at `rect` showing `model`. Returns whether it
	 * opened.
	 */
	public open(input: WorkspaceModelInput, rect: PopoutWindowRect): boolean {
		const model = normalizeWorkspaceModel(input);

		if (!model || getModelTabsets(model).every((tabset) => tabset.tabs.length === 0)) {
			return false;
		}

		const features = `left=${Math.round(rect.screenX)},top=${Math.round(rect.screenY)},width=${Math.round(rect.width)},height=${Math.round(rect.height)}`;
		const popup = window.open("", "", features);

		if (!popup) return false;

		const stopCopying =
			this.options.copyStyles === false
				? () => {}
				: copyStyleSheets(document, popup.document);

		const container = popup.document.createElement("div");
		container.style.height = "100vh";

		popup.document.body.style.margin = "0";
		popup.document.body.append(container);

		const popout: PopoutWindow = {
			id: `popout-${nextId++}`,
			container,
			window: popup,
		};

		const entry: Entry = {
			popout,
			model,
			openedAt: { screenX: rect.screenX, screenY: rect.screenY },
			dispose: () => {},
			closed: false,
			props: {
				defaultModel: model,
				controller: createWorkspaceController(),
				onModelChange: (next, details) => {
					if (details.canceled) {
						return;
					}

					entry.model = next;
					if (getModelTabsets(next).every((tabset) => tabset.tabs.length === 0)) {
						queueMicrotask(() => this.close(entry, "empty"));
					}
				},
			},
		};

		const pagehide = () => this.close(entry, "user");
		popup.addEventListener("pagehide", pagehide);

		entry.dispose = () => {
			stopCopying();
			popup.removeEventListener("pagehide", pagehide);
		};

		this.entries = [...this.entries, entry];

		try {
			this.options.onOpen?.(popout);
		} catch (error) {
			this.close(entry, "app");
			throw error;
		}

		return true;
	}

	/**
	 * Each popout's model and where its window is, for saving.
	 */
	public getState(): PopoutWindowState[] {
		return this.entries.map((entry) => {
			const { window: popup } = entry.popout;
			const position = getPopupPosition(popup, window, entry.openedAt);

			return {
				model: this.modelOf(entry),
				rect: { ...position, width: popup.innerWidth, height: popup.innerHeight },
			};
		});
	}

	/**
	 * Closes every popout window without moving its tabs back.
	 */
	public closeAll() {
		for (const entry of this.entries) {
			this.close(entry, "app");
		}
	}

	/**
	 * Saves the popouts with `onCloseAll`, then closes them, as the page does
	 * when it goes away.
	 */
	public destroy() {
		if (this.entries.length === 0) {
			return;
		}

		try {
			this.options.onCloseAll?.(this.getState());
		} finally {
			this.closeAll();
		}
	}

	/**
	 * A popout's model, or the last one it reported before its workspace
	 * mounted or once it's gone.
	 */
	private modelOf(entry: Entry) {
		return entry.props.controller.getModel() ?? entry.model;
	}

	private close(entry: Entry, reason: "app" | "empty" | "user") {
		if (entry.closed) {
			return;
		}

		entry.closed = true;
		entry.dispose();
		this.entries = this.entries.filter((each) => each !== entry);

		if (reason === "user") {
			const { onClose = "dock", workspace } = this.options;
			const model = this.modelOf(entry);
			if (typeof onClose === "function") {
				onClose(model);
			} else if (onClose === "dock") {
				this.dock(model, workspace);
			}
		}

		if (!entry.popout.window.closed) {
			entry.popout.window.close();
		}
	}

	private dock(model: WorkspaceModel, main: WorkspaceController | undefined) {
		if (!main) {
			warnOnce(
				"A popout window closed, but createPopoutWindows has no workspace to move its tabs back to",
			);
			return;
		}

		const taken = getModelIndex(main.getModel()).tabsById;
		const selected = getModelTabsets(model)[0]?.selectedId;

		for (const tab of getModelTabsets(model).flatMap((tabset) => tabset.tabs)) {
			if (taken.has(tab.id)) {
				warnOnce(
					`A popout window's tab "${tab.id}" is already in the main workspace, so it wasn't moved back`,
				);
				continue;
			}

			main.addTab(tab, { select: tab.id === selected });
		}
	}
}

/**
 * Opens and tracks popout windows. Render them with `PopoutWindows`.
 */
export function createPopoutWindows(options?: PopoutWindowsOptions) {
	return new PopoutWindows(options);
}

/**
 * Where a popup is on the screen. Some browsers, like Brave, report the
 * opener's position as the popup's, so where it was opened is used when it
 * reports exactly that.
 */
function getPopupPosition(popup: Window, opener: Window, openedAt: ScreenPosition): ScreenPosition {
	return popup.screenX === opener.screenX && popup.screenY === opener.screenY
		? openedAt
		: { screenX: popup.screenX, screenY: popup.screenY };
}
