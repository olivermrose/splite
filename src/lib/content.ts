type MovableParent = Element & { moveBefore?: (node: Node, child: Node | null) => void };

function moveInto(parent: Element, node: Element) {
	if (node.parentNode === parent) {
		return;
	}

	const target = parent as MovableParent;

	// moveBefore keeps iframes loaded, focus and running animations; appendChild resets them.
	if (
		typeof target.moveBefore === "function" &&
		parent.isConnected &&
		node.isConnected &&
		parent.ownerDocument === node.ownerDocument
	) {
		try {
			target.moveBefore(node, null);
			return;
		} catch {}
	}

	parent.appendChild(node);
}

// Content renders once, outside the panels, and its element moves into whichever panel
// shows it, so panels can come and go without remounting it.
export class ContentHost {
	#nodes = new Map<string, HTMLElement>();
	#slots = new Map<string, HTMLElement>();
	#parking: HTMLElement | null = null;

	public parking = (el: HTMLElement) => {
		this.#parking = el;

		for (const id of this.#nodes.keys()) {
			this.#place(id);
		}

		return () => {
			if (this.#parking === el) {
				this.#parking = null;
			}
		};
	};

	public content = (id: string) => (el: HTMLElement) => {
		this.#nodes.set(id, el);
		this.#place(id);

		return () => {
			if (this.#nodes.get(id) === el) {
				this.#nodes.delete(id);
			}
		};
	};

	public slot = (id: string) => (el: HTMLElement) => {
		this.#slots.set(id, el);
		this.#place(id);

		return () => {
			if (this.#slots.get(id) !== el) {
				return;
			}

			this.#slots.delete(id);
			this.park(id);
		};
	};

	public park(id: string) {
		const node = this.#nodes.get(id);

		if (node && this.#parking) {
			moveInto(this.#parking, node);
		}
	}

	public restore() {
		for (const id of this.#nodes.keys()) {
			this.#place(id);
		}
	}

	public element(id: string) {
		return this.#nodes.get(id);
	}

	#place(id: string) {
		const node = this.#nodes.get(id);

		if (!node) {
			return;
		}

		const slot = this.#slots.get(id);

		if (slot) {
			moveInto(slot, node);
		} else if (this.#parking) {
			moveInto(this.#parking, node);
		}
	}
}
