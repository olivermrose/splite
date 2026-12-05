import { createSubscriber } from "svelte/reactivity";
import {
	measureTabListFreeSpace,
	measureTabListOverflow,
	scrollTabIntoView,
	type TabListOverflowState,
} from "./measure";
import { createTabListStore } from "./store";

export interface TabListOverflowOptions {
	includePartiallyVisible?: boolean;
}

/**
 * Each tab list's free space and the tabs it hides, measured as the page lays
 * it out.
 */
export class TabLists {
	public readonly freeSpace = createTabListStore<number>();
	public readonly overflow = createTabListStore<TabListOverflowState>();

	public overflowOf(
		tabsetId: string,
		{ includePartiallyVisible = false }: TabListOverflowOptions = {},
	) {
		const value = this.overflow.get(tabsetId);

		return value && (includePartiallyVisible ? value.hiddenOrClipped : value.hidden);
	}

	/**
	 * Calls `listener` when the list of hidden tabs changes, not on every
	 * measurement.
	 */
	public subscribeToOverflow(
		tabsetId: string,
		listener: (value: string[] | undefined) => void,
		options?: TabListOverflowOptions,
	) {
		let last = this.overflowOf(tabsetId, options);

		return this.overflow.subscribe(tabsetId, () => {
			const next = this.overflowOf(tabsetId, options);
			if (next === last) return;

			last = next;
			listener(next);
		});
	}

	/**
	 * Reactive readers for one tabset, for `getTabListOverflow()` and
	 * `getTabListFreeSpace()`.
	 */
	public reader(tabsetId: () => string) {
		const subscribeFree = createSubscriber((update) =>
			this.freeSpace.subscribe(tabsetId(), update),
		);

		const subscribeOverflow = createSubscriber((update) =>
			this.overflow.subscribe(tabsetId(), update),
		);

		return {
			freeSpace: () => {
				subscribeFree();
				return this.freeSpace.get(tabsetId());
			},
			overflow: (options?: TabListOverflowOptions) => {
				subscribeOverflow();
				return this.overflowOf(tabsetId(), options) ?? [];
			},
		};
	}

	/**
	 * Measures a tab list whenever it, its header or their children change
	 * size, or it scrolls: marks which ends overflow, and records the free
	 * space and the hidden tabs. Returns a function that scrolls the selected
	 * tab into view, and the cleanup.
	 */
	public observe(tabsetId: string, list: HTMLElement, header: HTMLElement) {
		function vertical() {
			return list.dataset.orientation === "vertical";
		}

		const release = [this.freeSpace.retain(tabsetId), this.overflow.retain(tabsetId)];

		let pendingScroll = true;
		let overflow: TabListOverflowState | undefined;

		const update = () => {
			if (pendingScroll) {
				const selected = list.querySelector<HTMLElement>("[data-tab-selected]");
				const size = vertical() ? list.clientHeight : list.clientWidth;

				if (!selected || size > 0) {
					if (selected) {
						scrollTabIntoView(list, selected);
					}

					pendingScroll = false;
				}
			}

			const offset = Math.abs(vertical() ? list.scrollTop : list.scrollLeft);
			const extra = vertical()
				? list.scrollHeight - list.clientHeight
				: list.scrollWidth - list.clientWidth;

			if (list.hasAttribute("data-overflow-start") !== offset > 1) {
				list.toggleAttribute("data-overflow-start", offset > 1);
			}

			if (list.hasAttribute("data-overflow-end") !== extra - offset > 1) {
				list.toggleAttribute("data-overflow-end", extra - offset > 1);
			}

			const nextOverflow = measureTabListOverflow(list, overflow);
			if (nextOverflow !== overflow) {
				overflow = nextOverflow;
				this.overflow.set(tabsetId, overflow);
			}

			const free = measureTabListFreeSpace(list);
			if (this.freeSpace.get(tabsetId) !== free) {
				list.style.setProperty("--tab-list-free-space", `${free}px`);
				this.freeSpace.set(tabsetId, free);
			}
		};

		const win = list.ownerDocument.defaultView ?? window;
		const resize = new win.ResizeObserver(update);

		function watch() {
			resize.disconnect();

			for (const el of [list, header, ...list.children, ...header.children]) {
				resize.observe(el);
			}
		}

		const mutations = new win.MutationObserver(() => {
			watch();
			update();
		});

		watch();

		mutations.observe(list, { childList: true });
		mutations.observe(header, { childList: true });

		list.addEventListener("scroll", update, { passive: true });
		update();

		return {
			scrollSelectedIntoView: () => {
				pendingScroll = true;
				update();
			},
			stop: () => {
				resize.disconnect();
				mutations.disconnect();

				list.removeEventListener("scroll", update);

				for (const done of release) {
					done();
				}
			},
		};
	}
}
