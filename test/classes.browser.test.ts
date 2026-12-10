import { render, screen } from "@testing-library/svelte";
import { expect, test } from "vite-plus/test";
import { userEvent } from "vite-plus/test/browser";

import type { WorkspaceClasses } from "#lib";

import { findTab } from "#lib";

import WorkspaceFixture from "./fixtures/WorkspaceFixture.svelte";
import { Harness } from "./harness.svelte";
import { ide } from "./layout";
import { frame } from "./mouse";

function setup(classes: WorkspaceClasses) {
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
			log: state.log,
			classes,
		},
	});

	return state;
}

function stackEl(id: string) {
	return document.querySelector<HTMLElement>(`[data-dock-stack="${id}"]`)!;
}

test("classes go on the elements the workspace renders, which keep their own attributes", async () => {
	const state = setup({
		stack: "group",
		header: ["header", { "header-on": true }],
		tab: "tab",
		tabClose: "close",
		action: "action",
		body: "body",
		panel: "panel",
		split: "split",
		splitHandle: "handle",
	});

	await frame();

	const side = stackEl("side");
	const tab = screen.getByRole("tab", { name: "Files" });

	expect(side.className).toBe("group");
	expect(side.querySelector("[data-dock-header]")!.className).toBe("header header-on");
	expect(tab.className).toBe("tab");
	expect(tab.dataset.dockTab).toBe("files");
	expect(tab.style.touchAction).toBe("none");
	expect(side.querySelector('[data-action="more"]')!.className).toBe("action");
	expect(side.querySelector("[data-dock-body]")!.className).toBe("body");
	expect(screen.getByRole("tabpanel", { name: "Files" }).className).toBe("panel");
	expect(screen.getAllByRole("separator")[0].className).toBe("handle");
	expect(document.querySelectorAll(".split").length).toBeGreaterThan(0);

	await userEvent.click(tab.querySelector<HTMLElement>(".close")!);

	expect(findTab(state.layout, "files")).toBeUndefined();
});
