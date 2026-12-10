import { cleanup } from "@testing-library/svelte";
import { afterEach } from "vite-plus/test";

declare global {
	// oxlint-disable-next-line no-underscore-dangle
	var __UI_SDK_STRICT__: boolean | undefined;
}

// oxlint-disable-next-line no-underscore-dangle
globalThis.__UI_SDK_STRICT__ = true;

document.documentElement.style.margin = "0";
document.body.style.margin = "0";

afterEach(cleanup);
