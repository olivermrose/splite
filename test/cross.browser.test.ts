import { render, screen } from "@testing-library/svelte";
import { describe, expect, test } from "vite-plus/test";
import { center, mouseDown, mouseMove, mouseUp } from "./mouse";
import { findTabsetContainingTab } from "#lib/workspace/model/index.ts";
import { createPopoutWindows } from "#lib/workspace/index.ts";
import { createWorkspaceController } from "#lib/workspace/index.ts";
import TwoWorkspaces from "./fixtures/TwoWorkspaces.svelte";
import WorkspaceFixture from "./fixtures/WorkspaceFixture.svelte";

const frame = () => new Promise((resolve) => requestAnimationFrame(() => resolve(undefined)));
const settle = async (frames = 4) => {
	for (let i = 0; i < frames; i++) {
		await frame();
	}
};
const tab = (name: string) => screen.getByRole("tab", { name: new RegExp(`^${name}`) });

function point(el: Element, fx = 0.5, fy = 0.5) {
	const rect = el.getBoundingClientRect();
	return { x: rect.left + rect.width * fx, y: rect.top + rect.height * fy };
}

describe("between workspaces", () => {
	test("a tab dragged with the mouse moves to another workspace in the same drag group", async () => {
		const first = createWorkspaceController();
		const second = createWorkspaceController();
		render(TwoWorkspaces, { first, second });
		await settle();
		const from = center(tab("Two"));
		const to = point(tab("Three"), 0.9);
		await mouseMove(from.x, from.y);
		await mouseDown();
		await mouseMove(from.x + 10, from.y);
		await mouseMove(to.x, to.y);
		await mouseMove(to.x + 2, to.y);
		await mouseUp();
		await settle();
		expect(findTabsetContainingTab(second.getModel(), "two")?.id).toBe("b");
		expect(findTabsetContainingTab(first.getModel(), "two")).toBeUndefined();
	});

	test("an accepted external drop adds the tab createTab makes", async () => {
		const first = createWorkspaceController();
		const second = createWorkspaceController();
		render(TwoWorkspaces, {
			first,
			second,
			acceptExternalDrop: {
				types: ["text/uri-list"],
				createTab: (data: DataTransfer) => ({
					id: data.getData("text/uri-list"),
					title: "Link",
					data: null,
				}),
			},
		});
		await settle();
		const data = new DataTransfer();
		data.setData("text/uri-list", "https://example.com/a");
		// Outside a real drag the browser keeps effectAllowed at "none"; a file or link drag allows copy.
		Object.defineProperty(data, "effectAllowed", { value: "copy" });
		const at = point(tab("One"), 0.1);
		const fire = (type: string) => {
			const event = new DragEvent(type, {
				bubbles: true,
				cancelable: true,
				clientX: at.x,
				clientY: at.y,
				dataTransfer: data,
			});
			tab("One").dispatchEvent(event);
			return event;
		};
		const over = fire("dragover");
		expect(over.defaultPrevented).toBe(true);
		await frame();
		expect(document.querySelector("[data-drop-indicator]")).toBeTruthy();
		fire("drop");
		await settle();
		expect(findTabsetContainingTab(first.getModel(), "https://example.com/a")?.id).toBe("a");
		expect(document.querySelector("[data-drop-indicator]")).toBeNull();
	});

	test("a popout window shows its own workspace and docks its tabs back when closed", async () => {
		const first = createWorkspaceController();
		const second = createWorkspaceController();
		const popouts = createPopoutWindows({ workspace: first });
		render(TwoWorkspaces, { first, second, popouts });
		await settle();
		const opened = popouts.open(
			{
				version: 1,
				root: { type: "tabset", tabs: [{ id: "four", title: "Four", data: null }] },
			},
			{ screenX: 0, screenY: 0, width: 400, height: 300 },
		);
		expect(opened).toBe(true);
		await settle();
		const [entry] = popouts.entries;
		const popupDoc = entry.popout.window.document;
		expect(popupDoc.querySelector('[data-tab-id="four"]')).toBeTruthy();
		expect(popupDoc.body.textContent).toContain("Content of Four");
		entry.popout.window.dispatchEvent(new PageTransitionEvent("pagehide"));
		await settle();
		expect(popouts.entries).toHaveLength(0);
		expect(findTabsetContainingTab(first.getModel(), "four")?.id).toBe("a");
	});
});

describe("collapsing", () => {
	test("a tabset shows collapsed while a drag passes its threshold, before the model changes", async () => {
		const controller = createWorkspaceController();
		render(WorkspaceFixture, { workspace: { controller } });
		await settle();
		const separator = screen.getByRole("separator", { name: "Resize Files" });
		const from = center(separator);
		await mouseMove(from.x, from.y);
		await mouseDown();
		await mouseMove(from.x - 300, from.y);
		await settle(2);
		const left = document.querySelector('[data-tabset-id="left"]')!;
		expect(left.hasAttribute("data-tabset-collapsed")).toBe(true);
		const root = controller.getModel().root;
		expect(
			root.type === "split" &&
				root.children[0].type === "tabset" &&
				root.children[0].collapsed,
		).toBeFalsy();
		await mouseUp();
		await settle();
		const after = controller.getModel().root;
		expect(
			after.type === "split" &&
				after.children[0].type === "tabset" &&
				after.children[0].collapsed,
		).toBe(true);
	});

	test("a minimum in em holds while dragging", async () => {
		render(WorkspaceFixture, {
			workspace: {
				defaultModel: {
					version: 1,
					root: {
						type: "split",
						orientation: "horizontal",
						children: [
							{
								type: "tabset",
								minWidth: "15em",
								tabs: [{ id: "a", title: "Alpha", data: null }],
							},
							{ type: "tabset", tabs: [{ id: "b", title: "Beta", data: null }] },
						],
					},
				},
			},
		});
		await settle();
		const separator = screen.getByRole("separator", { name: "Resize Alpha" });
		const from = center(separator);
		await mouseMove(from.x, from.y);
		await mouseDown();
		await mouseMove(from.x - 380, from.y);
		await mouseUp();
		await settle();
		const width = tab("Alpha").closest("[data-tabset]")!.getBoundingClientRect().width;
		expect(width).toBeGreaterThanOrEqual(15 * 16 - 1);
	});
});
