import type { DockTab, DropTarget, WorkspaceLayout } from "#lib";

import { createLayout, findStack, findTab, split, stack, stacks } from "#lib";

export interface DemoTab extends DockTab {
	kind: "explorer" | "file" | "preview" | "terminal";
	path?: string;
}

export const EDITOR = "editor";
export const PREVIEW = "preview-group";

export function fileId(path: string) {
	return `file:${path}`;
}

export function fileTab(path: string): DemoTab {
	return {
		id: fileId(path),
		title: path.split("/").at(-1) ?? path,
		kind: "file",
		path,
	};
}

export function activeFiles(layout: WorkspaceLayout<DemoTab>): string[] {
	const paths: string[] = [];

	for (const { stack: node } of stacks(layout)) {
		const tab = node.active ? layout.tabs[node.active] : undefined;

		if (tab?.kind === "file" && tab.path) {
			paths.push(tab.path);
		}
	}

	return paths;
}

export function placement(layout: WorkspaceLayout<DemoTab>, current: string | null): DropTarget {
	const beside = current ? findTab(layout, fileId(current)) : undefined;

	if (beside) {
		return { type: "stack", stack: beside.stack.id };
	}

	if (findStack(layout, EDITOR)) {
		return { type: "stack", stack: EDITOR };
	}

	if (findStack(layout, PREVIEW)) {
		return { type: "split", node: PREVIEW, side: "left" };
	}

	return {
		type: "split",
		node: layout.root?.id ?? "",
		side: "right",
		size: 0.7,
	};
}

export function demoLayout(open = "README.md"): WorkspaceLayout<DemoTab> {
	const file = fileTab(open);

	return createLayout<DemoTab>({
		tabs: [
			{
				id: "explorer",
				title: "Explorer",
				kind: "explorer",
				closable: false,
				minSize: "160px",
				maxSize: "480px",
				snapPoints: ["240px"],
			},
			file,
			{
				id: "preview",
				title: "Preview",
				kind: "preview",
				closable: false,
			},
			{
				id: "terminal",
				title: "Terminal",
				kind: "terminal",
				closable: false,
				minSize: "96px",
				snapPoints: ["30%"],
			},
		],
		root: split(
			"horizontal",
			[
				stack(["explorer"], { id: "sidebar", title: "Explorer" }),
				split(
					"vertical",
					[
						split(
							"horizontal",
							[
								stack([file.id], { id: EDITOR, title: "Editor" }),
								stack(["preview"], { id: PREVIEW, title: "Preview" }),
							],
							[50, 50],
							"editors",
						),
						stack(["terminal"], { id: "panel", title: "Terminal" }),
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
