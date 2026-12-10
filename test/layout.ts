import type { DockTab } from "#lib";

import { createLayout, split, stack } from "#lib";

export function tab(id: string, extra: Partial<DockTab> = {}): DockTab {
	return {
		id,
		title: id[0].toUpperCase() + id.slice(1),
		...extra,
	};
}

export function ide(extra: Record<string, Partial<DockTab>> = {}) {
	const ids = ["files", "search", "main", "readme", "terminal", "problems"];

	return createLayout({
		tabs: ids.map((id) => tab(id, extra[id])),
		root: split(
			"horizontal",
			[
				stack(["files", "search"], { id: "side" }),
				split(
					"vertical",
					[
						stack(["main", "readme"], { id: "editor" }),
						stack(["terminal", "problems"], { id: "panel" }),
					],
					[70, 30],
					"center",
				),
			],
			[25, 75],
			"root",
		),
	});
}
