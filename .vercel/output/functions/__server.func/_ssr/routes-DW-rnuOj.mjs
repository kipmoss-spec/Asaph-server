import { i as __toESM } from "../_runtime.mjs";
import { K as require_react, b as require_jsx_runtime } from "../_libs/@tanstack/react-router+[...].mjs";
import { i as Download, r as Trash2, t as Upload } from "../_libs/lucide-react.mjs";
import { t as clsx } from "../_libs/clsx.mjs";
import { t as twMerge } from "../_libs/tailwind-merge.mjs";
import { n as persist, r as create, t as createJSONStorage } from "../_libs/zustand.mjs";
//#region node_modules/.nitro/vite/services/ssr/assets/routes-DW-rnuOj.js
var import_react = /* @__PURE__ */ __toESM(require_react());
var import_jsx_runtime = require_jsx_runtime();
function cn(...inputs) {
	return twMerge(clsx(inputs));
}
var DB_NAME = "asaph-vault";
var STORE = "files";
function openDb() {
	return new Promise((resolve, reject) => {
		const req = indexedDB.open(DB_NAME, 1);
		req.onupgradeneeded = () => {
			const db = req.result;
			if (!db.objectStoreNames.contains(STORE)) db.createObjectStore(STORE, { keyPath: "id" });
		};
		req.onsuccess = () => resolve(req.result);
		req.onerror = () => reject(req.error ?? /* @__PURE__ */ new Error("Could not open the vault"));
	});
}
function request(req) {
	return new Promise((resolve, reject) => {
		req.onsuccess = () => resolve(req.result);
		req.onerror = () => reject(req.error ?? /* @__PURE__ */ new Error("Vault request failed"));
	});
}
async function withStore(mode, run) {
	const db = await openDb();
	try {
		const tx = db.transaction(STORE, mode);
		const done = new Promise((resolve, reject) => {
			tx.oncomplete = () => resolve();
			tx.onerror = () => reject(tx.error ?? /* @__PURE__ */ new Error("Vault transaction failed"));
			tx.onabort = () => reject(tx.error ?? /* @__PURE__ */ new Error("Vault transaction aborted"));
		});
		const result = await run(tx.objectStore(STORE));
		await done;
		return result;
	} finally {
		db.close();
	}
}
async function listFiles() {
	return (await withStore("readonly", (store) => request(store.getAll()))).sort((a, b) => b.addedAt - a.addedAt);
}
async function saveFile(input) {
	const record = {
		id: (await listFiles()).find((file) => file.name === input.name)?.id ?? crypto.randomUUID(),
		name: input.name,
		type: input.type || "application/octet-stream",
		size: input.blob.size,
		addedAt: Date.now(),
		blob: input.blob
	};
	await withStore("readwrite", async (store) => {
		await request(store.put(record));
	});
	return record;
}
async function deleteFile(id) {
	await withStore("readwrite", async (store) => {
		await request(store.delete(id));
	});
}
var MAX_BYTES = 20971520;
var MAX_LOG = 100;
function memoryStorage() {
	return {
		getItem: () => null,
		setItem: () => void 0,
		removeItem: () => void 0
	};
}
function makeLine(level, text, at = Date.now()) {
	return {
		id: crypto.randomUUID(),
		at,
		level,
		text
	};
}
function cap(lines) {
	return lines.length > MAX_LOG ? lines.slice(lines.length - MAX_LOG) : lines;
}
function welcome(now) {
	return {
		id: crypto.randomUUID(),
		title: "Read me",
		body: "This is your Asaph server. Files and notes stay on this device. Drop files in Files, or open Log and type help.",
		updatedAt: now
	};
}
function push(getLogs, lines) {
	return cap([...getLogs(), ...lines]);
}
var useServer = create()(persist((set, get) => ({
	hydrated: false,
	bootedAt: Date.now(),
	notes: [welcome(Date.now())],
	logs: [makeLine("ok", "Local & Live setup working."), makeLine("info", "Vault is on this device.")],
	files: [],
	online: true,
	setOnline: (online) => set({ online }),
	refreshFiles: async () => {
		set({ files: await listFiles() });
	},
	addUploads: async (list) => {
		const lines = [];
		for (const file of list) {
			if (file.size > MAX_BYTES) {
				lines.push(makeLine("warn", `${file.name} is over 20 MB and was skipped.`));
				continue;
			}
			try {
				await saveFile({
					name: file.name,
					type: file.type,
					blob: file
				});
				lines.push(makeLine("ok", `Stored ${file.name}.`));
			} catch {
				lines.push(makeLine("warn", `Could not store ${file.name}.`));
			}
		}
		set({
			files: await listFiles().catch(() => get().files),
			logs: push(() => get().logs, lines)
		});
	},
	removeFile: async (id) => {
		const name = get().files.find((file) => file.id === id)?.name ?? "file";
		await deleteFile(id);
		set({
			files: await listFiles(),
			logs: push(() => get().logs, [makeLine("info", `Removed ${name}.`)])
		});
	},
	saveNote: ({ id, title, body }) => {
		const now = Date.now();
		const cleanTitle = title.trim() || "Untitled";
		const notes = get().notes;
		const next = {
			id: (id ? notes.find((note) => note.id === id) : void 0)?.id ?? crypto.randomUUID(),
			title: cleanTitle,
			body,
			updatedAt: now
		};
		set({
			notes: [next, ...notes.filter((note) => note.id !== next.id)],
			logs: push(() => get().logs, [makeLine("ok", `Saved note “${cleanTitle}”.`)])
		});
	},
	deleteNote: (id) => {
		const note = get().notes.find((item) => item.id === id);
		set({
			notes: get().notes.filter((item) => item.id !== id),
			logs: push(() => get().logs, [makeLine("info", `Removed note “${note?.title ?? "Untitled"}”.`)])
		});
	},
	clearLog: () => {
		set({ logs: [makeLine("info", "Log cleared.")] });
	},
	runCommand: async (raw) => {
		const input = raw.trim();
		if (!input) return;
		const lines = [makeLine("cmd", `$ ${input}`)];
		const space = input.indexOf(" ");
		const cmd = (space === -1 ? input : input.slice(0, space)).toLowerCase();
		const rest = space === -1 ? "" : input.slice(space + 1).trim();
		const say = (level, text) => lines.push(makeLine(level, text));
		if (cmd === "help") {
			say("info", "status — pulse");
			say("info", "ls — list files");
			say("info", "cat name — read a text file");
			say("info", "write name text — save a text file");
			say("info", "rm name — remove a file");
			say("info", "note Title | body — save a note");
			say("info", "notes — list notes");
			say("info", "uptime — time since boot");
			say("info", "clear — clear this log");
		} else if (cmd === "status") {
			const state = get();
			const up = formatDuration(Date.now() - state.bootedAt);
			say("ok", state.online ? "Live." : "Local only.");
			say("info", `Up ${up}. ${state.files.length} files. ${state.notes.length} notes.`);
		} else if (cmd === "uptime") say("info", `Up ${formatDuration(Date.now() - get().bootedAt)}.`);
		else if (cmd === "ls") {
			const files = get().files;
			if (files.length === 0) say("info", "Vault is empty.");
			for (const file of files) say("info", `${file.name}  ${formatBytes(file.size)}`);
		} else if (cmd === "notes") {
			const notes = get().notes;
			if (notes.length === 0) say("info", "No notes.");
			for (const note of notes) say("info", note.title);
		} else if (cmd === "clear") {
			set({ logs: [makeLine("info", "Log cleared.")] });
			return;
		} else if (cmd === "write") {
			const nameEnd = rest.indexOf(" ");
			const name = nameEnd === -1 ? rest : rest.slice(0, nameEnd);
			const body = nameEnd === -1 ? "" : rest.slice(nameEnd + 1);
			if (!name) say("warn", "Usage: write name text");
			else try {
				await saveFile({
					name,
					type: "text/plain",
					blob: new Blob([body], { type: "text/plain" })
				});
				say("ok", `Wrote ${name}.`);
			} catch {
				say("warn", `Could not write ${name}.`);
			}
		} else if (cmd === "rm") {
			if (!rest) say("warn", "Usage: rm name");
			else {
				const file = get().files.find((item) => item.name === rest);
				if (!file) say("warn", `No file named ${rest}.`);
				else try {
					await deleteFile(file.id);
					say("info", `Removed ${file.name}.`);
				} catch {
					say("warn", `Could not remove ${file.name}.`);
				}
			}
		} else if (cmd === "cat") {
			if (!rest) say("warn", "Usage: cat name");
			else {
				const file = get().files.find((item) => item.name === rest);
				if (!file) say("warn", `No file named ${rest}.`);
				else if (!isText(file.type, file.name)) say("info", `${file.name} is binary, ${formatBytes(file.size)}.`);
				else {
					const text = await file.blob.text();
					say("info", (text.length > 500 ? `${text.slice(0, 500)}…` : text) || "(empty)");
				}
			}
		} else if (cmd === "note") {
			if (!rest) say("warn", "Usage: note Title | body");
			else {
				const [titlePart, ...bodyParts] = rest.split("|");
				const title = titlePart.trim() || "Untitled";
				const body = bodyParts.join("|").trim();
				set({ notes: [{
					id: crypto.randomUUID(),
					title,
					body,
					updatedAt: Date.now()
				}, ...get().notes] });
				say("ok", `Saved note “${title}”.`);
			}
		} else say("warn", `Unknown command “${cmd}”. Type help.`);
		set({
			files: cmd === "write" || cmd === "rm" ? await listFiles().catch(() => get().files) : get().files,
			logs: push(() => get().logs, lines)
		});
	}
}), {
	name: "asaph-server",
	skipHydration: true,
	storage: createJSONStorage(() => typeof window === "undefined" ? memoryStorage() : window.localStorage),
	partialize: (state) => ({
		bootedAt: state.bootedAt,
		notes: state.notes,
		logs: state.logs
	})
}));
function formatBytes(bytes) {
	if (bytes < 1024) return `${bytes} B`;
	if (bytes < 1048576) return `${(bytes / 1024).toFixed(1)} KB`;
	return `${(bytes / 1048576).toFixed(1)} MB`;
}
function formatDuration(ms) {
	const total = Math.max(0, Math.floor(ms / 1e3));
	const hours = Math.floor(total / 3600);
	const minutes = Math.floor(total % 3600 / 60);
	const seconds = total % 60;
	if (hours > 0) return `${hours}h ${minutes}m`;
	if (minutes > 0) return `${minutes}m ${seconds}s`;
	return `${seconds}s`;
}
function formatClock(at) {
	return new Date(at).toLocaleTimeString([], {
		hour: "2-digit",
		minute: "2-digit"
	});
}
function isText(type, name) {
	if (type.startsWith("text/")) return true;
	return /\.(txt|md|json|csv|log|svg|html|css|js|ts)$/i.test(name);
}
var VIEWS = [
	{
		id: "status",
		label: "Status"
	},
	{
		id: "files",
		label: "Files"
	},
	{
		id: "notes",
		label: "Notes"
	},
	{
		id: "log",
		label: "Log"
	}
];
function ServerApp() {
	const [view, setView] = (0, import_react.useState)("status");
	const online = useServer((state) => state.online);
	(0, import_react.useEffect)(() => {
		let live = true;
		const onChange = () => useServer.getState().setOnline(navigator.onLine);
		window.addEventListener("online", onChange);
		window.addEventListener("offline", onChange);
		(async () => {
			await useServer.persist.rehydrate();
			if (!live) return;
			useServer.setState({
				hydrated: true,
				online: navigator.onLine
			});
			try {
				await useServer.getState().refreshFiles();
			} catch {
				useServer.setState((state) => ({ logs: [...state.logs, {
					id: crypto.randomUUID(),
					at: Date.now(),
					level: "warn",
					text: "Vault could not be opened."
				}] }));
			}
		})();
		return () => {
			live = false;
			window.removeEventListener("online", onChange);
			window.removeEventListener("offline", onChange);
		};
	}, []);
	return /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
		className: "px-5 pt-10 pb-8",
		children: [
			/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("header", {
				className: "flex items-start justify-between gap-4",
				children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("h1", {
					className: "font-display text-4xl font-medium tracking-tight text-fg",
					children: "Asaph Server"
				}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", {
					className: "mt-2 text-sm text-muted",
					children: online ? "Local & Live setup working." : "Local only. The live link is down."
				})] }), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("p", {
					className: "mt-2 inline-flex h-8 items-center gap-2 rounded-sm border border-line bg-surface px-3 text-xs font-medium text-fg",
					children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
						className: cn("size-1.5 rounded-full bg-ok", online && "live-dot"),
						"aria-hidden": true
					}), online ? "Live" : "Local"]
				})]
			}),
			/* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
				className: "mt-6 grid grid-cols-4 border-b border-line",
				role: "tablist",
				"aria-label": "Server",
				children: VIEWS.map((item) => /* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
					type: "button",
					role: "tab",
					"aria-selected": view === item.id,
					className: cn("h-11 text-sm font-medium", view === item.id ? "border-b-2 border-accent text-fg" : "border-b-2 border-transparent text-faint"),
					onClick: () => setView(item.id),
					children: item.label
				}, item.id))
			}),
			/* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
				className: "mt-6",
				children: view === "status" ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)(Status, {}) : view === "files" ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)(Files, {}) : view === "notes" ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)(Notes, {}) : /* @__PURE__ */ (0, import_jsx_runtime.jsx)(Log, {})
			})
		]
	});
}
function publicStoreLink() {
	const published = String("").trim().replace(/^https?:\/\//, "").replace(/\/$/, "");
	if (published.includes(".")) return `https://${published}/`;
	if (typeof window === "undefined") return "";
	const host = window.location.hostname;
	if (host === "localhost" || host.endsWith(".local") || /^\d{1,3}(?:\.\d{1,3}){3}$/.test(host)) return "";
	if (!host.endsWith(".grok.me")) return "";
	return `${window.location.origin}/`;
}
function ServerLink() {
	const [href, setHref] = (0, import_react.useState)("");
	const [copied, setCopied] = (0, import_react.useState)(false);
	(0, import_react.useEffect)(() => {
		setHref(publicStoreLink());
	}, []);
	async function copy() {
		if (!href) return;
		try {
			await navigator.clipboard.writeText(href);
			setCopied(true);
			window.setTimeout(() => setCopied(false), 1600);
		} catch {
			setCopied(false);
		}
	}
	return /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
		className: "rounded-lg border border-line bg-surface p-4",
		children: [
			/* @__PURE__ */ (0, import_jsx_runtime.jsx)("h2", {
				className: "text-sm font-medium text-fg",
				children: "Server link"
			}),
			/* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", {
				className: "mt-1 text-xs text-faint",
				children: href ? "Paste this into your app store." : "Publish this app. The public link for your app store will show here."
			}),
			/* @__PURE__ */ (0, import_jsx_runtime.jsx)("input", {
				readOnly: true,
				value: href,
				placeholder: "Publish to get the public link",
				"aria-label": "Server link",
				className: "mt-3 h-11 w-full rounded-sm border border-line bg-subtle px-3 font-mono text-sm text-fg"
			}),
			/* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
				type: "button",
				className: "press mt-3 h-11 rounded-sm bg-accent px-4 text-sm font-medium text-accent-fg disabled:opacity-40",
				onClick: () => void copy(),
				disabled: !href,
				children: copied ? "Copied" : "Copy link"
			})
		]
	});
}
function Status() {
	const bootedAt = useServer((state) => state.bootedAt);
	const files = useServer((state) => state.files);
	const notes = useServer((state) => state.notes);
	const logs = useServer((state) => state.logs);
	const online = useServer((state) => state.online);
	const [now, setNow] = (0, import_react.useState)(0);
	const [cores, setCores] = (0, import_react.useState)(0);
	const [quota, setQuota] = (0, import_react.useState)(null);
	const mounted = now > 0;
	(0, import_react.useEffect)(() => {
		const tick = () => setNow(Date.now());
		tick();
		setCores(navigator.hardwareConcurrency || 0);
		const id = window.setInterval(tick, 1e3);
		return () => window.clearInterval(id);
	}, []);
	(0, import_react.useEffect)(() => {
		let live = true;
		navigator.storage?.estimate().then((estimate) => {
			if (!live || estimate.quota == null) return;
			setQuota(`${formatBytes(estimate.usage ?? 0)} of ${formatBytes(estimate.quota)}`);
		});
		return () => {
			live = false;
		};
	}, [files.length]);
	const used = files.reduce((sum, file) => sum + file.size, 0);
	const recent = [...logs].reverse().slice(0, 4);
	return /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("section", {
		className: "space-y-4",
		children: [
			/* @__PURE__ */ (0, import_jsx_runtime.jsx)(ServerLink, {}),
			/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("p", {
				className: "font-mono text-xs tabular-nums text-faint",
				children: [
					mounted ? formatClock(now) : "--:--",
					mounted && cores ? ` · ${cores} cores` : "",
					` · ${online ? "live" : "local only"}`
				]
			}),
			/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("dl", {
				className: "grid grid-cols-2 gap-3",
				children: [
					/* @__PURE__ */ (0, import_jsx_runtime.jsx)(Stat, {
						label: "Uptime",
						value: mounted && bootedAt ? formatDuration(now - bootedAt) : "—"
					}),
					/* @__PURE__ */ (0, import_jsx_runtime.jsx)(Stat, {
						label: "Files",
						value: String(files.length)
					}),
					/* @__PURE__ */ (0, import_jsx_runtime.jsx)(Stat, {
						label: "Notes",
						value: String(notes.length)
					}),
					/* @__PURE__ */ (0, import_jsx_runtime.jsx)(Stat, {
						label: "Vault",
						value: formatBytes(used)
					})
				]
			}),
			quota ? /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("p", {
				className: "text-xs text-faint",
				children: [
					"Device storage ",
					quota,
					"."
				]
			}) : null,
			/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
				className: "rounded-lg border border-line bg-surface p-4",
				children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("h2", {
					className: "text-sm font-medium text-fg",
					children: "Recent"
				}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("ul", {
					className: "mt-3 space-y-2",
					children: recent.map((line) => /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("li", {
						className: "flex gap-3 text-sm",
						children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
							className: "font-mono text-xs tabular-nums text-faint",
							children: mounted ? formatClock(line.at) : "--:--"
						}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
							className: lineClass(line),
							children: line.text
						})]
					}, line.id))
				})]
			})
		]
	});
}
function Stat({ label, value }) {
	return /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
		className: "rounded-lg border border-line bg-surface px-4 py-3",
		children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("dt", {
			className: "text-xs font-medium text-faint",
			children: label
		}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("dd", {
			className: "mt-1 font-mono text-lg tabular-nums text-fg",
			children: value
		})]
	});
}
function Files() {
	const files = useServer((state) => state.files);
	const addUploads = useServer((state) => state.addUploads);
	const [over, setOver] = (0, import_react.useState)(false);
	const [pending, setPending] = (0, import_react.useState)(null);
	const take = (list) => {
		if (!list || list.length === 0) return;
		addUploads(Array.from(list));
	};
	return /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("section", {
		className: "space-y-4",
		children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("label", {
			className: cn("flex min-h-28 cursor-pointer flex-col items-center justify-center rounded-lg border border-dashed bg-surface px-4 py-6 text-center", over ? "border-accent" : "border-line"),
			onDragOver: (event) => {
				event.preventDefault();
				setOver(true);
			},
			onDragLeave: () => setOver(false),
			onDrop: (event) => {
				event.preventDefault();
				setOver(false);
				take(event.dataTransfer.files);
			},
			children: [
				/* @__PURE__ */ (0, import_jsx_runtime.jsx)(Upload, {
					className: "size-5 text-muted",
					"aria-hidden": true
				}),
				/* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
					className: "mt-2 text-sm font-medium text-fg",
					children: "Add files"
				}),
				/* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
					className: "mt-1 text-xs text-faint",
					children: "They stay on this device. 20 MB each."
				}),
				/* @__PURE__ */ (0, import_jsx_runtime.jsx)("input", {
					type: "file",
					multiple: true,
					className: "sr-only",
					onChange: (event) => {
						take(event.target.files);
						event.target.value = "";
					}
				})
			]
		}), files.length === 0 ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", {
			className: "text-sm text-muted",
			children: "Nothing stored yet. Add a photo, a note export, or anything you want kept here."
		}) : /* @__PURE__ */ (0, import_jsx_runtime.jsx)("ul", {
			className: "rounded-lg border border-line bg-surface",
			children: files.map((file) => /* @__PURE__ */ (0, import_jsx_runtime.jsx)(FileRow, {
				file,
				pending: pending === file.id,
				onAsk: () => setPending(file.id),
				onCancel: () => setPending(null)
			}, file.id))
		})]
	});
}
function FileRow({ file, pending, onAsk, onCancel }) {
	const removeFile = useServer((state) => state.removeFile);
	const [url, setUrl] = (0, import_react.useState)(null);
	const image = file.type.startsWith("image/");
	(0, import_react.useEffect)(() => {
		if (!image) return;
		const next = URL.createObjectURL(file.blob);
		setUrl(next);
		return () => URL.revokeObjectURL(next);
	}, [file, image]);
	const download = () => {
		const href = URL.createObjectURL(file.blob);
		const link = document.createElement("a");
		link.href = href;
		link.download = file.name;
		link.click();
		URL.revokeObjectURL(href);
	};
	return /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("li", {
		className: "flex items-center gap-3 border-b border-line px-3 py-2 last:border-b-0",
		children: [
			url ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)("img", {
				src: url,
				alt: "",
				className: "size-11 rounded-sm object-cover"
			}) : /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
				className: "grid size-11 place-items-center rounded-sm bg-subtle font-mono text-xs text-faint",
				children: file.name.split(".").pop()?.slice(0, 4) || "file"
			}),
			/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
				className: "min-w-0 flex-1",
				children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", {
					className: "truncate text-sm text-fg",
					children: file.name
				}), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("p", {
					className: "font-mono text-xs tabular-nums text-faint",
					children: [
						formatBytes(file.size),
						" · ",
						formatClock(file.addedAt)
					]
				})]
			}),
			/* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
				type: "button",
				className: "press grid size-11 place-items-center text-muted",
				"aria-label": `Download ${file.name}`,
				onClick: download,
				children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)(Download, { className: "size-4" })
			}),
			pending ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
				type: "button",
				className: "press h-11 rounded-sm px-2 text-xs font-medium text-warn",
				onClick: () => {
					removeFile(file.id);
					onCancel();
				},
				children: "Confirm"
			}) : /* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
				type: "button",
				className: "press grid size-11 place-items-center text-muted",
				"aria-label": `Remove ${file.name}`,
				onClick: onAsk,
				children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)(Trash2, { className: "size-4" })
			})
		]
	});
}
function Notes() {
	const notes = useServer((state) => state.notes);
	const saveNote = useServer((state) => state.saveNote);
	const deleteNote = useServer((state) => state.deleteNote);
	const [draft, setDraft] = (0, import_react.useState)({
		title: "",
		body: ""
	});
	const [confirm, setConfirm] = (0, import_react.useState)(false);
	const load = (note) => {
		setDraft({
			id: note.id,
			title: note.title,
			body: note.body
		});
		setConfirm(false);
	};
	return /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("section", {
		className: "space-y-4",
		children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("form", {
			className: "space-y-3 rounded-lg border border-line bg-surface p-4",
			onSubmit: (event) => {
				event.preventDefault();
				if (!draft.title.trim() && !draft.body.trim()) return;
				saveNote(draft);
				setDraft({
					title: "",
					body: ""
				});
				setConfirm(false);
			},
			children: [
				/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("label", {
					className: "block",
					children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
						className: "text-xs font-medium text-faint",
						children: "Title"
					}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("input", {
						value: draft.title,
						onChange: (event) => setDraft((current) => ({
							...current,
							title: event.target.value
						})),
						placeholder: "Untitled",
						className: "mt-1 h-11 w-full rounded-sm border border-line bg-subtle px-3 text-sm text-fg placeholder:text-faint"
					})]
				}),
				/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("label", {
					className: "block",
					children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
						className: "text-xs font-medium text-faint",
						children: "Note"
					}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("textarea", {
						value: draft.body,
						onChange: (event) => setDraft((current) => ({
							...current,
							body: event.target.value
						})),
						rows: 5,
						placeholder: "Stays on this device.",
						className: "mt-1 w-full resize-y rounded-sm border border-line bg-subtle px-3 py-3 text-sm text-fg placeholder:text-faint"
					})]
				}),
				/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
					className: "flex flex-wrap gap-2",
					children: [
						/* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
							type: "submit",
							className: "press h-11 rounded-sm bg-accent px-4 text-sm font-medium text-accent-fg",
							children: "Save note"
						}),
						/* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
							type: "button",
							className: "press h-11 rounded-sm border border-line px-4 text-sm font-medium text-fg",
							onClick: () => {
								setDraft({
									title: "",
									body: ""
								});
								setConfirm(false);
							},
							children: "New"
						}),
						draft.id ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
							type: "button",
							className: cn("press h-11 rounded-sm px-3 text-sm font-medium", confirm ? "text-warn" : "text-muted"),
							onClick: () => {
								if (!confirm) {
									setConfirm(true);
									return;
								}
								deleteNote(draft.id);
								setDraft({
									title: "",
									body: ""
								});
								setConfirm(false);
							},
							children: confirm ? "Confirm delete" : "Delete"
						}) : null
					]
				})
			]
		}), notes.length === 0 ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", {
			className: "text-sm text-muted",
			children: "No notes yet."
		}) : /* @__PURE__ */ (0, import_jsx_runtime.jsx)("ul", {
			className: "space-y-2",
			children: notes.map((note) => /* @__PURE__ */ (0, import_jsx_runtime.jsx)("li", { children: /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("button", {
				type: "button",
				onClick: () => load(note),
				className: cn("w-full rounded-lg border px-4 py-3 text-left", draft.id === note.id ? "border-accent bg-surface" : "border-line bg-surface"),
				children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
					className: "block truncate text-sm font-medium text-fg",
					children: note.title
				}), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", {
					className: "mt-1 block truncate text-xs text-faint",
					children: [
						note.body || "Empty",
						" · ",
						formatClock(note.updatedAt)
					]
				})]
			}) }, note.id))
		})]
	});
}
function Log() {
	const logs = useServer((state) => state.logs);
	const runCommand = useServer((state) => state.runCommand);
	const [command, setCommand] = (0, import_react.useState)("");
	const scroller = (0, import_react.useRef)(null);
	(0, import_react.useEffect)(() => {
		const node = scroller.current;
		if (node) node.scrollTop = node.scrollHeight;
	}, [logs]);
	return /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("section", {
		className: "space-y-3",
		children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
			ref: scroller,
			className: "max-h-[55vh] overflow-y-auto rounded-lg border border-line bg-surface p-4",
			children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)("ul", {
				className: "space-y-1.5 font-mono text-xs leading-relaxed",
				children: logs.map((line) => /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("li", {
					className: "flex gap-3",
					children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
						className: "shrink-0 tabular-nums text-faint",
						children: formatClock(line.at)
					}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
						className: cn("min-w-0 break-words", lineClass(line)),
						children: line.text
					})]
				}, line.id))
			})
		}), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("form", {
			className: "flex items-center gap-2 rounded-lg border border-line bg-surface px-3",
			onSubmit: (event) => {
				event.preventDefault();
				const next = command;
				setCommand("");
				runCommand(next);
			},
			children: [
				/* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
					className: "font-mono text-sm text-faint",
					"aria-hidden": true,
					children: "$"
				}),
				/* @__PURE__ */ (0, import_jsx_runtime.jsx)("input", {
					value: command,
					onChange: (event) => setCommand(event.target.value),
					placeholder: "help",
					"aria-label": "Server command",
					autoCapitalize: "off",
					autoCorrect: "off",
					spellCheck: false,
					className: "h-11 min-w-0 flex-1 bg-transparent font-mono text-sm text-fg placeholder:text-faint"
				}),
				/* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
					type: "submit",
					className: "press h-11 shrink-0 text-sm font-medium text-fg disabled:text-faint",
					children: "Run"
				})
			]
		})]
	});
}
function lineClass(line) {
	if (line.level === "ok") return "text-ok";
	if (line.level === "warn") return "text-warn";
	if (line.level === "cmd") return "text-faint";
	return "text-fg";
}
function Home() {
	return /* @__PURE__ */ (0, import_jsx_runtime.jsx)("main", {
		className: "min-h-dvh bg-bg text-fg",
		children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
			className: "mx-auto min-h-dvh w-full max-w-2xl",
			children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)(ServerApp, {})
		})
	});
}
//#endregion
export { Home as component };
