import { render, screen } from "@testing-library/svelte";
import { expect, test } from "vite-plus/test";
import { userEvent } from "vite-plus/test/browser";

import { findTab } from "#lib";

import WorkspaceFixture from "./fixtures/WorkspaceFixture.svelte";
import { Harness } from "./harness.svelte";
import { ide } from "./layout";
import { frame } from "./mouse";

async function until(check: () => boolean, timeout = 2000) {
	const start = performance.now();

	while (!check()) {
		if (performance.now() - start > timeout) {
			throw new Error("timed out");
		}

		// oxlint-disable-next-line no-await-in-loop -- polling must wait between checks
		await new Promise((resolve) => setTimeout(resolve, 20));
	}
}

test("a tab pops out into its own window, keeps its content, works there, and docks back when the window closes", async () => {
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
		},
	});
	await frame();
	const input = screen.getByTestId<HTMLInputElement>("input-terminal");
	input.value = "npm run dev";

	await userEvent.click(screen.getByRole("button", { name: "More actions for Group 3" }));
	await userEvent.click(
		await screen.findByRole("menuitem", { name: "Open Terminal in new window" }),
	);
	await until(() => input.ownerDocument !== document);

	expect(state.layout.popouts).toHaveLength(1);
	expect(findTab(state.layout, "terminal")?.container.type).toBe("popout");
	const popup = input.ownerDocument.defaultView!;
	expect(input.value).toBe("npm run dev");
	expect(state.mounts.terminal).toBe(1);
	expect(popup.document.title).toBe("Group 4");
	expect(popup.document.querySelector("style, link[rel=stylesheet]")).not.toBeNull();
	expect(screen.queryByRole("tab", { name: "Terminal" })).toBeNull();

	const more = popup.document.querySelector<HTMLElement>(
		'[aria-label="More actions for Group 4"]',
	)!;
	expect(more).not.toBeNull();
	more.click();
	await until(
		() =>
			popup.document.querySelector('[role="menu"]') !== null ||
			document.querySelector('[role="menu"]') !== null,
	);

	popup.close();
	await until(() => input.ownerDocument === document);
	expect(state.layout.popouts).toHaveLength(0);
	expect(findTab(state.layout, "terminal")?.container.type).toBe("dock");
	expect(input.value).toBe("npm run dev");
	expect(state.mounts.terminal).toBe(1);
	expect(screen.getByRole("tabpanel", { name: "Terminal" }).contains(input)).toBe(true);
	expect(state.log).toContain("commit:popout");
	expect(state.log).toContain("commit:dock");
});
