import { describe, expect, test } from "vite-plus/test";
import { measureChromeSize } from "./size-limits";

function mockElement(width: number, height: number, scale = 1) {
	return {
		getBoundingClientRect: () => new DOMRect(0, 0, width * scale, height * scale),
		offsetHeight: Math.round(height),
		offsetWidth: Math.round(width),
	} as unknown as HTMLElement;
}

describe("measureChromeSize", () => {
	test("doesn't change as a tabset with fractional sizes is resized", () => {
		expect(measureChromeSize(mockElement(400, 300.2), mockElement(400, 274.7))).toEqual({
			height: 26,
			width: 0,
		});
		expect(measureChromeSize(mockElement(400, 300.8), mockElement(400, 275.3))).toEqual({
			height: 26,
			width: 0,
		});
	});

	test("measures in layout pixels within a scaled ancestor", () => {
		expect(measureChromeSize(mockElement(400, 300, 2), mockElement(370, 270, 2))).toEqual({
			height: 30,
			width: 30,
		});
	});
});
