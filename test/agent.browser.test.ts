import { render, screen } from "@testing-library/svelte";
import { createAgent } from "@ui-sdk/svelte/agent";
import { expect, test } from "vite-plus/test";

import { findStack, findTab } from "#lib";

import WorkspaceFixture from "./fixtures/WorkspaceFixture.svelte";
import { Harness } from "./harness.svelte";
import { ide } from "./layout";
import { frame } from "./mouse";

const agent = createAgent();

function setup() {
	const state = new Harness(ide());

	render(WorkspaceFixture, {
		props: {
			get layout() {
				return state.layout;
			},
			set layout(next) {
				state.layout = next;
			},
			log: state.log,
		},
	});

	return state;
}

test("an agent can find every group's controls and rearrange the workspace", async () => {
	const state = setup();
	await frame();

	const components = agent
		.snapshot()
		.filter(
			(entry) => !entry.offPage && entry.component !== "more" && entry.component !== "closed",
		);

	for (const entry of components) {
		expect(entry.label, `${entry.component} ${entry.ref} has no name`).toBeTruthy();
	}

	const labels = components.map((entry) => entry.label);

	for (const label of [
		"Group 1",
		"Group 2",
		"Group 3",
		"Resize Group 1",
		"Collapse Group 3",
		"Maximize Group 2",
		"More actions for Group 3",
	]) {
		expect(labels, `${label} is missing from the snapshot`).toContain(label);
	}

	const result = await agent.act({
		steps: [
			{ ref: "Group 2", action: "setValue", args: ["Readme"] },
			{ ref: "Collapse Group 3", action: "setPressed", args: [true] },
			{ ref: "More actions for Group 1", action: "press", args: ["Float Files"] },
		],
	});

	expect(result.ok, result.error?.message).toBe(true);

	await frame();

	expect(findStack(state.layout, "editor")?.stack.active).toBe("readme");
	expect(findStack(state.layout, "panel")?.stack.collapsed).toBe(true);
	expect(findTab(state.layout, "files")?.container.type).toBe("floating");
	expect(state.log).toContain("commit:float");

	const floating = agent.snapshot().find((entry) => entry.component === "dock-floating");
	expect(floating?.label).toBe("Floating windows");

	const key = state.layout.floating[0].id;
	const moved = await agent.act({
		steps: [
			{
				ref: "Floating windows",
				action: "resizeTo",
				args: [key, { x: 40, y: 40, width: 320, height: 240 }],
			},
		],
	});

	expect(moved.ok, moved.error?.message).toBe(true);

	await frame();

	expect(state.layout.floating[0].rect).toEqual({ x: 40, y: 40, width: 320, height: 240 });

	const maximize = await agent.act({
		steps: [{ ref: "Maximize Group 2", action: "setPressed", args: [true] }],
	});

	expect(maximize.ok, maximize.error?.message).toBe(true);

	await frame();

	expect(state.layout.maximized).toBe("editor");
	expect(screen.getAllByRole("tablist").map((list) => list.getAttribute("aria-label"))).toContain(
		"Group 2",
	);
});
