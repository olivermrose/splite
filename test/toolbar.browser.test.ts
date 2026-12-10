import { render, screen } from "@testing-library/svelte";
import { expect, test } from "vite-plus/test";
import { userEvent } from "vite-plus/test/browser";

import ToolbarFixture from "./fixtures/ToolbarFixture.svelte";
import { Harness } from "./harness.svelte";
import { ide } from "./layout";
import { frame } from "./mouse";

function setup(defaults = false) {
	const state = new Harness(ide());

	render(ToolbarFixture, {
		props: {
			get layout() {
				return state.layout;
			},
			set layout(next) {
				state.layout = next;
			},
			defaults,
		},
	});

	return state;
}

test("a toolbar snippet replaces the built-in buttons, and its actions keep focus", async () => {
	const state = setup();
	await frame();

	expect(screen.queryByRole("button", { name: "Maximize Group 2" })).toBeNull();

	await userEvent.click(screen.getByRole("button", { name: "Big Group 2" }));
	await frame();

	expect(state.layout.maximized).toBe("editor");
	expect(document.activeElement).toBe(screen.getByRole("button", { name: "Big Group 2" }));

	await userEvent.keyboard("{Enter}");
	await frame();

	expect(state.layout.maximized).toBeNull();
	expect(document.activeElement).toBe(screen.getByRole("button", { name: "Big Group 2" }));
});

test("the tab menu still opens from a tab and from a custom toolbar button", async () => {
	setup();
	await frame();

	screen.getByRole("tab", { name: "Readme" }).focus();
	await userEvent.keyboard("{Shift>}{F10}{/Shift}");

	expect((await screen.findByRole("menu")).textContent).toContain("Close Readme");

	await userEvent.keyboard("{Escape}");
	await userEvent.click(screen.getByRole("button", { name: "Menu for Group 2" }));

	expect((await screen.findByRole("menu")).textContent).toContain("Close Main");
});

test("rendering defaults keeps the built-in buttons in the same arrow-key toolbar", async () => {
	setup(true);
	await frame();

	const custom = screen.getByRole("button", { name: "Menu for Group 2" });
	const toolbar = custom.closest('[role="toolbar"]')!;

	expect(toolbar.contains(screen.getByRole("button", { name: "Maximize Group 2" }))).toBe(true);

	custom.focus();
	await userEvent.keyboard("{ArrowRight}");

	expect(document.activeElement?.getAttribute("data-action")).toBe("collapse");
});
