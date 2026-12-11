<script lang="ts">
	// oxlint-disable-next-line import/no-unassigned-import
	import "../../styles/app.css";
	import { onNavigate } from "$app/navigation";

	const { children } = $props();

	onNavigate((navigation) => {
		return new Promise((resolve) => {
			document.startViewTransition(async () => {
				resolve();
				await navigation.complete;
			});
		});
	});
</script>

{@render children()}
