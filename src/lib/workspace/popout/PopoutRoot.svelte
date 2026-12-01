<script lang="ts">
	import type { Snippet } from "svelte";
	import type { PopoutWindow, PopoutWorkspaceProps } from "./popouts.svelte";

	interface Props {
		render: Snippet<[PopoutWorkspaceProps, PopoutWindow]>;
		props: PopoutWorkspaceProps;
		popout: PopoutWindow;
	}

	let { render, props, popout }: Props = $props();
</script>

{@render render(props, popout)}
