<script lang="ts">
	import { getAllContexts, mount, unmount, type Snippet } from "svelte";
	import PopoutRoot from "./PopoutRoot.svelte";
	import type { PopoutWindow, PopoutWindows, PopoutWorkspaceProps } from "./popouts.svelte";

	interface Props {
		popouts: PopoutWindows;

		/**
		 * Each popout's workspace. Spread the props on a `Workspace`, with the
		 * main one's `dragGroup` so tabs can move between them.
		 */
		children: Snippet<[PopoutWorkspaceProps, PopoutWindow]>;
	}

	let { popouts, children }: Props = $props();

	// Each popout is its own Svelte root in its window, since events delegate to the root they mount in.
	const contexts = getAllContexts();
	const mounted = new Map<string, Record<string, unknown>>();

	$effect(() => {
		const ids = new Set(popouts.entries.map((entry) => entry.popout.id));

		for (const [id, app] of mounted) {
			if (ids.has(id)) {
				continue;
			}

			void unmount(app);
			mounted.delete(id);
		}

		for (const entry of popouts.entries) {
			if (mounted.has(entry.popout.id)) {
				continue;
			}

			mounted.set(
				entry.popout.id,
				mount(PopoutRoot, {
					target: entry.popout.container,
					props: { render: children, props: entry.props, popout: entry.popout },
					context: new Map(contexts),
				}),
			);
		}
	});

	$effect(() => {
		function hide() {
			popouts.destroy();
		}

		window.addEventListener("pagehide", hide);

		return () => {
			window.removeEventListener("pagehide", hide);

			for (const app of mounted.values()) {
				void unmount(app);
			}

			mounted.clear();
			popouts.destroy();
		};
	});
</script>
