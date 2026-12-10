<script lang="ts">
	// oxlint-disable-next-line import/no-unassigned-import
	import "./demo.css";
	import { Toolbar, ToolbarButton } from "@ui-sdk/svelte/toolbar";

	import type { WorkspaceLayout } from "#lib";

	import { createWorkspaceController, Workspace } from "#lib";

	import type { DemoTab } from "./workspace.js";

	import Editor from "./Editor.svelte";
	import Explorer from "./Explorer.svelte";
	import { Files } from "./files.svelte.js";
	import Icon from "./Icon.svelte";
	import Preview from "./Preview.svelte";
	import Terminal from "./Terminal.svelte";
	import { activeFiles, demoLayout, fileId, fileTab, placement } from "./workspace.js";

	const files = new Files();
	const controller = createWorkspaceController<DemoTab>();

	let layout = $state.raw<WorkspaceLayout<DemoTab>>(demoLayout());
	let focused = $state<string | null>("README.md");
	let untitled = 0;

	const visible = $derived(activeFiles(layout));
	const current = $derived(focused && visible.includes(focused) ? focused : (visible[0] ?? null));

	function open(path: string) {
		const id = fileId(path);

		if (!layout.tabs[id]) {
			controller.add(fileTab(path), placement(layout, current));
		}
		controller.activate(id);
		focused = path;
	}

	function close(path: string) {
		controller.close(fileId(path));
	}

	function changed(next: WorkspaceLayout<DemoTab>) {
		const before = activeFiles(layout);
		const shown = activeFiles(next).find((path) => !before.includes(path));

		if (shown) {
			focused = shown;
		}
	}

	function newFile() {
		let path: string;

		do {
			untitled++;
			path = `untitled-${untitled}.md`;
		} while (files.has(path));

		files.write(path, `# Untitled ${untitled}\n\n`);
		open(path);
		controller.focusTab(fileId(path));
	}

	function reset() {
		const first = files.has("README.md") ? "README.md" : files.paths[0];
		layout = demoLayout(first);
		focused = first ?? null;
	}

	async function dropped(data: DataTransfer): Promise<DemoTab[] | null> {
		const list = [...data.files];

		if (list.length === 0) {
			return null;
		}

		const paths = await Promise.all(
			list.map(async (file) => {
				files.write(
					file.name,
					file.size < 200_000 ? await file.text() : "File too large to show.",
				);

				return file.name;
			}),
		);

		focused = paths[0];
		return paths.filter((path) => !layout.tabs[fileId(path)]).map(fileTab);
	}
</script>

<svelte:head>
	<title>splite demo</title>
</svelte:head>

<div class="demo">
	<Toolbar class="demo-bar" aria-label="Workspace actions">
		<ToolbarButton class="demo-button" onclick={newFile}>New file</ToolbarButton>
		<ToolbarButton class="demo-button" onclick={() => controller.focusTab("terminal")}>
			Go to terminal
		</ToolbarButton>
		<ToolbarButton class="demo-button" onclick={reset}>Reset layout</ToolbarButton>

		<span class="demo-tip">
			F6 cycles groups · Shift+F10 opens a tab's menu · drop files anywhere
		</span>
	</Toolbar>

	<Workspace
		class="demo-workspace"
		{controller}
		acceptExternal={(data) => data.types.includes("Files")}
		onLayoutChange={changed}
		onExternalDrop={dropped}
		aria-label="Editor workspace"
		bind:layout
	>
		{#snippet content(tab)}
			{#if tab.kind === "explorer"}
				<Explorer {files} {current} onopen={open} />
			{:else if tab.kind === "file" && tab.path}
				{const path = $derived(tab.path)}

				<Editor {files} {path} onfocus={() => (focused = path)} />
			{:else if tab.kind === "preview"}
				<Preview {files} path={current} onopen={open} />
			{:else if tab.kind === "terminal"}
				<Terminal shell={{ files, open, close }} />
			{/if}
		{/snippet}

		{#snippet icon(name)}
			<Icon {name} size={name === "close" ? 14 : 16} />
		{/snippet}

		{#snippet empty()}
			<p class="demo-empty">Every tab is closed. Drop a file here or choose Reset layout.</p>
		{/snippet}
	</Workspace>
</div>
