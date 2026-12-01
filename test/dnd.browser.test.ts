import { render, screen } from "@testing-library/svelte";
import { describe, expect, test, vi } from "vite-plus/test";
import { commands } from "vite-plus/test/browser";
import { center, mouseDown, mouseMove, mouseUp } from "./mouse";
import type { DisableDropArgs } from "#lib/workspace/index.ts";
import {
	findTabsetContainingTab,
	type SplitNode,
	type WorkspaceModel,
} from "#lib/workspace/model/index.ts";
import {
	createWorkspaceController,
	type WorkspaceModelChangeDetails,
} from "#lib/workspace/workspace.ts";
import WorkspaceFixture from "./fixtures/WorkspaceFixture.svelte";

const frame = () => new Promise((resolve) => requestAnimationFrame(() => resolve(undefined)));
const tab = (name: string) => screen.getByRole("tab", { name: new RegExp(`^${name}`) });
const tabset = (id: string) => document.querySelector<HTMLElement>(`[data-tabset-id="${id}"]`)!;
const panels = (id: string) => tabset(id).querySelector<HTMLElement>("[data-tab-panels]")!;
const list = (id: string) => tabset(id).querySelector<HTMLElement>("[data-tab-list]")!;

async function mount(props: Parameters<typeof render<typeof WorkspaceFixture>>[1] = {}) {
	const result = render(WorkspaceFixture, props);
	for (let i = 0; i < 4; i++) {
		await frame();
	}
	return result;
}

/** Presses at `from`, drags past the threshold, then to `to`, and leaves the pointer down. */
async function pressAndMove(from: { x: number; y: number }, to: { x: number; y: number }) {
	await mouseMove(from.x, from.y);
	await mouseDown();
	await mouseMove(from.x + 8, from.y + 8);
	await mouseMove(to.x, to.y);
	await frame();
}

async function dragTo(from: { x: number; y: number }, to: { x: number; y: number }) {
	await pressAndMove(from, to);
	await mouseUp();
	await frame();
	await frame();
}

function point(el: Element, fx = 0.5, fy = 0.5) {
	const rect = el.getBoundingClientRect();
	return { x: rect.left + rect.width * fx, y: rect.top + rect.height * fy };
}

describe("dragging tabs", () => {
	test("dropping a tab on another tab list moves it there", async () => {
		const changes: [WorkspaceModel, WorkspaceModelChangeDetails][] = [];
		await mount({
			workspace: {
				onModelChange: (model: WorkspaceModel, details: WorkspaceModelChangeDetails) =>
					changes.push([model, details]),
			},
		});
		await pressAndMove(center(tab("Notes")), point(tab("Files"), 0.2));
		expect(tab("Files").hasAttribute("data-drop-before")).toBe(true);
		expect(tab("Notes").hasAttribute("data-tab-dragging")).toBe(true);
		expect(document.querySelector("[data-drag-preview]")?.textContent).toContain("Notes");
		await mouseUp();
		await frame();
		const [model, details] = changes.at(-1)!;
		expect(details.reason).toBe("move");
		expect(findTabsetContainingTab(model, "notes")?.id).toBe("left");
		expect(list("left").textContent).toMatch(/^Notes/);
		expect(document.querySelector("[data-drag-preview]")).toBeNull();
	});

	test("dropping a tab beside a tabset's content splits it", async () => {
		const controller = createWorkspaceController();
		await mount({ workspace: { controller } });
		await pressAndMove(center(tab("Notes")), point(panels("left"), 0.5, 0.95));
		const indicator = document.querySelector<HTMLElement>("[data-drop-indicator]")!;
		expect(indicator.dataset.region).toBe("bottom");
		await mouseUp();
		await frame();
		const root = controller.getModel().root as SplitNode;
		const left = root.children[0];
		expect(
			left.type === "split" &&
				left.children.map(
					(child) => child.type === "tabset" && child.tabs.map((each) => each.id),
				),
		).toEqual([["files", "search"], ["notes"]]);
	});

	test("dropping a tab at the workspace's edge adds a tabset there", async () => {
		const controller = createWorkspaceController();
		await mount({ workspace: { controller } });
		const root = document.getElementById("ws")!;
		const rect = root.getBoundingClientRect();
		await pressAndMove(center(tab("Notes")), {
			x: rect.left + rect.width / 2,
			y: rect.bottom - 4,
		});
		expect(document.querySelector<HTMLElement>("[data-drop-indicator]")!.dataset.edge).toBe(
			"bottom",
		);
		await mouseUp();
		await frame();
		const model = controller.getModel();
		expect(model.root.type).toBe("split");
		expect((model.root as SplitNode).orientation).toBe("vertical");
	});

	test("in a right-to-left page, an edge drop on the screen's right puts the tabset first", async () => {
		const controller = createWorkspaceController();
		await mount({ dir: "rtl", workspace: { controller } });
		const rect = document.getElementById("ws")!.getBoundingClientRect();
		await dragTo(center(tab("Notes")), { x: rect.right - 4, y: rect.top + rect.height / 2 });
		const root = controller.getModel().root as SplitNode;
		expect(root.orientation).toBe("horizontal");
		const first = root.children[0];
		expect(first.type === "tabset" && first.tabs.map((each) => each.id)).toEqual(["notes"]);
	});

	test("in a right-to-left page, the controller takes targets in screen sides too", async () => {
		const controller = createWorkspaceController();
		await mount({ dir: "rtl", workspace: { controller } });
		controller.moveTab("notes", { edge: "right" });
		const root = controller.getModel().root as SplitNode;
		const first = root.children[0];
		expect(first.type === "tabset" && first.tabs.map((each) => each.id)).toEqual(["notes"]);
	});

	test("dragging a tabset by its header's empty space moves the whole tabset", async () => {
		const controller = createWorkspaceController();
		await mount({ workspace: { controller } });
		const header = tabset("left").querySelector<HTMLElement>("[data-tabset-header]")!;
		const empty = point(header, 0.99);
		await dragTo(empty, point(list("right"), 0.99));
		expect(header.isConnected).toBe(false);
		expect(findTabsetContainingTab(controller.getModel(), "files")?.id).toBe("right");
		expect(findTabsetContainingTab(controller.getModel(), "search")?.id).toBe("right");
	});

	test("disableDrop refuses drops it returns true for, and Escape cancels a drag", async () => {
		const disableDrop = vi.fn(
			(args: DisableDropArgs) => "tabsetId" in args.target && args.target.tabsetId === "left",
		);
		const controller = createWorkspaceController();
		await mount({ workspace: { controller, disableDrop } });
		const before = controller.getModel();
		await pressAndMove(center(tab("Notes")), point(tab("Files"), 0.2));
		expect(document.documentElement.style.cursor).toBe("not-allowed");
		expect(tab("Files").hasAttribute("data-drop-before")).toBe(false);
		await mouseUp();
		await frame();
		expect(controller.getModel()).toBe(before);
		expect(disableDrop.mock.calls[0][0].source).toBe("local");

		await pressAndMove(center(tab("Notes")), point(tab("Editor"), 0.1));
		await commands.key("down", "Escape");
		await commands.key("up", "Escape");
		await mouseUp();
		await frame();
		expect(controller.getModel()).toBe(before);
		expect(document.documentElement.style.cursor).toBe("");
	});

	test("holding the copy key drops a copy and leaves the tab where it was", async () => {
		const controller = createWorkspaceController();
		await mount({
			workspace: {
				controller,
				copyTab: (copied: { id: string; title?: string; data: unknown }) => ({
					...copied,
					id: `${copied.id}-copy`,
					title: `${copied.title} copy`,
				}),
			},
		});
		const copyKey = navigator.platform.toLowerCase().includes("mac") ? "Alt" : "Control";
		await pressAndMove(center(tab("Notes")), point(tab("Files"), 0.2));
		await commands.key("down", copyKey);
		await mouseMove(point(tab("Files"), 0.2).x + 1, point(tab("Files"), 0.2).y);
		await frame();
		expect(
			document.querySelector("[data-drop-indicator]")?.hasAttribute("data-drag-copy"),
		).toBe(true);
		await mouseUp();
		await commands.key("up", copyKey);
		await frame();
		expect(findTabsetContainingTab(controller.getModel(), "notes")?.id).toBe("right");
		expect(findTabsetContainingTab(controller.getModel(), "notes-copy")?.id).toBe("left");
	});

	test("startExternalDrag adds a tab where the pointer lets go", async () => {
		const controller = createWorkspaceController();
		await mount({ workspace: { controller } });
		const source = document.createElement("button");
		source.textContent = "New log";
		source.style.cssText = "position: fixed; left: 820px; top: 20px";
		document.body.append(source);
		let result: Promise<unknown> | undefined;
		source.addEventListener("pointerdown", (event) => {
			result = controller.startExternalDrag(event, {
				tab: { id: "log", title: "Log", data: null },
			});
		});
		await dragTo(center(source), point(tab("Editor"), 0.1));
		expect(await result).toEqual({ target: { index: 0, tabsetId: "right" } });
		expect(findTabsetContainingTab(controller.getModel(), "log")?.id).toBe("right");
		source.remove();
	});
});

describe("floating tabsets", () => {
	test("a floated tab keeps its content, moves by its header and resizes by its edges", async () => {
		const controller = createWorkspaceController();
		const changes: WorkspaceModelChangeDetails[] = [];
		await mount({
			workspace: {
				controller,
				onModelChange: (_model: WorkspaceModel, details: WorkspaceModelChangeDetails) =>
					changes.push(details),
			},
		});
		const input = screen.getByRole("textbox", { name: "Editor draft" }) as HTMLInputElement;
		input.value = "kept";
		expect(controller.floatTab("editor", { x: 100, y: 60, width: 300, height: 200 })).toBe(
			true,
		);
		await frame();
		await frame();
		const floating = document.querySelector<HTMLElement>("[data-floating-tabset]")!;
		expect(floating).toBeTruthy();
		expect(floating.querySelector('[data-tab-id="editor"]')).toBeTruthy();
		expect(screen.getByRole("textbox", { name: "Editor draft" })).toBe(input);
		expect(input.value).toBe("kept");

		const header = floating.querySelector<HTMLElement>("[data-tabset-header]")!;
		const grip = point(header, 0.8);
		await dragTo(grip, { x: grip.x + 40, y: grip.y + 30 });
		expect(changes.at(-1)?.reason).toBe("move");
		const moved = controller.getModel().floating![0];
		expect(moved.x).toBe(140);
		expect(moved.y).toBe(90);

		const right = floating.querySelector<HTMLElement>('[data-floating-resize-handle="right"]')!;
		await dragTo(center(right), { x: center(right).x + 50, y: center(right).y });
		expect(changes.at(-1)?.reason).toBe("resize");
		expect(controller.getModel().floating![0].width).toBe(350);
	});

	test("a resize onModelChange cancels puts the floating tabset back", async () => {
		const controller = createWorkspaceController();
		await mount({
			workspace: {
				controller,
				onModelChange: (_model: WorkspaceModel, details: WorkspaceModelChangeDetails) => {
					if (details.reason === "resize") {
						details.cancel();
					}
				},
			},
		});
		controller.floatTab("editor", { x: 100, y: 60, width: 300, height: 200 });
		await frame();
		await frame();
		const floating = document.querySelector<HTMLElement>("[data-floating-tabset]")!;
		const right = floating.querySelector<HTMLElement>('[data-floating-resize-handle="right"]')!;
		await dragTo(center(right), { x: center(right).x + 50, y: center(right).y });
		expect(floating.style.width).toBe("300px");
		expect(controller.getModel().floating![0].width).toBe(300);
	});

	test("pressing a floating tabset below another raises it", async () => {
		const controller = createWorkspaceController();
		await mount({ workspace: { controller } });
		controller.floatTab("editor", { x: 40, y: 40, width: 260, height: 180 });
		controller.floatTab("notes", { x: 120, y: 80, width: 260, height: 180 });
		await frame();
		await frame();
		expect(controller.getModel().floating!.map((each) => each.tabs[0].id)).toEqual([
			"editor",
			"notes",
		]);
		const editorFrame = tab("Editor").closest<HTMLElement>("[data-floating-tabset]")!;
		const order = [...document.querySelectorAll("[data-floating-tabset]")];
		const overlap = point(editorFrame, 0.8, 0.8);
		const onTop = () =>
			document.elementFromPoint(overlap.x, overlap.y)?.closest("[data-floating-tabset]");
		expect(onTop()).not.toBe(editorFrame);
		await dragTo(point(editorFrame, 0.1, 0.6), point(editorFrame, 0.1, 0.6));
		expect(controller.getModel().floating!.at(-1)!.tabs[0].id).toBe("editor");
		expect(onTop()).toBe(editorFrame);
		expect([...document.querySelectorAll("[data-floating-tabset]")]).toEqual(order);
	});
});

describe("tab lists", () => {
	test("a list too narrow for its tabs marks its overflow and reports the hidden tabs", async () => {
		const controller = createWorkspaceController();
		await mount({ workspace: { controller } });
		controller.resizeSplit("main", { left: 8, right: 92 });
		const many = Array.from({ length: 8 }, (_, index) => ({
			id: `t${index}`,
			title: `Long tab title ${index}`,
			data: null,
		}));
		for (const each of many) {
			controller.addTab(each, { tabsetId: "left", select: false });
		}
		for (let i = 0; i < 4; i++) {
			await frame();
		}
		const el = list("left");
		el.style.cssText = "display: flex; flex: 1; min-width: 0; overflow: auto";
		for (const child of el.children) {
			(child as HTMLElement).style.cssText += "; flex: none; white-space: nowrap";
		}
		el.dispatchEvent(new Event("scroll"));
		await frame();
		expect(el.hasAttribute("data-overflow-end")).toBe(true);
		expect(controller.getTabListOverflow("left")?.length).toBeGreaterThan(0);
		expect(controller.getTabListFreeSpace("left")).toBeLessThan(0);
	});
});
