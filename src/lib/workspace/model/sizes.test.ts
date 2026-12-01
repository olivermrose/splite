import { describe, expect, test } from "vite-plus/test";
import { parseLength, toPercentage } from "./sizes";

describe("parseLength", () => {
	test.each(["px", "em", "rem", "vh", "vw"])("reads %s lengths", (unit) => {
		expect(parseLength(`50${unit}`)).toEqual({ value: 50, unit });
		expect(parseLength(` 0.5${unit} `)).toEqual({ value: 0.5, unit });
	});

	test.each(["50", "50%", "50 px", "px", "abc"])("leaves out %j", (size) => {
		expect(parseLength(size)).toBeUndefined();
	});
});

describe("toPercentage", () => {
	test("reads numbers and strings without a length unit, clamped to 0..100", () => {
		expect(toPercentage(30)).toBe(30);
		expect(toPercentage("30")).toBe(30);
		expect(toPercentage(" 30% ")).toBe(30);
		expect(toPercentage(150)).toBe(100);
		expect(toPercentage(-5)).toBe(0);
	});

	test.each(["30px", "abc", Number.NaN, Infinity])("leaves out %j", (size) => {
		expect(toPercentage(size)).toBeUndefined();
	});
});
