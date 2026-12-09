import type { BrowserCommand } from "vite-plus/test/node";

async function frameOffset(context: Parameters<BrowserCommand>[0]) {
	const frame = await context.frame();
	const box = await (await frame.frameElement()).boundingBox();
	return { x: box?.x ?? 0, y: box?.y ?? 0 };
}

const mouseMove: BrowserCommand<[x: number, y: number, steps?: number]> = async (
	context,
	x,
	y,
	steps = 8,
) => {
	const offset = await frameOffset(context);
	await context.page.mouse.move(offset.x + x, offset.y + y, { steps });
};

const mouseDown: BrowserCommand<[]> = async (context) => {
	await context.page.mouse.down();
};

const mouseUp: BrowserCommand<[]> = async (context) => {
	await context.page.mouse.up();
};

const keyDown: BrowserCommand<[key: string]> = async (context, key) => {
	await context.page.keyboard.down(key);
};

const keyUp: BrowserCommand<[key: string]> = async (context, key) => {
	await context.page.keyboard.up(key);
};

export const commands = { mouseMove, mouseDown, mouseUp, keyDown, keyUp };
