import { cleanup } from "@testing-library/svelte";
import { afterEach, beforeEach, vi } from "vite-plus/test";

declare global {
	var __UI_SDK_STRICT__: boolean | undefined;
}

globalThis.__UI_SDK_STRICT__ = true;

HTMLElement.prototype.showPopover = function () {};
HTMLElement.prototype.hidePopover = function () {};

Element.prototype.getAnimations = () => [];
Element.prototype.scrollIntoView = function () {};
Element.prototype.checkVisibility = () => true;
Element.prototype.getClientRects = () => [] as unknown as DOMRectList;

document.elementFromPoint = () => null;
document.elementsFromPoint = () => [];

globalThis.ResizeObserver ??= class {
	observe() {}
	unobserve() {}
	disconnect() {}
};

document.head.append(
	Object.assign(document.createElement("style"), {
		textContent: "[popover] { display: block !important }",
	}),
);

// A warning a test doesn't expect, by spying on it itself, fails the test.
beforeEach(() => {
	vi.spyOn(console, "warn").mockImplementation((...args: unknown[]) => {
		throw new Error(`Unexpected console warning: ${args.map(String).join(" ")}`);
	});
});

afterEach(() => {
	cleanup();
	vi.restoreAllMocks();
});
