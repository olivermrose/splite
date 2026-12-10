<script lang="ts">
	// oxlint-disable-next-line import/no-unassigned-import
	import "./demo.css";
	import { Toolbar, ToolbarButton } from "@ui-sdk/svelte/toolbar";
	import { onMount } from "svelte";

	import type { WorkspaceLayout } from "#lib";

	import { createWorkspaceController, Workspace } from "#lib";

	import type { DemoTab } from "./demo.js";

	import { demoLayout } from "./demo.js";
	import DemoContent from "./DemoContent.svelte";

	const KEY = "splite-demo-layout";

	const controller = createWorkspaceController<DemoTab>();
	let files = 0;

	let layout = $state.raw<WorkspaceLayout<DemoTab>>(demoLayout());

	onMount(() => {
		const saved = localStorage.getItem(KEY);

		if (!saved) {
			return;
		}
		try {
			layout = { ...JSON.parse(saved), popouts: [] };
		} catch {
			localStorage.removeItem(KEY);
		}
	});

	function save(next: WorkspaceLayout<DemoTab>) {
		localStorage.setItem(KEY, JSON.stringify(next));
	}

	function newFile() {
		files++;

		const id = `untitled-${files}-${Date.now()}`;

		controller.add(
			{ id, title: `Untitled-${files}`, kind: "file", text: "" },
			{ type: "stack", stack: "editor" },
		);

		controller.focusTab(id);
	}

	function reset() {
		layout = demoLayout();
		localStorage.removeItem(KEY);
	}

	async function dropped(data: DataTransfer): Promise<DemoTab[] | null> {
		const list = [...data.files];

		if (list.length === 0) {
			return null;
		}

		return Promise.all(
			list.map(async (file) => ({
				id: `file-${file.name}-${file.lastModified}`,
				title: file.name,
				kind: "file" as const,
				text: file.size < 200_000 ? await file.text() : "File too large to show.",
			})),
		);
	}
</script>

<svelte:head>
	<title>Workspace</title>
</svelte:head>

<div class="demo">
	<Toolbar class="demo-bar" aria-label="Workspace actions">
		<ToolbarButton class="demo-button" onclick={newFile}>New file</ToolbarButton>
		<ToolbarButton class="demo-button" onclick={() => controller.focusTab("terminal")}
			>Go to terminal</ToolbarButton
		>
		<ToolbarButton class="demo-button" onclick={reset}>Reset layout</ToolbarButton>
		<span class="demo-tip"
			>F6 cycles groups · Shift+F10 opens a tab's menu · drop files anywhere</span
		>
	</Toolbar>
	<Workspace
		class="demo-workspace"
		aria-label="Editor workspace"
		bind:layout
		{controller}
		onLayoutCommit={save}
		onExternalDrop={dropped}
		acceptExternal={(data) => data.types.includes("Files")}
	>
		{#snippet content(tab)}
			<DemoContent {tab} />
		{/snippet}
		{#snippet empty()}
			<p class="demo-empty">Every tab is closed. Drop a file here or choose Reset layout.</p>
		{/snippet}
	</Workspace>
</div>
