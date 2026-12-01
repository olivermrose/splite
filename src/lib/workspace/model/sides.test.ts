import { describe, expect, test } from "vite-plus/test";
import { toModelSides } from "./sides";

describe("toModelSides", () => {
	test("left to right layouts are unchanged", () => {
		const target = { region: "left", tabsetId: "a" } as const;
		expect(toModelSides(target, false)).toEqual(target);
	});

	test("right to left layouts swap the left and right edges", () => {
		expect(toModelSides({ region: "left", tabsetId: "a" }, true)).toEqual({
			region: "right",
			tabsetId: "a",
		});
		expect(toModelSides({ region: "right", tabsetId: "a" }, true)).toEqual({
			region: "left",
			tabsetId: "a",
		});
	});

	test("right to left layouts swap the left and right edges of the workspace", () => {
		expect(toModelSides({ edge: "left" }, true)).toEqual({
			edge: "right",
		});
		expect(toModelSides({ edge: "right" }, true)).toEqual({
			edge: "left",
		});
	});

	test("right to left layouts don't change other targets", () => {
		for (const target of [
			{ region: "bottom", tabsetId: "a" },
			{ region: "center", tabsetId: "a" },
			{ region: "top", tabsetId: "a" },
			{ index: 1, tabsetId: "a" },
			{ edge: "bottom" },
			{ edge: "top" },
		] as const) {
			expect(toModelSides(target, true)).toEqual(target);
		}
	});
});
