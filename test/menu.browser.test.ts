import { render, screen } from "@testing-library/svelte";
import { expect, test } from "vite-plus/test";
import { userEvent } from "vite-plus/test/browser";

import WorkspaceFixture from "./fixtures/WorkspaceFixture.svelte";
import { Harness } from "./harness.svelte";
import { ide } from "./layout";
import { frame } from "./mouse";

test("with menu off, tabs have no menu and leave right-click and Shift+F10 to the page", async () => {
	const state = new Harness(ide());

	render(WorkspaceFixture, {
		props: {
			get layout() {
				return state.layout;
			},
			set layout(next) {
				state.layout = next;
			},
			menu: false,
		},
	});
	await frame();

	expect(screen.queryByRole("button", { name: "More actions for Group 2" })).toBeNull();
	expect(screen.getByRole("button", { name: "Maximize Group 2" })).toBeTruthy();

	const tab = screen.getByRole("tab", { name: "Readme" });
	const contextmenu = new MouseEvent("contextmenu", { bubbles: true, cancelable: true });
	tab.dispatchEvent(contextmenu);

	expect(contextmenu.defaultPrevented).toBe(false);

	const keydown = new KeyboardEvent("keydown", {
		key: "F10",
		shiftKey: true,
		bubbles: true,
		cancelable: true,
	});

	tab.dispatchEvent(keydown);

	expect(keydown.defaultPrevented).toBe(false);

	tab.focus();
	await userEvent.keyboard("{Shift>}{F10}{/Shift}");
	await frame();

	expect(screen.queryByRole("menu")).toBeNull();
});
