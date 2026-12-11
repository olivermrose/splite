import { code_blocks } from "@mdsvex/plugin-code-blocks";
import { toc } from "@mdsvex/plugin-toc";
import { oxfmt } from "@olivermrose/config/oxfmt";
import { oxlint } from "@olivermrose/config/oxlint";
import adapter from "@sveltejs/adapter-cloudflare";
import { sveltekit } from "@sveltejs/kit/vite";
import tailwind from "@tailwindcss/vite";
import { svelteTesting } from "@testing-library/svelte/vite";
import { mdsvex } from "mdsvex";
import { defineConfig, lazyPlugins } from "vite-plus";
import { playwright } from "vite-plus/test/browser-playwright";

import { commands } from "./test/commands";

export default defineConfig({
	test: {
		isolate: false,
		projects: [
			{
				extends: true,
				test: {
					name: "unit",
					include: ["{src,test}/**/*.test.ts"],
					exclude: ["{src,test}/**/*.browser.test.ts"],
					environment: "happy-dom",
					setupFiles: ["./test/setup.ts"],
					css: false,
				},
			},
			{
				extends: true,
				resolve: { conditions: ["browser"] },
				test: {
					name: "browser",
					include: ["{src,test}/**/*.browser.test.ts"],
					setupFiles: ["./test/browser-setup.ts"],
					css: { include: [/src\/routes\/demo\//] },
					browser: {
						enabled: true,
						headless: true,
						viewport: { width: 1280, height: 800 },
						provider: playwright(),
						instances: [{ browser: "chromium" }],
						commands,
					},
				},
			},
		],
	},
	staged: {
		"*": "vp check --fix",
	},
	fmt: oxfmt(
		{ svelte: true },
		{
			sortTailwindcss: {
				stylesheet: "./src/styles/app.css",
			},
		},
	),
	lint: oxlint(
		{ perfectionist: true },
		{
			jsPlugins: [
				{
					name: "vite-plus",
					specifier: "vite-plus/oxlint-plugin",
				},
			],
			rules: {
				"max-classes-per-file": ["error", { ignoreExpressions: true }],
				"vite-plus/prefer-vite-plus-imports": "error",
			},
			options: {
				typeAware: true,
				typeCheck: true,
			},
			overrides: [
				{
					files: ["**/*.svelte"],
					rules: {
						"import/no-self-import": "off",
					},
				},
			],
		},
	),
	plugins: lazyPlugins(() => [
		mdsvex({
			extensions: [".svx"],
			heading_ids: true,
			plugins: [code_blocks({ css: false }), toc({ max_depth: 2 })],
			templates: {
				default: "#docs/templates/Default.svelte",
			},
		}),
		sveltekit({
			compilerOptions: {
				runes: ({ filename }) =>
					filename.split(/[/\\]/).includes("node_modules") ? undefined : true,
			},
			adapter: adapter(),
		}),
		svelteTesting(),
		tailwind(),
	]),
});
