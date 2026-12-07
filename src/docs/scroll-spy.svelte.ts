import { on } from "svelte/events";

export class ScrollSpy {
	public current = $state<string>();

	public constructor(ids: () => readonly string[], line = 0.25) {
		$effect(() => {
			const headings = ids()
				.map((id) => document.getElementById(id))
				.filter((element) => element !== null);

			let frame = 0;

			const update = () => {
				frame = 0;

				const root = document.documentElement;
				const threshold = innerHeight * line;

				let current: string | undefined;

				for (const heading of headings) {
					if (heading.getBoundingClientRect().top > threshold) {
						break;
					}

					current = heading.id;
				}

				// Headings near the end of a page may never reach the line, so the
				// bottom of the page belongs to the last one.
				if (scrollY > 0 && innerHeight + scrollY >= root.scrollHeight - 1) {
					current = headings.at(-1)?.id ?? current;
				}

				this.current = current;
			};

			const schedule = () => {
				if (frame === 0) {
					frame = requestAnimationFrame(update);
				}
			};

			update();

			const offScroll = on(window, "scroll", schedule, { passive: true });
			const offResize = on(window, "resize", schedule);

			return () => {
				cancelAnimationFrame(frame);

				offScroll();
				offResize();
			};
		});
	}
}
