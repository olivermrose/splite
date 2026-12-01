interface PressEnd {
	active: boolean;
	commit: boolean;
	event: Event | undefined;
}

interface PressGesture {
	/**
	 * How far the pointer moves, in pixels, before the press becomes a gesture.
	 */
	threshold: number;

	/**
	 * Runs on every move once the press is a gesture; `first` the first time.
	 */
	move: (event: PointerEvent, first: boolean) => void;

	/**
	 * Runs on a key other than Escape going down or up during the gesture.
	 */
	key?: (event: KeyboardEvent) => void;

	/**
	 * Runs once the press ends: `commit` for a release, not for Escape,
	 * `pointercancel` or the window losing focus. `active` is whether the press
	 * became a gesture.
	 */
	end: (details: PressEnd) => void;
}

/**
 * Follows a press until it's released or cancelled. While it's a gesture, text
 * selection is off, the cursor the gesture sets is put back after, and the
 * click its release sends is swallowed. Returns a function that cancels it.
 */
export function followPress(down: PointerEvent, el: HTMLElement, gesture: PressGesture) {
	const doc = el.ownerDocument;
	const win = doc.defaultView ?? window;

	const { body, documentElement: html } = doc;

	const userSelect = body.style.userSelect;
	const cursor = html.style.cursor;

	let active = false;
	let ended = false;

	try {
		el.setPointerCapture(down.pointerId);
	} catch {
		// The pointer may already be gone, like after a synthetic press.
	}

	function move(event: PointerEvent) {
		if (event.pointerId !== down.pointerId) {
			return;
		}

		const first = !active;

		if (first) {
			const distance = Math.hypot(event.clientX - down.clientX, event.clientY - down.clientY);

			if (distance < gesture.threshold) {
				return;
			}

			active = true;
			body.style.userSelect = "none";
		}

		gesture.move(event, first);
	}

	function up(event: PointerEvent) {
		if (event.pointerId === down.pointerId) {
			end(true, event);
		}
	}

	function cancel(event: Event) {
		end(false, event);
	}

	function key(event: KeyboardEvent) {
		if (event.key !== "Escape") {
			if (active) {
				gesture.key?.(event);
			}

			return;
		}

		if (active) {
			event.preventDefault();
			event.stopPropagation();
		}

		end(false, event, true);
	}

	function end(commit: boolean, event?: Event, pointerStillDown = false) {
		if (ended) return;
		ended = true;

		doc.removeEventListener("pointermove", move);
		doc.removeEventListener("pointerup", up);
		doc.removeEventListener("pointercancel", cancel);
		doc.removeEventListener("keydown", key, true);
		doc.removeEventListener("keyup", key, true);
		win.removeEventListener("blur", cancel);

		body.style.userSelect = userSelect;
		html.style.cursor = cursor;

		if (active) {
			suppressNextClick(doc, pointerStillDown);
		}

		gesture.end({ active, commit, event });
	}

	doc.addEventListener("pointermove", move);
	doc.addEventListener("pointerup", up);
	doc.addEventListener("pointercancel", cancel);
	doc.addEventListener("keydown", key, true);
	doc.addEventListener("keyup", key, true);
	win.addEventListener("blur", cancel);

	return () => end(false);
}

/**
 * Swallows the click a gesture's release would send, so it doesn't select or
 * press what it ends on. A gesture Escape ended waits for the release first.
 */
function suppressNextClick(doc: Document, afterRelease: boolean) {
	function swallow(event: MouseEvent) {
		event.preventDefault();
		event.stopPropagation();
	}

	function arm() {
		doc.removeEventListener("pointerup", arm, true);
		doc.addEventListener("click", swallow, true);
		setTimeout(() => doc.removeEventListener("click", swallow, true), 0);
	}

	if (afterRelease) {
		doc.addEventListener("pointerup", arm, true);
	} else {
		arm();
	}
}
