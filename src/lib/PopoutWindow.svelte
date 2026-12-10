<script lang="ts">
	import { flushSync, mount, onMount, unmount } from "svelte";

	import type { PopoutWindow } from "./model/index.js";

	import { getDock } from "./dock.svelte.js";
	import DockStack from "./DockStack.svelte";
	import DropIndicator from "./DropIndicator.svelte";
	import { mirrorStyles, windowFeatures } from "./popout.js";
	import PopoutEvents from "./PopoutEvents.svelte";

	interface Props {
		popout: PopoutWindow;
	}

	let { popout }: Props = $props();

	const dock = getDock();
	let root: HTMLDivElement;

	let view = $state<Window | null>(null);

	const label = $derived(dock.stackLabel(popout.stack.id));

	$effect(() => {
		if (view && !view.closed) {
			view.document.title = label;
		}
	});

	onMount(() => {
		const main = root.ownerDocument.defaultView!;
		const popup = main.open("", `${dock.id}-${popout.id}`, windowFeatures(popout.rect));

		if (!popup) {
			queueMicrotask(() => dock.popoutBlocked(popout.id));
			return;
		}

		// Hoisted function declarations below don't see the null check on `popup`.
		const opened = popup;

		const doc = opened.document;
		doc.body.replaceChildren();
		doc.body.style.margin = "0";

		const stopStyles = mirrorStyles(main.document, doc);

		// Svelte listens for delegated events on the root a component mounts in,
		// so an empty component in the popout makes its clicks and keys reach handlers.
		const events = mount(PopoutEvents, { target: doc.body });

		doc.body.append(root);
		view = opened;

		const unregister = dock.registerView(popout.id, opened);

		let closing = false;

		function save() {
			if (closing || opened.closed) {
				return;
			}

			dock.setPopoutRect(popout.id, {
				x: opened.screenX,
				y: opened.screenY,
				width: opened.innerWidth,
				height: opened.innerHeight,
			});
		}

		function hide() {
			if (closing) {
				return;
			}

			closing = true;

			flushSync(() => dock.dock(popout.id, undefined, new Event("pagehide")));
		}

		function closeWithPage() {
			opened.close();
		}

		opened.addEventListener("resize", save);
		opened.addEventListener("pagehide", hide);
		main.addEventListener("pagehide", closeWithPage);

		return () => {
			closing = true;

			opened.removeEventListener("resize", save);
			opened.removeEventListener("pagehide", hide);
			main.removeEventListener("pagehide", closeWithPage);

			unregister();
			stopStyles();
			unmount(events);

			root.remove();
			view = null;

			if (!opened.closed) {
				opened.close();
			}
		};
	});
</script>

<div hidden>
	<div
		class={dock.classes.popout}
		role="presentation"
		data-dock-popout={popout.id}
		data-dock-workspace={dock.id}
		onkeydown={dock.keydown}
		ondragover={dock.dragover}
		ondragleave={dock.dragleave}
		ondrop={dock.dropExternal}
		style:position="fixed"
		style:inset="0"
		style:display="flex"
		bind:this={root}
	>
		<DockStack stack={popout.stack} container={{ type: "popout", id: popout.id }} />
		<DropIndicator view={popout.id} />
	</div>
</div>
