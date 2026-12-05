import { afterEach, expect, test } from "vite-plus/test";
import { positionPreview } from "./preview";

afterEach(() => document.body.replaceChildren());

test.each([1, 2])(
	"keeps the preview's own offset at the pointer inside a container scaled by %d",
	(scale) => {
		const container = document.createElement("div");
		container.style.cssText = `position: fixed; left: 30px; top: 40px; width: 0; height: 0; transform-origin: 0 0; transform: scale(${scale})`;

		const preview = document.createElement("div");
		preview.style.cssText =
			"position: fixed; left: 0; top: 0; width: 100px; height: 20px; translate: -50% -100%";

		container.append(preview);
		document.body.append(container);

		for (const point of [
			{ clientX: 300, clientY: 200 },
			{ clientX: 330, clientY: 240 },
		]) {
			positionPreview(preview, point);

			const rect = preview.getBoundingClientRect();

			expect(rect.left + rect.width / 2).toBeCloseTo(point.clientX);
			expect(rect.bottom).toBeCloseTo(point.clientY);
		}
	},
);
