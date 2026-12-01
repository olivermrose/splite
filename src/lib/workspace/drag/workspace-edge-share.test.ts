import { describe, expect, test } from "vite-plus/test";
import type { WorkspaceModel } from "../model/index";
import { getWorkspaceEdgeShare } from "./drop-indicator";

const model: WorkspaceModel = {
	root: {
		children: [
			{
				id: "a",
				selectedId: "1",
				size: 40,
				tabs: [{ data: undefined, id: "1" }],
				type: "tabset",
			},
			{
				children: [
					{
						id: "b",
						selectedId: "2",
						size: 50,
						tabs: [{ data: undefined, id: "2" }],
						type: "tabset",
					},
					{
						id: "c",
						selectedId: "3",
						size: 50,
						tabs: [
							{ data: undefined, id: "3" },
							{ data: undefined, id: "4" },
						],
						type: "tabset",
					},
				],
				id: "main",
				orientation: "vertical",
				size: 60,
				type: "split",
			},
		],
		id: "root",
		orientation: "horizontal",
		type: "split",
	},
	version: 1,
};

describe("getWorkspaceEdgeShare", () => {
	test("previews an equal share of a root split in the same direction", () => {
		expect(
			getWorkspaceEdgeShare(model, "right", { tabId: "4", type: "tab" }, false),
		).toBeCloseTo(1 / 3);
	});

	test("previews the space shared after a moved tabset leaves its split", () => {
		expect(
			getWorkspaceEdgeShare(model, "right", { tabsetId: "b", type: "tabset" }, false),
		).toBeCloseTo(1 / 3);
		expect(
			getWorkspaceEdgeShare(model, "bottom", { tabsetId: "a", type: "tabset" }, false),
		).toBeCloseTo(1 / 3);
	});

	test("previews half of the workspace when the root is wrapped in a new split", () => {
		expect(getWorkspaceEdgeShare(model, "top", { tabId: "4", type: "tab" }, false)).toBe(0.5);
	});

	test("previews a drop in a right-to-left layout", () => {
		const rtl: WorkspaceModel = {
			...model,
			root: {
				...model.root,
				children: [
					{
						id: "a",
						size: 50,
						tabs: [{ data: undefined, id: "1" }],
						type: "tabset",
					},
					{
						id: "b",
						size: 50,
						tabs: [{ data: undefined, id: "2" }],
						type: "tabset",
					},
				],
			},
		} as WorkspaceModel;

		expect(getWorkspaceEdgeShare(rtl, "left", { tabsetId: "a", type: "tabset" }, true)).toBe(
			0.5,
		);
	});

	test("estimates the share for drops from other workspaces", () => {
		expect(getWorkspaceEdgeShare(model, "left", undefined, false)).toBeCloseTo(1 / 3);
		expect(getWorkspaceEdgeShare(model, "top", undefined, false)).toBe(0.5);
	});
});
