import { fireEvent, render, screen } from "@testing-library/svelte";
import { describe, expect, test, vi } from "vite-plus/test";
import { drag } from "./mouse";
import type { SplitNode, WorkspaceModel } from "#lib/workspace/model/index.ts";
import {
	createWorkspaceController,
	type WorkspaceModelChangeDetails,
} from "#lib/workspace/index.ts";
import WorkspaceFixture from "./fixtures/WorkspaceFixture.svelte";

const frame = () => new Promise((resolve) => requestAnimationFrame(() => resolve(undefined)));
const width = (tabsetId: string) =>
	document.querySelector(`[data-tabset-id="${tabsetId}"]`)!.getBoundingClientRect().width;
const sizes = (model: WorkspaceModel) =>
	(model.root as SplitNode).children.map((child) => Math.round(Number(child.size)));

async function mount(props: Parameters<typeof render<typeof WorkspaceFixture>>[1] = {}) {
	const result = render(WorkspaceFixture, props);
	for (let i = 0; i < 4; i++) {
		await frame();
	}
	return result;
}

describe("Workspace in a browser", () => {
	test("tabsets start at the model's sizes", async () => {
		await mount();
		const separator = screen.getByRole("separator", { name: "Resize Files" });
		const total = 800 - separator.getBoundingClientRect().width;
		expect(width("left")).toBeCloseTo(total * 0.3, 0);
		expect(width("right")).toBeCloseTo(total * 0.7, 0);
	});

	test("dragging a separator writes the sizes to the model", async () => {
		const changes: [WorkspaceModel, WorkspaceModelChangeDetails][] = [];
		await mount({
			workspace: {
				onModelChange: (model: WorkspaceModel, details: WorkspaceModelChangeDetails) =>
					changes.push([model, details]),
			},
		});
		const before = width("left");
		await drag(screen.getByRole("separator", { name: "Resize Files" }), 80, 0);
		await frame();
		expect(width("left")).toBeCloseTo(before + 80, 0);
		expect(changes).toHaveLength(1);
		const [model, details] = changes[0];
		expect(details.reason).toBe("resize");
		expect(details.source).not.toBe("programmatic");
		expect(sizes(model)[0]).toBeGreaterThan(30);
	});

	test("dragging a collapsible tabset past its threshold collapses it to its header", async () => {
		const onModelChange = vi.fn();
		await mount({ workspace: { onModelChange } });
		await drag(screen.getByRole("separator", { name: "Resize Files" }), -260, 0);
		for (let i = 0; i < 3; i++) {
			await frame();
		}
		const left = document.querySelector('[data-tabset-id="left"]')!;
		expect(left.hasAttribute("data-tabset-collapsed")).toBe(true);
		expect(onModelChange.mock.lastCall?.[1].reason).toBe("collapse");
		expect(left.getAttribute("data-tab-placement")).toBe("left");
		expect(width("left")).toBeLessThan(80);
	});

	test("the collapse button collapses and restores the tabset's size", async () => {
		await mount();
		const before = width("left");
		const [collapse] = screen.getAllByRole("button", { name: "Collapse tabset" });
		await fireEvent.click(collapse);
		for (let i = 0; i < 3; i++) {
			await frame();
		}
		expect(width("left")).toBeLessThan(80);
		await fireEvent.click(screen.getAllByRole("button", { name: "Collapse tabset" })[0]);
		for (let i = 0; i < 3; i++) {
			await frame();
		}
		expect(width("left")).toBeCloseTo(before, 0);
	});

	test("resizeSplit moves the tabsets", async () => {
		const controller = createWorkspaceController();
		await mount({ workspace: { controller } });
		expect(controller.resizeSplit("main", { left: 50, right: 50 })).toBe(true);
		for (let i = 0; i < 3; i++) {
			await frame();
		}
		expect(width("left")).toBeCloseTo(width("right"), 0);
	});

	test("a maximized tabset fills the workspace", async () => {
		const controller = createWorkspaceController();
		await mount({ workspace: { controller } });
		controller.maximizeTabset("right");
		await frame();
		expect(width("right")).toBeCloseTo(800, 0);
		expect(screen.getByRole("textbox", { name: "Editor draft" })).toBeTruthy();
	});
});
