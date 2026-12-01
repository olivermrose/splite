<script lang="ts">
	import {
		PopoutWindows,
		Workspace,
		type AcceptExternalDrop,
		type createPopoutWindows,
		type WorkspaceController,
	} from "#lib/workspace/index.ts";

	type Popouts = ReturnType<typeof createPopoutWindows>;

	let {
		first,
		second,
		popouts,
		acceptExternalDrop,
	}: {
		first: WorkspaceController;
		second: WorkspaceController;
		popouts?: Popouts;
		acceptExternalDrop?: AcceptExternalDrop;
	} = $props();
</script>

{#snippet content(tab: { title?: string })}
	<p>Content of {tab.title}</p>
{/snippet}

<div style="display: flex; gap: 20px; height: 300px; width: 900px">
	<div style="flex: 1">
		<Workspace
			aria-label="First workspace"
			style="height: 100%"
			controller={first}
			dragGroup="docs"
			disableDragBetweenApps
			{acceptExternalDrop}
			{content}
			defaultModel={{
				version: 1,
				root: {
					type: "tabset",
					id: "a",
					tabs: [
						{ id: "one", title: "One", data: null },
						{ id: "two", title: "Two", data: null },
					],
				},
			}}
		/>
	</div>
	<div style="flex: 1">
		<Workspace
			aria-label="Second workspace"
			style="height: 100%"
			controller={second}
			dragGroup="docs"
			disableDragBetweenApps
			{content}
			defaultModel={{
				version: 1,
				root: {
					type: "tabset",
					id: "b",
					tabs: [{ id: "three", title: "Three", data: null }],
				},
			}}
		/>
	</div>
</div>

{#if popouts}
	<PopoutWindows {popouts}>
		{#snippet children(props)}
			<Workspace
				aria-label="Popout workspace"
				style="height: 100%"
				{...props}
				dragGroup="docs"
				{content}
			/>
		{/snippet}
	</PopoutWindows>
{/if}
