<script lang="ts">
	import {
		getParentTab,
		getParentTabset,
		getParentTabState,
		getParentWorkspace,
	} from "#lib/workspace/context.svelte.ts";

	interface Props {
		onProbe: (probe: Record<string, unknown>) => void;
	}

	const { onProbe }: Props = $props();

	const probe = {
		workspace: getParentWorkspace(),
		tabset: getParentTabset(),
		tab: getParentTab(),
		tabState: getParentTabState(),
	};

	// svelte-ignore state_referenced_locally
	onProbe(probe);
</script>
