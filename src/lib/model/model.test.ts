import { describe, expect, test } from "vite-plus/test";

import type { DockTab, LayoutNode, WorkspaceLayout } from "./index.js";

import {
	activateTab,
	addTab,
	bodyZone,
	closeTab,
	createLayout,
	dockWindow,
	findStack,
	findTab,
	insertIndex,
	moveStack,
	moveTab,
	moveTabBy,
	normalize,
	setCollapsed,
	setMaximized,
	setSizes,
	setWindowRect,
	snapLayout,
	split,
	stack,
	tabLocations,
	toPixels,
} from "./index.js";

function tab(id: string): DockTab {
	return { id, title: id.toUpperCase() };
}

function base() {
	return createLayout({
		tabs: ["a", "b", "c", "d", "e"].map(tab),
		root: split(
			"horizontal",
			[stack(["a", "b"], { id: "left" }), stack(["c", "d", "e"], { id: "right" })],
			[30, 70],
			"root",
		),
	});
}

function shape(node: LayoutNode | null): unknown {
	if (!node) {
		return null;
	}

	if (node.type === "stack") {
		return node.tabs.join("");
	}

	return {
		[node.orientation[0]]: node.children.map(shape),
	};
}

function sum(sizes: number[]) {
	return sizes.reduce((a, b) => a + b, 0);
}

describe("createLayout", () => {
	test("gives every node an id and keeps the sizes", () => {
		const layout = createLayout({
			tabs: [tab("a"), tab("b")],
			root: split("vertical", [stack(["a"]), stack(["b"])], [25, 75]),
		});

		expect(layout.root).toMatchObject({ id: "split-1", sizes: [25, 75] });
		expect(shape(layout.root)).toEqual({ v: ["a", "b"] });
		expect(findTab(layout, "b")?.stack.id).toBe("stack-2");
	});

	test("drops tabs no stack shows and stacks that show nothing", () => {
		const layout = createLayout({
			tabs: [tab("a"), tab("z")],
			root: split("horizontal", [stack(["a", "missing"]), stack([])]),
		});

		expect(shape(layout.root)).toBe("a");
		expect(Object.keys(layout.tabs)).toEqual(["a"]);
	});
});

describe("moveTab", () => {
	test("reorders inside a stack, counting the index before the move", () => {
		const layout = moveTab(base(), "c", {
			type: "stack",
			stack: "right",
			index: 3,
		});

		expect(findStack(layout, "right")?.stack).toMatchObject({
			tabs: ["d", "e", "c"],
			active: "c",
		});

		const back = moveTab(layout, "c", {
			type: "stack",
			stack: "right",
			index: 0,
		});

		expect(findStack(back, "right")?.stack.tabs).toEqual(["c", "d", "e"]);
	});

	test("dropping a tab where it already is only selects it", () => {
		const layout = base();
		const next = moveTab(layout, "a", {
			type: "stack",
			stack: "left",
			index: 1,
		});

		expect(next).toBe(layout);
	});

	test("moves a tab into another stack and selects it there", () => {
		const layout = moveTab(base(), "d", {
			type: "stack",
			stack: "left",
			index: 1,
		});

		expect(findStack(layout, "left")?.stack).toMatchObject({
			tabs: ["a", "d", "b"],
			active: "d",
		});
		expect(findStack(layout, "right")?.stack).toMatchObject({ tabs: ["c", "e"] });
	});

	test("the stack it leaves selects the tab after it, or before it at the end", () => {
		let layout = activateTab(base(), "d");
		layout = moveTab(layout, "d", { type: "stack", stack: "left" });

		expect(findStack(layout, "right")?.stack.active).toBe("e");

		layout = activateTab(layout, "e");
		layout = moveTab(layout, "e", { type: "stack", stack: "left" });

		expect(findStack(layout, "right")?.stack.active).toBe("c");
	});

	test("splitting across the split's direction wraps the stack in a new split", () => {
		const layout = moveTab(base(), "e", {
			type: "split",
			node: "right",
			side: "bottom",
		});

		expect(shape(layout.root)).toEqual({ h: ["ab", { v: ["cd", "e"] }] });
		expect(layout.root?.type === "split" && layout.root.sizes).toEqual([30, 70]);
	});

	test("splitting along the split's direction adds a sibling that takes half", () => {
		const layout = moveTab(base(), "e", {
			type: "split",
			node: "right",
			side: "left",
		});

		expect(shape(layout.root)).toEqual({ h: ["ab", "e", "cd"] });

		const sizes = layout.root?.type === "split" ? layout.root.sizes : [];

		expect(sizes.map(Math.round)).toEqual([30, 35, 35]);
	});

	test("a workspace edge flattens into the root split", () => {
		const layout = moveTab(base(), "a", {
			type: "split",
			node: "root",
			side: "right",
			size: 0.25,
		});

		expect(shape(layout.root)).toEqual({ h: ["b", "cde", "a"] });

		const sizes = layout.root?.type === "split" ? layout.root.sizes : [];

		expect(sum(sizes)).toBeCloseTo(100);
		expect(sizes[2]).toBeCloseTo(25);
	});

	test("the last tab of a stack moves the stack and keeps its id", () => {
		let layout = moveTab(base(), "a", { type: "stack", stack: "right" });
		layout = moveTab(layout, "b", { type: "split", node: "right", side: "top" });

		expect(shape(layout.root)).toEqual({ v: ["b", "cdea"] });
		expect(findTab(layout, "b")?.stack.id).toBe("left");
	});

	test("splitting a stack with its own only tab changes nothing", () => {
		const layout = moveTab(base(), "a", {
			type: "stack",
			stack: "right",
		});

		expect(
			moveTab(layout, "b", {
				type: "split",
				node: "left",
				side: "left",
			}),
		).toBe(layout);
	});

	test("floats a tab and docks it back", () => {
		const rect = {
			x: 10,
			y: 20,
			width: 300,
			height: 200,
		};

		let layout = moveTab(base(), "c", { type: "float", rect });

		expect(layout.floating).toEqual([
			{
				id: "float-1",
				rect,
				stack: expect.objectContaining({ tabs: ["c"] }),
			},
		]);

		layout = dockWindow(layout, "float-1", {
			type: "stack",
			stack: "left",
			index: 0,
		});

		expect(layout.floating).toEqual([]);
		expect(findStack(layout, "left")?.stack.tabs).toEqual(["c", "a", "b"]);
	});

	test("pops a tab out and docks it at the right edge by default", () => {
		let layout = moveTab(base(), "c", { type: "popout" });

		expect(layout.popouts).toHaveLength(1);

		layout = dockWindow(layout, layout.popouts[0].id);

		expect(layout.popouts).toEqual([]);
		expect(shape(layout.root)).toEqual({ h: ["ab", "de", "c"] });
	});
});

describe("closeTab", () => {
	test("removes the tab and its data, and selects a neighbour", () => {
		const layout = closeTab(activateTab(base(), "d"), "d");

		expect(findStack(layout, "right")?.stack).toMatchObject({ tabs: ["c", "e"], active: "e" });
		expect(layout.tabs.d).toBeUndefined();
	});

	test("closing a stack's last tab hands its space to the split", () => {
		let layout = closeTab(base(), "a");
		layout = closeTab(layout, "b");

		expect(shape(layout.root)).toBe("cde");
		expect(layout.root?.id).toBe("right");
	});

	test("closing everything empties the workspace", () => {
		let layout: WorkspaceLayout = base();

		for (const id of ["a", "b", "c", "d", "e"]) {
			layout = closeTab(layout, id);
		}

		expect(layout.root).toBeNull();
		expect(layout.tabs).toEqual({});
	});
});

describe("addTab", () => {
	test("adds to the first stack by default", () => {
		const layout = addTab(base(), tab("f"));

		expect(findStack(layout, "left")?.stack).toMatchObject({
			tabs: ["a", "b", "f"],
			active: "f",
		});
	});

	test("starts an empty workspace with one stack", () => {
		const layout = addTab(createLayout({ tabs: [] }), tab("f"));

		expect(shape(layout.root)).toBe("f");
	});

	test("adding a tab that exists selects it", () => {
		const layout = addTab(base(), tab("a"));

		expect(findStack(layout, "left")?.stack.active).toBe("a");
	});
});

describe("stacks", () => {
	test("moves a whole stack beside another", () => {
		const layout = moveStack(base(), "left", { type: "split", node: "right", side: "bottom" });

		expect(shape(layout.root)).toEqual({ v: ["cde", "ab"] });
	});

	test("merges a stack into another", () => {
		const layout = moveStack(base(), "left", { type: "stack", stack: "right", index: 1 });

		expect(shape(layout.root)).toBe("cabde");
		expect(findStack(layout, "right")?.stack.active).toBe("a");
	});

	test("only a stack inside a split collapses, and a collapsed stack left alone opens", () => {
		let layout = setCollapsed(base(), "left", true);

		expect(findStack(layout, "left")?.stack.collapsed).toBe(true);

		layout = closeTab(closeTab(layout, "c"), "d");
		layout = closeTab(layout, "e");

		expect(layout.root).toMatchObject({ id: "left", collapsed: false });
		expect(setCollapsed(layout, "left", true)).toBe(layout);
	});

	test("maximizes a docked stack and forgets it when the stack goes", () => {
		let layout = setMaximized(base(), "right");

		expect(layout.maximized).toBe("right");

		layout = moveStack(layout, "right", {
			type: "float",
			rect: {
				x: 0,
				y: 0,
				width: 10,
				height: 10,
			},
		});

		expect(layout.maximized).toBeNull();
	});

	test("moves a tab one place at a time", () => {
		let layout = moveTabBy(base(), "c", 1);

		expect(findStack(layout, "right")?.stack.tabs).toEqual(["d", "c", "e"]);

		layout = moveTabBy(layout, "c", 5);

		expect(findStack(layout, "right")?.stack.tabs).toEqual(["d", "e", "c"]);
		expect(moveTabBy(layout, "c", 1)).toBe(layout);
	});
});

// DockContext.change skips a change only when the next layout is the same object. A new object
// with the same content calls onLayoutChange for a change that did not occur.
describe("updates that change nothing", () => {
	const rect = { x: 10, y: 20, width: 300, height: 200 };

	function floated() {
		return moveStack(base(), "left", { type: "float", rect });
	}

	test("setSizes changes the split when the sizes are new", () => {
		const layout = base();
		const next = setSizes(layout, "root", [40, 60]);

		expect(next).not.toBe(layout);
		expect(next.root?.type === "split" && next.root.sizes).toEqual([40, 60]);
	});

	test("setSizes returns the same layout when the sizes do not change", () => {
		const layout = base();

		expect(setSizes(layout, "root", [30, 70])).toBe(layout);
	});

	test("setSizes returns the same layout for an unknown split", () => {
		const layout = base();

		expect(setSizes(layout, "missing", [40, 60])).toBe(layout);
	});

	test("setSizes returns the same layout when the number of sizes is wrong", () => {
		const layout = base();

		expect(setSizes(layout, "root", [20, 30, 50])).toBe(layout);
	});

	test("setWindowRect moves the window when the rect is new", () => {
		const layout = floated();
		const id = layout.floating[0].id;
		const next = setWindowRect(layout, id, { ...rect, x: 50 });

		expect(next).not.toBe(layout);
		expect(next.floating[0].rect.x).toBe(50);
	});

	test("setWindowRect returns the same layout when the rect does not change", () => {
		const layout = floated();

		expect(setWindowRect(layout, layout.floating[0].id, { ...rect })).toBe(layout);
	});

	test("setWindowRect returns the same layout for an unknown window", () => {
		const layout = floated();

		expect(setWindowRect(layout, "missing", { ...rect, x: 50 })).toBe(layout);
	});
});

describe("normalize", () => {
	test("flattens a split nested in one that runs the same way", () => {
		const layout = normalize({
			...base(),
			root: split(
				"horizontal",
				[
					stack(["a"], { id: "x" }),
					split(
						"horizontal",
						[stack(["b"], { id: "y" }), stack(["c"], { id: "z" })],
						[50, 50],
						"inner",
					),
				],
				[40, 60],
				"outer",
			),
		});

		expect(shape(layout.root)).toEqual({ h: ["a", "b", "c"] });
		expect(layout.root?.type === "split" && layout.root.sizes).toEqual([40, 30, 30]);
	});

	test("returns the same layout when nothing needs fixing", () => {
		const layout = base();

		expect(normalize(layout).root).toBe(layout.root);
	});
});

describe("tabLocations", () => {
	test("changes only for tabs whose stack is rendered somewhere new", () => {
		const layout = base();

		const before = tabLocations(layout);
		const after = tabLocations(
			moveTab(layout, "e", {
				type: "split",
				node: "right",
				side: "bottom",
			}),
		);

		const moved = [...before.keys()].filter((id) => before.get(id) !== after.get(id));

		expect(moved.toSorted()).toEqual(["c", "d", "e"]);

		const reordered = tabLocations(
			moveTab(layout, "c", {
				type: "stack",
				stack: "right",
				index: 3,
			}),
		);

		expect([...before.keys()].filter((id) => before.get(id) !== reordered.get(id))).toEqual([]);
	});

	test("maximizing moves every docked tab", () => {
		const before = tabLocations(base());
		const after = tabLocations(setMaximized(base(), "left"));
		expect(["a", "c"].map((id) => before.get(id) === after.get(id))).toEqual([false, false]);
	});
});

describe("geometry", () => {
	test("converts sizes to pixels", () => {
		expect(toPixels(25, 400)).toBe(100);
		expect(toPixels("25%", 400)).toBe(100);
		expect(toPixels("120px", 400)).toBe(120);
		expect(toPixels("2rem", 400)).toBe(32);
	});

	test("finds the zone of a point in a panel", () => {
		const rect = {
			x: 0,
			y: 0,
			width: 100,
			height: 100,
		};

		expect(bodyZone(rect, 50, 50)).toBe("center");
		expect(bodyZone(rect, 5, 50)).toBe("left");
		expect(bodyZone(rect, 95, 50)).toBe("right");
		expect(bodyZone(rect, 50, 5)).toBe("top");
		expect(bodyZone(rect, 50, 95)).toBe("bottom");
	});

	test("finds where a tab goes between others", () => {
		const tabs = [
			{ left: 0, right: 100 },
			{ left: 100, right: 200 },
		];

		expect(insertIndex(tabs, 10)).toBe(0);
		expect(insertIndex(tabs, 60)).toBe(1);
		expect(insertIndex(tabs, 260)).toBe(2);
		expect(
			insertIndex(
				[
					{ left: 100, right: 200 },
					{ left: 0, right: 100 },
				],
				160,
				true,
			),
		).toBe(0);
	});

	test("snaps a moved boundary onto a nearby snap point", () => {
		expect(snapLayout([50, 50], [32, 68], [[30], []], 3)).toEqual([30, 70]);
		expect(snapLayout([50, 50], [40, 60], [[30], []], 3)).toEqual([40, 60]);
		expect(snapLayout([50, 50], [62, 38], [[], [40]], 3)).toEqual([60, 40]);

		const three = snapLayout([30, 40, 30], [30, 52, 18], [[], [], [20]], 3);

		expect(three).toEqual([30, 50, 20]);
	});
});
