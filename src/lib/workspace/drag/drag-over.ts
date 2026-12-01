/**
 * `dragleave` also fires as a drag moves between elements, so a drag counts as
 * gone once it stays away this long.
 */
const LEAVE_DELAY = 100;

interface DragOverHandlers {
	/**
	 * Runs on `dragenter` and `dragover`, and returns whether it took the drag.
	 */
	over: (event: DragEvent) => boolean;
	drop: (event: DragEvent) => void;

	/**
	 * Runs once a drag it took has left for a moment, and on cleanup.
	 */
	leave: () => void;

	/**
	 * Decides which drags' leaving counts; defaults to all of them.
	 */
	takes?: (event: DragEvent) => boolean;
}

/**
 * Listens for drags with the browser's drag and drop over a document. Returns a
 * cleanup function.
 */
export function watchDragOver(doc: Document, handlers: DragOverHandlers) {
	let leaveTimer: ReturnType<typeof setTimeout> | undefined;

	function over(event: DragEvent) {
		if (handlers.over(event)) {
			clearTimeout(leaveTimer);
		}
	}

	function leave(event: DragEvent) {
		if (handlers.takes && !handlers.takes(event)) {
			return;
		}

		clearTimeout(leaveTimer);
		leaveTimer = setTimeout(handlers.leave, LEAVE_DELAY);
	}

	function drop(event: DragEvent) {
		clearTimeout(leaveTimer);
		handlers.drop(event);
	}

	doc.addEventListener("dragenter", over);
	doc.addEventListener("dragover", over);
	doc.addEventListener("dragleave", leave);
	doc.addEventListener("drop", drop);

	return () => {
		clearTimeout(leaveTimer);
		handlers.leave();

		doc.removeEventListener("dragenter", over);
		doc.removeEventListener("dragover", over);
		doc.removeEventListener("dragleave", leave);
		doc.removeEventListener("drop", drop);
	};
}
