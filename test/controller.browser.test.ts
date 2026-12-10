import { render } from "@testing-library/svelte";
import { expect, test } from "vite-plus/test";

import type { WorkspaceLayout } from "#lib";

import { createWorkspaceController, findStack, findTab } from "#lib";

import WorkspaceFixture from "./fixtures/WorkspaceFixture.svelte";
import { Harness } from "./harness.svelte";
import { ide } from "./layout";
import { frame } from "./mouse";

async function setup(layout: WorkspaceLayout = ide()) {
	const state = new Harness(layout);
	const controller = createWorkspaceController();

	render(WorkspaceFixture, {
		props: {
			get layout() {
				return state.layout;
			},
			set layout(next) {
				state.layout = next;
			},
			log: state.log,
			controller,
		},
	});
	await frame();

	return { state, controller };
}

test("a controller does nothing until a workspace connects it", () => {
	const controller = createWorkspaceController();

	expect(controller.closeOthers("main")).toBe(false);
	expect(controller.canDetach({ type: "tab", id: "main" }, "float")).toBe(false);
});

test("closeOthers closes the group's other tabs that are closable", async () => {
	const { state, controller } = await setup(ide({ problems: { closable: false } }));

	expect(controller.closeOthers("main")).toBe(true);
	expect(findStack(state.layout, "editor")?.stack.tabs).toEqual(["main"]);
	expect(state.log).toContain("commit:close");

	expect(controller.closeOthers("terminal")).toBe(false);
	expect(findStack(state.layout, "panel")?.stack.tabs).toEqual(["terminal", "problems"]);
});

test("moveBy reorders a tab without taking focus", async () => {
	const { state, controller } = await setup();
	const before = document.activeElement;

	expect(controller.moveBy("main", 1)).toBe(true);
	await frame();

	expect(findStack(state.layout, "editor")?.stack.tabs).toEqual(["readme", "main"]);
	expect(document.activeElement).toBe(before);
});

test("floatStack floats a whole group", async () => {
	const { state, controller } = await setup();

	expect(controller.floatStack("panel")).toBe(true);
	await frame();

	expect(findTab(state.layout, "terminal")?.container.type).toBe("floating");
	expect(findTab(state.layout, "problems")?.container.type).toBe("floating");
});

test("canDetach follows the tabs' floatable and popoutable flags", async () => {
	const { controller } = await setup(ide({ readme: { floatable: false } }));

	expect(controller.canDetach({ type: "tab", id: "main" }, "float")).toBe(true);
	expect(controller.canDetach({ type: "tab", id: "readme" }, "float")).toBe(false);
	expect(controller.canDetach({ type: "stack", id: "editor" }, "float")).toBe(false);
	expect(controller.canDetach({ type: "stack", id: "editor" }, "popout")).toBe(true);
	expect(controller.canDetach({ type: "stack", id: "missing" }, "popout")).toBe(false);
});
