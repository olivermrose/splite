import type { DockTab, WorkspaceLayout } from "#lib";

import { createLayout, split, stack } from "#lib";

export interface DemoTab extends DockTab {
	kind: "file" | "search" | "terminal" | "preview" | "note";
	text?: string;
}

export function demoLayout(): WorkspaceLayout<DemoTab> {
	return createLayout<DemoTab>({
		tabs: [
			{
				id: "outline",
				title: "Outline",
				kind: "note",
				text: "Drag a tab by its title. Drop it on another tab bar, the edge of a group, the edge of the workspace, or outside it to float.",
				minSize: "160px",
				maxSize: "480px",
				snapPoints: ["240px"],
			},
			{
				id: "search",
				title: "Search",
				kind: "search",
				minSize: "160px",
				maxSize: "480px",
				snapPoints: ["240px"],
			},
			{
				id: "app",
				title: "App.svelte",
				kind: "file",
				text: "<script>\n\tlet count = $state(0);\n</script>\n\n<button onclick={() => count++}>{count}</button>\n",
			},
			{
				id: "readme",
				title: "README.md",
				kind: "file",
				text: "# Workspace\n\nType here, then move this tab. The text stays.\n",
			},
			{ id: "preview", title: "Preview", kind: "preview", popoutable: true },
			{
				id: "terminal",
				title: "Terminal",
				kind: "terminal",
				minSize: "120px",
				snapPoints: ["30%"],
			},
			{
				id: "problems",
				title: "Problems",
				kind: "note",
				text: "No problems.",
				closable: false,
			},
		],
		root: split(
			"horizontal",
			[
				stack(["outline", "search"], { id: "sidebar", title: "Sidebar" }),
				split(
					"vertical",
					[
						split(
							"horizontal",
							[
								stack(["app", "readme"], { id: "editor", title: "Editor" }),
								stack(["preview"], { id: "preview-group", title: "Preview" }),
							],
							[60, 40],
							"editors",
						),
						stack(["terminal", "problems"], { id: "panel", title: "Panel" }),
					],
					[70, 30],
					"main",
				),
			],
			[22, 78],
			"root",
		),
	});
}
