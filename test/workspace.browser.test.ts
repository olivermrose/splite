import { render, screen } from "@testing-library/svelte";
import { expect, test } from "vite-plus/test";
import { userEvent } from "vite-plus/test/browser";

import { findStack, findTab } from "#lib";

import WorkspaceFixture from "./fixtures/WorkspaceFixture.svelte";
import { Harness } from "./harness.svelte";
import { ide } from "./layout";
import { center, drag, frame, moveTo, press, release } from "./mouse";

function tabEl(name: string) {
	return screen.getByRole("tab", { name });
}

function stackEl(id: string) {
	return document.querySelector<HTMLElement>(`[data-dock-stack="${id}"]`)!;
}

function sideWidth() {
	return stackEl("side").getBoundingClientRect().width;
}

function bodyEl(id: string) {
	return stackEl(id).querySelector<HTMLElement>("[data-dock-body]")!;
}

function stackOf(layout: ReturnType<typeof ide>, tab: string) {
	return findTab(layout, tab)?.stack;
}

function shape(node: ReturnType<typeof ide>["root"]): unknown {
	if (!node) {
		return null;
	}

	if (node.type === "stack") {
		return node.tabs.join(",");
	}
	return { [node.orientation[0]]: node.children.map(shape) };
}

function setup(
	props: Partial<{ layout: ReturnType<typeof ide>; width: number; height: number }> = {},
) {
	const state = new Harness(props.layout ?? ide());
	const view = render(WorkspaceFixture, {
		props: {
			get layout() {
				return state.layout;
			},
			set layout(next) {
				state.layout = next;
			},
			mounts: state.mounts,
			log: state.log,
			width: props.width,
			height: props.height,
		},
	});
	return { ...view, state };
}

test("renders each group as a named tab list with its tabs", async () => {
	setup();
	await frame();
	const lists = screen.getAllByRole("tablist");
	expect(lists.map((list) => list.getAttribute("aria-label"))).toEqual([
		"Group 1",
		"Group 2",
		"Group 3",
	]);
	expect(screen.getAllByRole("tab").map((tab) => tab.textContent?.trim())).toEqual([
		"Files",
		"Search",
		"Main",
		"Readme",
		"Terminal",
		"Problems",
	]);
	expect(screen.getByRole("tab", { name: "Files" }).getAttribute("aria-selected")).toBe("true");
	const panel = screen.getByRole("tabpanel", { name: "Files" });
	expect(panel.querySelector('[data-testid="input-files"]')).not.toBeNull();
	expect(
		screen.getAllByRole("separator").map((handle) => handle.getAttribute("aria-label")),
	).toEqual(["Resize Group 1", "Resize Group 2"]);
});

test("clicking a tab selects it and shows its content", async () => {
	const { state } = setup();
	await frame();
	await userEvent.click(tabEl("Readme"));
	expect(stackOf(state.layout, "readme")?.active).toBe("readme");
	expect(screen.getByRole("tabpanel", { name: "Readme" }).hidden).toBe(false);
	expect(state.log).toContain("commit:activate");
});

test("a tab dragged to another group's tabs moves there and keeps its content mounted", async () => {
	const { state } = setup();
	await frame();
	const input = screen.getByTestId<HTMLInputElement>("input-files");
	input.value = "draft";
	const main = tabEl("Main").getBoundingClientRect();
	await drag(tabEl("Files"), { x: main.right - 4, y: main.top + main.height / 2 });
	await frame();
	expect(stackOf(state.layout, "files")?.id).toBe("editor");
	expect(stackOf(state.layout, "files")?.tabs).toEqual(["main", "files", "readme"]);
	expect(screen.getByTestId("input-files")).toBe(input);
	expect(input.value).toBe("draft");
	expect(state.mounts.files).toBe(1);
	expect(screen.getByRole("tabpanel", { name: "Files" }).contains(input)).toBe(true);
	expect(stackEl("editor").contains(input)).toBe(true);
});

test("a tab dropped on a group's edge splits the group", async () => {
	const { state } = setup();
	await frame();
	const body = bodyEl("editor").getBoundingClientRect();
	await drag(tabEl("Terminal"), { x: body.right - 50, y: body.top + body.height / 2 });
	await frame();
	expect(shape(state.layout.root)).toEqual({
		h: ["files,search", { v: [{ h: ["main,readme", "terminal"] }, "problems"] }],
	});
	expect(state.mounts.terminal).toBe(1);
	expect(
		stackEl(stackOf(state.layout, "terminal")!.id).contains(
			screen.getByTestId("input-terminal"),
		),
	).toBe(true);
});

test("a tab dropped on the workspace's edge docks across the whole workspace", async () => {
	const { state } = setup();
	await frame();
	const area = document.querySelector("[data-dock-area]")!.getBoundingClientRect();
	await drag(tabEl("Readme"), { x: area.left + area.width / 2, y: area.bottom - 6 });
	await frame();
	expect(shape(state.layout.root)).toEqual({
		v: [{ h: ["files,search", { v: ["main", "terminal,problems"] }] }, "readme"],
	});
});

test("the drop indicator shows where a tab will land, and Escape cancels the drag", async () => {
	const { state } = setup();
	await frame();
	const before = state.layout;
	const tab = tabEl("Search");
	const body = bodyEl("panel").getBoundingClientRect();
	await press(tab);
	await moveTo(center(tab).x + 8, center(tab).y + 8, 2);
	await moveTo(body.left + body.width / 2, body.top + body.height / 2);
	const indicator = document.querySelector<HTMLElement>("[data-dock-indicator]");
	expect(indicator?.dataset.target).toBe("stack");
	expect(document.querySelector("[data-dock-preview]")).not.toBeNull();
	await userEvent.keyboard("{Escape}");
	await release();
	expect(state.layout).toBe(before);
	expect(document.querySelector("[data-dock-indicator]")).toBeNull();
	expect(document.querySelector("[data-dock-preview]")).toBeNull();
});

test("dragging a group's header moves the whole group", async () => {
	const { state } = setup();
	await frame();
	const fill = stackEl("panel").querySelector<HTMLElement>("[data-dock-fill]")!;
	const body = bodyEl("side").getBoundingClientRect();
	await drag(fill, { x: body.left + body.width / 2, y: body.bottom - 50 });
	await frame();
	expect(shape(state.layout.root)).toEqual({
		h: [{ v: ["files,search", "terminal,problems"] }, "main,readme"],
	});
	expect(findStack(state.layout, "panel")).toBeDefined();
});

test("dragging a splitter resizes, snaps to a panel's snap point and respects its limits", async () => {
	const { state } = setup({
		layout: ide({ files: { snapPoints: ["300px"], minSize: "150px", maxSize: "500px" } }),
	});
	await frame();
	const handle = screen.getByRole("separator", { name: "Resize Group 1" });
	const y = center(handle).y;
	await press(handle);
	await moveTo(center(handle).x + 10, y, 2);
	await moveTo(306, y);
	expect(sideWidth()).toBeCloseTo(300, 0);
	await moveTo(420, y);
	expect(sideWidth()).toBeGreaterThan(400);
	await moveTo(900, y);
	expect(sideWidth()).toBeLessThanOrEqual(501);
	await moveTo(160, y);
	expect(sideWidth()).toBeGreaterThanOrEqual(149);
	await moveTo(40, y);
	expect(sideWidth()).toBeCloseTo(34, 0);
	await moveTo(296, y);
	await release();
	expect(sideWidth()).toBeCloseTo(300, 0);
	const sizes = state.layout.root?.type === "split" ? state.layout.root.sizes : [];
	expect(sizes[0]).toBeCloseTo(30, 0);
	expect(state.log.at(-1)).toBe("commit:resize");
});

test("a group collapses to its header and expands back", async () => {
	const { state } = setup();
	await frame();
	const toggle = screen.getByRole("button", { name: "Collapse Group 3" });
	expect(toggle.getAttribute("aria-pressed")).toBe("false");
	await userEvent.click(toggle);
	await frame();
	expect(stackEl("panel").getBoundingClientRect().height).toBeCloseTo(34, 0);
	expect(stackEl("panel").hasAttribute("data-collapsed")).toBe(true);
	expect(bodyEl("panel").hidden).toBe(true);
	expect(findStack(state.layout, "panel")?.stack.collapsed).toBe(true);
	expect(toggle.getAttribute("aria-pressed")).toBe("true");
	expect(state.mounts.terminal).toBe(1);
	await userEvent.click(toggle);
	await frame();
	expect(stackEl("panel").getBoundingClientRect().height).toBeGreaterThan(150);
	expect(findStack(state.layout, "panel")?.stack.collapsed).toBe(false);
});

test("a group side by side collapses to a narrow strip", async () => {
	setup();
	await frame();
	await userEvent.click(screen.getByRole("button", { name: "Collapse Group 1" }));
	await frame();
	expect(stackEl("side").getBoundingClientRect().width).toBeCloseTo(34, 0);
	expect(stackEl("side").dataset.axis).toBe("horizontal");
});

test("maximizing a group covers the workspace and keeps every tab's content mounted", async () => {
	const { state } = setup();
	await frame();
	const input = screen.getByTestId<HTMLInputElement>("input-files");
	input.value = "kept";
	await userEvent.click(screen.getByRole("button", { name: "Maximize Group 2" }));
	await frame();
	expect(state.layout.maximized).toBe("editor");
	expect(screen.getAllByRole("tablist")).toHaveLength(1);
	const area = document.querySelector("[data-dock-area]")!.getBoundingClientRect();
	expect(stackEl("editor").getBoundingClientRect().width).toBeCloseTo(area.width, 0);
	expect(document.activeElement).toBe(screen.getByRole("button", { name: "Maximize Group 2" }));
	await userEvent.keyboard(" ");
	await frame();
	expect(state.layout.maximized).toBeNull();
	expect(screen.getAllByRole("tablist")).toHaveLength(3);
	expect(screen.getByTestId("input-files")).toBe(input);
	expect(input.value).toBe("kept");
	expect(Object.values(state.mounts)).toEqual([1, 1, 1, 1, 1, 1]);
});

test("F6 moves focus from group to group, and back with Shift", async () => {
	setup();
	await frame();
	tabEl("Files").focus();
	await userEvent.keyboard("{F6}");
	expect(document.activeElement).toBe(tabEl("Main"));
	await userEvent.keyboard("{F6}");
	expect(document.activeElement).toBe(tabEl("Terminal"));
	await userEvent.keyboard("{F6}");
	expect(document.activeElement).toBe(tabEl("Files"));
	await userEvent.keyboard("{Shift>}{F6}{/Shift}");
	expect(document.activeElement).toBe(tabEl("Terminal"));
});

test("Control and Alt with an arrow move focus to the group in that direction", async () => {
	setup();
	await frame();
	tabEl("Terminal").focus();
	await userEvent.keyboard("{Control>}{Alt>}{ArrowUp}{/Alt}{/Control}");
	expect(document.activeElement).toBe(tabEl("Main"));
	await userEvent.keyboard("{Control>}{Alt>}{ArrowLeft}{/Alt}{/Control}");
	expect(document.activeElement).toBe(tabEl("Files"));
});

test("Alt and Shift with an arrow reorder the focused tab and keep focus on it", async () => {
	const { state } = setup();
	await frame();
	tabEl("Terminal").focus();
	await userEvent.keyboard("{Alt>}{Shift>}{ArrowRight}{/Shift}{/Alt}");
	await frame();
	expect(stackOf(state.layout, "terminal")?.tabs).toEqual(["problems", "terminal"]);
	expect(document.activeElement).toBe(tabEl("Terminal"));
	await userEvent.keyboard("{ArrowLeft}");
	expect(document.activeElement).toBe(tabEl("Problems"));
});

test("Delete closes the focused tab and focus moves to the tab that replaces it", async () => {
	const { state } = setup();
	await frame();
	tabEl("Main").focus();
	await userEvent.keyboard("{Delete}");
	await frame();
	expect(state.layout.tabs.main).toBeUndefined();
	expect(state.mounts.main).toBe(0);
	expect(document.activeElement).toBe(tabEl("Readme"));
	expect(tabEl("Readme").getAttribute("aria-selected")).toBe("true");
});

test("closing a group's last tab hands its space to its neighbours", async () => {
	const { state } = setup();
	await frame();
	await userEvent.click(tabEl("Files").querySelector("[data-dock-close]")!);
	await userEvent.click(tabEl("Search").querySelector("[data-dock-close]")!);
	await frame();
	expect(shape(state.layout.root)).toEqual({ v: ["main,readme", "terminal,problems"] });
	expect(stackEl("editor").getBoundingClientRect().width).toBeCloseTo(1000, 0);
});

test("the group menu moves a tab to another group from the keyboard", async () => {
	const { state } = setup();
	await frame();
	tabEl("Readme").focus();
	await userEvent.keyboard("{Shift>}{F10}{/Shift}");
	const menu = await screen.findByRole("menu");
	expect(menu.textContent).toContain("Close Readme");
	await userEvent.keyboard("{End}");
	const moveToItem = screen.getByRole("menuitem", { name: "Move to" });
	moveToItem.focus();
	await userEvent.keyboard("{ArrowRight}");
	const target = await screen.findByRole("menuitem", { name: "Group 3" });
	expect(document.activeElement?.textContent?.trim()).toBe("Group 1");
	target.focus();
	await userEvent.keyboard("{Enter}");
	await frame();
	await frame();
	expect(stackOf(state.layout, "readme")?.id).toBe("panel");
	expect(document.activeElement).toBe(tabEl("Readme"));
});

test("the group menu splits a tab into a new group", async () => {
	const { state } = setup();
	await frame();
	await userEvent.click(screen.getByRole("button", { name: "More actions for Group 2" }));
	await userEvent.click(await screen.findByRole("menuitem", { name: "Split down" }));
	await frame();
	expect(shape(state.layout.root)).toEqual({
		h: ["files,search", { v: ["readme", "main", "terminal,problems"] }],
	});
});

test("a tab floats in a window that moves by its header and docks back", async () => {
	const { state } = setup();
	await frame();
	await userEvent.click(screen.getByRole("button", { name: "More actions for Group 3" }));
	await userEvent.click(await screen.findByRole("menuitem", { name: "Float Terminal" }));
	await frame();
	expect(state.layout.floating).toHaveLength(1);
	const window = document.querySelector<HTMLElement>("[data-dock-window]")!;
	expect(window.contains(screen.getByTestId("input-terminal"))).toBe(true);
	expect(state.mounts.terminal).toBe(1);
	const before = { ...state.layout.floating[0].rect };
	const fill = window.querySelector<HTMLElement>("[data-dock-fill]")!;
	const from = center(fill);
	await drag(fill, { x: from.x - 100, y: from.y + 60 });
	await frame();
	expect(state.layout.floating[0].rect.x).toBeCloseTo(before.x - 100, -1);
	expect(state.layout.floating[0].rect.y).toBeCloseTo(before.y + 60, -1);
	await userEvent.click(screen.getByRole("button", { name: /^Dock / }));
	await frame();
	expect(state.layout.floating).toHaveLength(0);
	expect(shape(state.layout.root)).toEqual({
		h: ["files,search", { v: ["main,readme", "problems"] }, "terminal"],
	});
	expect(state.mounts.terminal).toBe(1);
});

test("a floating window dropped on a group's tabs docks into that group", async () => {
	const { state } = setup();
	await frame();
	await userEvent.click(screen.getByRole("button", { name: "More actions for Group 3" }));
	await userEvent.click(await screen.findByRole("menuitem", { name: "Float Terminal" }));
	await frame();
	const fill = document.querySelector<HTMLElement>("[data-dock-window] [data-dock-fill]")!;
	const files = tabEl("Search").getBoundingClientRect();
	await drag(fill, { x: files.right - 5, y: files.top + files.height / 2 });
	await frame();
	expect(state.layout.floating).toHaveLength(0);
	expect(stackOf(state.layout, "terminal")?.id).toBe("side");
});

test("a floating window moves and resizes from the keyboard", async () => {
	const { state } = setup();
	await frame();
	await userEvent.click(screen.getByRole("button", { name: "More actions for Group 1" }));
	await userEvent.click(await screen.findByRole("menuitem", { name: "Float Files" }));
	await frame();
	const before = { ...state.layout.floating[0].rect };
	screen.getByRole("button", { name: /^Move / }).focus();
	await userEvent.keyboard("{ArrowRight}{ArrowRight}{ArrowDown}");
	await frame();
	expect(state.layout.floating[0].rect).toMatchObject({ x: before.x + 2, y: before.y + 1 });
	screen.getByRole("button", { name: /from the bottom right$/ }).focus();
	await userEvent.keyboard("{Shift>}{ArrowRight}{/Shift}");
	await frame();
	expect(state.layout.floating[0].rect.width).toBe(before.width + 10);
});

test("files dropped from outside the page open as tabs where they land", async () => {
	const state = new Harness(ide());
	render(WorkspaceFixture, {
		props: {
			get layout() {
				return state.layout;
			},
			set layout(next) {
				state.layout = next;
			},
			mounts: state.mounts,
			onExternalDrop: (data: DataTransfer) => {
				const file = data.files[0];
				return file ? { id: `file:${file.name}`, title: file.name } : null;
			},
		},
	});
	await frame();
	const body = bodyEl("panel").getBoundingClientRect();
	const data = new DataTransfer();
	data.items.add(new File(["hello"], "notes.txt", { type: "text/plain" }));
	const at = {
		clientX: body.left + body.width / 2,
		clientY: body.top + 10,
		bubbles: true,
		cancelable: true,
		dataTransfer: data,
	};
	const target = document.elementFromPoint(at.clientX, at.clientY)!;
	target.dispatchEvent(new DragEvent("dragenter", at));
	const over = new DragEvent("dragover", at);
	target.dispatchEvent(over);
	expect(over.defaultPrevented).toBe(true);
	await frame();
	expect(document.querySelector<HTMLElement>("[data-dock-indicator]")?.dataset.side).toBe("top");
	target.dispatchEvent(new DragEvent("drop", at));
	await frame();
	expect(shape(state.layout.root)).toEqual({
		h: ["files,search", { v: ["main,readme", "file:notes.txt", "terminal,problems"] }],
	});
	expect(screen.getByRole("tab", { name: "notes.txt" }).getAttribute("aria-selected")).toBe(
		"true",
	);
	expect(document.querySelector("[data-dock-indicator]")).toBeNull();
});

test("an iframe keeps its live state when its tab moves to a group that is rebuilt", async () => {
	const { state } = setup();
	await frame();
	const iframe = screen.getByTestId<HTMLIFrameElement>("frame-search");
	await new Promise((resolve) =>
		iframe.contentDocument?.readyState === "complete"
			? resolve(null)
			: iframe.addEventListener("load", resolve, { once: true }),
	);
	Reflect.set(iframe.contentWindow!, "marker", 42);
	const reloaded = { count: 0 };
	iframe.addEventListener("load", () => reloaded.count++);

	await userEvent.click(tabEl("Files").querySelector("[data-dock-close]")!);
	await frame();
	const main = tabEl("Main").getBoundingClientRect();
	await drag(tabEl("Search"), { x: main.right - 4, y: main.top + main.height / 2 });
	await frame();
	expect(stackOf(state.layout, "search")?.id).toBe("editor");
	expect(findStack(state.layout, "side")).toBeUndefined();

	await userEvent.click(screen.getByRole("button", { name: "Maximize Group 1" }));
	await frame();
	await userEvent.click(screen.getByRole("button", { name: "Maximize Group 1" }));
	await frame();
	await new Promise((resolve) => setTimeout(resolve, 50));

	expect(screen.getByTestId("frame-search")).toBe(iframe);
	expect(reloaded.count).toBe(0);
	expect(Reflect.get(iframe.contentWindow!, "marker")).toBe(42);
});

test("works without any stylesheet and draws icons from the icon snippet", async () => {
	render(WorkspaceFixture, { props: { layout: ide() } });
	await frame();
	const root = document.querySelector<HTMLElement>("[data-dock-workspace]")!;
	expect(screen.getByRole("group", { name: "Floating windows" }).offsetParent).toBe(root);
	const rules = [...document.styleSheets].flatMap((sheet) =>
		[...sheet.cssRules].map((rule) => rule.cssText),
	);
	expect(rules.filter((rule) => rule.includes("dock"))).toEqual([]);
	const area = document.querySelector("[data-dock-area]")!.getBoundingClientRect();
	expect(area.width).toBe(1000);
	expect(area.height).toBe(600);
	expect(stackEl("side").getBoundingClientRect().height).toBe(600);
	expect(
		stackEl("side").querySelector("[data-dock-header]")!.getBoundingClientRect().height,
	).toBe(34);
	expect(screen.getByRole("tabpanel", { name: "Files" }).getBoundingClientRect().height).toBe(
		566,
	);
	expect(screen.getByTestId("fill-files").getBoundingClientRect().height).toBe(566);
	expect(tabEl("Files").querySelector('[data-dock-close] [data-icon="close"]')).not.toBeNull();
	const collapse = screen.getByRole("button", { name: "Collapse Group 3" });
	expect(collapse.querySelector('[data-icon="collapse"]')).not.toBeNull();
	await userEvent.click(collapse);
	await frame();
	expect(collapse.querySelector('[data-icon="expand"]')).not.toBeNull();
	expect(
		screen
			.getByRole("button", { name: "Maximize Group 2" })
			.querySelector('[data-icon="maximize"]'),
	).not.toBeNull();
	expect(
		screen
			.getByRole("button", { name: "More actions for Group 1" })
			.querySelector('[data-icon="more"]'),
	).not.toBeNull();
});
