import { fireEvent, render, screen, within } from "@testing-library/svelte";
import { createAgent } from "@ui-sdk/svelte/agent";
import { describe, expect, test, vi } from "vite-plus/test";
import type { ParentTab, ParentTabset, ParentWorkspace } from "#lib/workspace/context.svelte.ts";
import { normalizeWorkspaceModel, type WorkspaceModel } from "#lib/workspace/model/index.ts";
import {
	createWorkspaceController,
	type WorkspaceModelChangeDetails,
} from "#lib/workspace/index.ts";
import WorkspaceFixture from "./fixtures/WorkspaceFixture.svelte";

const tick = () => new Promise((resolve) => setTimeout(resolve, 0));
const agent = createAgent();

const tab = (name: string) => screen.getByRole("tab", { name: new RegExp(`^${name}`) });
const list = (index: number) => screen.getAllByRole("tablist")[index];

async function mount(props: Parameters<typeof render<typeof WorkspaceFixture>>[1] = {}) {
	const result = render(WorkspaceFixture, props);
	await tick();
	await tick();
	return result;
}

async function press(el: HTMLElement, key: string, init: KeyboardEventInit = {}) {
	await fireEvent.keyDown(el, { key, ...init });
	await tick();
}

describe("Workspace", () => {
	test("renders tabsets with tab lists, tabs and panels", async () => {
		await mount();
		expect(screen.getAllByRole("tablist")).toHaveLength(2);
		expect(
			within(list(0))
				.getAllByRole("tab")
				.map((el) => el.dataset.tabId),
		).toEqual(["files", "search"]);
		const files = tab("Files");
		expect(files.getAttribute("aria-selected")).toBe("true");
		expect(files.getAttribute("tabindex")).toBe("0");
		expect(tab("Search").getAttribute("tabindex")).toBe("-1");

		const panel = document.getElementById(files.getAttribute("aria-controls")!)!;
		expect(panel.getAttribute("role")).toBe("tabpanel");
		expect(panel.getAttribute("aria-labelledby")).toBe(files.id);
		expect(panel.textContent).toContain("Content of Files");
		expect(panel.closest("[data-tabset-id]")?.getAttribute("data-tabset-id")).toBe("left");
		expect(files.id).not.toBe("files");
	});

	test("arrow keys move focus between tabs, and Enter selects", async () => {
		await mount();
		const editor = tab("Editor");
		editor.focus();
		await press(editor, "ArrowRight");
		expect(document.activeElement).toBe(tab("Notes"));
		await press(tab("Notes"), "End");
		expect(document.activeElement).toBe(tab("Pinned"));
		await press(tab("Pinned"), "ArrowRight");
		expect(document.activeElement).toBe(tab("Editor"));
		await press(tab("Editor"), "ArrowLeft");
		expect(document.activeElement).toBe(tab("Pinned"));
		expect(tab("Pinned").getAttribute("aria-selected")).toBe("false");
		await press(tab("Pinned"), "Enter");
		expect(tab("Pinned").getAttribute("aria-selected")).toBe("true");
	});

	test("clicking a tab selects it, and clicking the selected one collapses a collapsible tabset", async () => {
		await mount();
		await fireEvent.click(tab("Search"));
		await tick();
		expect(tab("Search").getAttribute("aria-selected")).toBe("true");
		await fireEvent.click(tab("Search"));
		await tick();
		expect(
			document
				.querySelector('[data-tabset-id="left"]')!
				.hasAttribute("data-tabset-collapsed"),
		).toBe(true);
		await fireEvent.click(tab("Files"));
		await tick();
		expect(
			document
				.querySelector('[data-tabset-id="left"]')!
				.hasAttribute("data-tabset-collapsed"),
		).toBe(false);
		expect(tab("Files").getAttribute("aria-selected")).toBe("true");
	});

	test("Delete closes a tab and focuses the one that replaces it", async () => {
		const onModelChange = vi.fn();
		await mount({ workspace: { onModelChange } });
		tab("Editor").focus();
		await press(tab("Editor"), "Delete");
		expect(screen.queryByRole("tab", { name: /^Editor/ })).toBeNull();
		expect(document.activeElement).toBe(tab("Notes"));
		expect(onModelChange.mock.lastCall?.[1].reason).toBe("close");
		expect(
			onModelChange.mock.lastCall?.[1].removedTabs.map((each: { id: string }) => each.id),
		).toEqual(["editor"]);

		tab("Pinned").focus();
		await press(tab("Pinned"), "Backspace");
		expect(tab("Pinned")).toBeTruthy();
	});

	test("the close button closes its tab, and tabs that can't close have none", async () => {
		await mount();
		await fireEvent.click(screen.getByRole("button", { name: "Close Notes" }));
		await tick();
		expect(screen.queryByRole("tab", { name: /^Notes/ })).toBeNull();
		expect(screen.queryByRole("button", { name: "Close Pinned" })).toBeNull();
	});

	test("Ctrl+Shift+PageDown and PageUp reorder a tab and keep focus on it", async () => {
		await mount();
		const editor = tab("Editor");
		editor.focus();
		expect(editor.getAttribute("aria-keyshortcuts")).toBe(
			"Control+Shift+PageUp Control+Shift+PageDown",
		);
		await press(editor, "PageDown", { ctrlKey: true, shiftKey: true });
		expect(
			within(list(1))
				.getAllByRole("tab")
				.map((el) => el.dataset.tabId),
		).toEqual(["notes", "editor", "pinned"]);
		expect(document.activeElement).toBe(tab("Editor"));
		await press(tab("Editor"), "PageUp", { ctrlKey: true, shiftKey: true });
		expect(within(list(1)).getAllByRole("tab")[0].dataset.tabId).toBe("editor");
	});

	test("content keeps its state when its tab moves to another tabset", async () => {
		const controller = createWorkspaceController();
		await mount({ workspace: { controller } });
		const input = screen.getByRole("textbox", { name: "Editor draft" }) as HTMLInputElement;
		input.value = "unsaved";
		controller.moveTab("editor", { tabsetId: "left", index: 0 });
		await tick();
		expect(within(list(0)).getAllByRole("tab")[0].dataset.tabId).toBe("editor");
		const moved = screen.getByRole("textbox", { name: "Editor draft" }) as HTMLInputElement;
		expect(moved).toBe(input);
		expect(moved.value).toBe("unsaved");
		expect(moved.closest("[data-tabset-id]")?.getAttribute("data-tabset-id")).toBe("left");
	});

	test("hidden tabs stay mounted by default, or unmount with hiddenTabBehavior", async () => {
		const { unmount } = await mount();
		expect(screen.getByRole("textbox", { name: "Notes draft", hidden: true })).toBeTruthy();
		unmount();

		await mount({ workspace: { hiddenTabBehavior: "unmount" } });
		expect(screen.queryByRole("textbox", { name: "Notes draft", hidden: true })).toBeNull();
		await fireEvent.click(tab("Notes"));
		await tick();
		expect(screen.getByRole("textbox", { name: "Notes draft" })).toBeTruthy();
	});

	test("lazy content waits until its tab is shown", async () => {
		await mount({ workspace: { lazyTabContent: true } });
		expect(screen.queryByRole("textbox", { name: "Search draft", hidden: true })).toBeNull();
		await fireEvent.click(tab("Search"));
		await tick();
		await fireEvent.click(tab("Files"));
		await tick();
		expect(screen.getByRole("textbox", { name: "Search draft", hidden: true })).toBeTruthy();
	});

	test("onModelChange can cancel a change", async () => {
		const onModelChange = vi.fn(
			(_model: WorkspaceModel, details: WorkspaceModelChangeDetails) => {
				if (details.reason === "close") {
					details.cancel();
				}
			},
		);
		await mount({ workspace: { onModelChange } });
		await fireEvent.click(screen.getByRole("button", { name: "Close Notes" }));
		await tick();
		expect(tab("Notes")).toBeTruthy();
		expect(onModelChange).toHaveBeenCalledOnce();
	});

	test("the maximize button shows one tabset over the rest, and restores it", async () => {
		await mount();
		const [, maximizeRight] = screen.getAllByRole("button", { name: "Maximize tabset" });
		await fireEvent.click(maximizeRight);
		await tick();
		const overlay = document.querySelector("[data-workspace-maximized]")!;
		expect(overlay.querySelector('[data-tabset-id="right"]')).toBeTruthy();
		expect(document.querySelector("[data-workspace-layout]")!.hasAttribute("inert")).toBe(true);
		expect(document.querySelectorAll('[data-tabset-id="right"]')).toHaveLength(1);
		expect(overlay.textContent).toContain("Content of Editor");

		const restore = within(overlay as HTMLElement).getByRole("button", {
			name: "Maximize tabset",
		});
		expect(restore.getAttribute("aria-pressed")).toBe("true");
		await fireEvent.click(restore);
		await tick();
		expect(document.querySelector("[data-workspace-maximized]")).toBeNull();
		expect(document.querySelector("[data-workspace-layout]")!.hasAttribute("inert")).toBe(
			false,
		);
	});

	test("the collapse button collapses and expands its tabset", async () => {
		await mount();
		const [collapse] = screen.getAllByRole("button", { name: "Collapse tabset" });
		expect(collapse.getAttribute("aria-expanded")).toBe("true");
		await fireEvent.click(collapse);
		await tick();
		expect(collapse.getAttribute("aria-expanded")).toBe("false");
		await fireEvent.click(collapse);
		await tick();
		expect(collapse.getAttribute("aria-expanded")).toBe("true");
	});

	test("a disabled workspace can't close or collapse, but still selects", async () => {
		await mount({ workspace: { disabled: true } });
		expect(screen.queryByRole("button", { name: "Close Notes" })).toBeNull();
		expect(screen.queryByRole("button", { name: "Collapse tabset" })).toBeNull();
		tab("Notes").focus();
		await press(tab("Notes"), "Delete");
		expect(tab("Notes")).toBeTruthy();
		await fireEvent.click(tab("Notes"));
		await tick();
		expect(tab("Notes").getAttribute("aria-selected")).toBe("true");
		expect(tab("Notes").hasAttribute("aria-keyshortcuts")).toBe(false);
	});

	test("refusing every drop also stops advertising keyboard reordering", async () => {
		await mount({ workspace: { disableDrop: true } });
		expect(tab("Notes").hasAttribute("aria-keyshortcuts")).toBe(false);
	});

	test("disabled and disableReorder stop keyboard reordering", async () => {
		const order = () =>
			within(list(1))
				.getAllByRole("tab")
				.map((el) => el.dataset.tabId);
		const { unmount } = await mount({ workspace: { disabled: true } });
		tab("Editor").focus();
		await press(tab("Editor"), "PageDown", { ctrlKey: true, shiftKey: true });
		expect(order()).toEqual(["editor", "notes", "pinned"]);
		unmount();

		await mount({ workspace: { disableReorder: true } });
		expect(tab("Editor").hasAttribute("aria-keyshortcuts")).toBe(false);
		tab("Editor").focus();
		await press(tab("Editor"), "PageDown", { ctrlKey: true, shiftKey: true });
		expect(order()).toEqual(["editor", "notes", "pinned"]);
	});

	test("content can reach its tab, tabset and workspace", async () => {
		const probes: Record<string, unknown>[] = [];
		await mount({ onProbe: (probe: Record<string, unknown>) => probes.push(probe) });
		const files = probes.find((probe) => (probe.tab as ParentTab).id === "files")!;
		expect((files.tabset as ParentTabset).id).toBe("left");
		expect((files.workspace as ParentWorkspace).id).toBe("ws");
		expect((files.tabState as { current: { isSelected: boolean } }).current.isSelected).toBe(
			true,
		);

		(files.tabset as ParentTabset).selectTab("search");
		await tick();
		expect(tab("Search").getAttribute("aria-selected")).toBe("true");
		expect((files.tab as ParentTab).isSelected()).toBe(false);
		(files.tab as ParentTab).close();
		await tick();
		expect(screen.queryByRole("tab", { name: /^Files/ })).toBeNull();
	});

	test("the controller reads the model and adds tabs", async () => {
		let seen: WorkspaceModel | undefined;
		const controller = createWorkspaceController();
		await mount({ workspace: { controller } });
		seen = controller.getModel();
		expect(seen.root.type).toBe("split");
		expect(
			controller.addTab({ id: "log", title: "Log", data: null }, { tabsetId: "left" }),
		).toBe(true);
		await tick();
		expect(tab("Log").getAttribute("aria-selected")).toBe("true");
	});

	test("a passed model changes locally, and a new one from the parent wins", async () => {
		const model = normalizeWorkspaceModel({
			version: 1,
			root: {
				type: "tabset",
				id: "only",
				tabs: [
					{ id: "a", title: "Alpha", data: null },
					{ id: "b", title: "Beta", data: null },
				],
			},
		})!;
		const onModelChange = vi.fn();
		const { rerender } = await mount({ workspace: { model, onModelChange } });
		await fireEvent.click(tab("Beta"));
		await tick();
		expect(onModelChange.mock.lastCall?.[1].reason).toBe("select");
		expect(tab("Beta").getAttribute("aria-selected")).toBe("true");
		await rerender({ workspace: { model: { ...model }, onModelChange } });
		await tick();
		expect(tab("Alpha").getAttribute("aria-selected")).toBe("true");
	});

	test("an agent can find the workspace and select a tab by its title", async () => {
		await mount();
		const entry = agent
			.snapshot()
			.find((component) => !component.offPage && component.label === "Editor workspace");
		expect(entry?.component).toBe("workspace");
		const result = await agent.act({
			steps: [{ ref: entry!.ref, action: "selectTab", args: ["Notes"] }],
		});
		expect(result.ok, result.error?.message).toBe(true);
		await tick();
		expect(tab("Notes").getAttribute("aria-selected")).toBe("true");
	});
});
