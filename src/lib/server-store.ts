import { create } from "zustand";
import { createJSONStorage, persist, type StateStorage } from "zustand/middleware";
import { deleteFile, listFiles, saveFile, type VaultRecord } from "@/lib/vault";

export type Note = {
  id: string;
  title: string;
  body: string;
  updatedAt: number;
};

export type LogLevel = "info" | "ok" | "warn" | "cmd";

export type LogLine = {
  id: string;
  at: number;
  level: LogLevel;
  text: string;
};

const MAX_BYTES = 500 * 1024 * 1024;
const MAX_LOG = 100;

function memoryStorage(): StateStorage {
  return {
    getItem: () => null,
    setItem: () => undefined,
    removeItem: () => undefined,
  };
}

function makeLine(level: LogLevel, text: string, at = Date.now()): LogLine {
  return { id: crypto.randomUUID(), at, level, text };
}

function cap(lines: LogLine[]): LogLine[] {
  return lines.length > MAX_LOG ? lines.slice(lines.length - MAX_LOG) : lines;
}

function welcome(now: number): Note {
  return {
    id: crypto.randomUUID(),
    title: "Read me",
    body: "This is your Asaph server. Files live in the cloud; notes stay on this device. Drop files in Files, or open Log and type help.",
    updatedAt: now,
  };
}

type ServerState = {
  hydrated: boolean;
  bootedAt: number;
  notes: Note[];
  logs: LogLine[];
  files: VaultRecord[];
  online: boolean;
  setOnline: (online: boolean) => void;
  refreshFiles: () => Promise<void>;
  addUploads: (list: File[]) => Promise<void>;
  removeFile: (id: string) => Promise<void>;
  saveNote: (input: { id?: string; title: string; body: string }) => void;
  deleteNote: (id: string) => void;
  clearLog: () => void;
  runCommand: (raw: string) => Promise<void>;
};

function push(getLogs: () => LogLine[], lines: LogLine[]) {
  return cap([...getLogs(), ...lines]);
}

export const useServer = create<ServerState>()(
  persist(
    (set, get) => ({
      hydrated: false,
      bootedAt: Date.now(),
      notes: [welcome(Date.now())],
      logs: [
        makeLine("ok", "Local & Live setup working."),
        makeLine("info", "Vault is on this device."),
      ],
      files: [],
      online: true,
      setOnline: (online) => set({ online }),
      refreshFiles: async () => {
        const files = await listFiles();
        set({ files });
      },
      addUploads: async (list) => {
        const lines: LogLine[] = [];
        for (const file of list) {
          if (file.size > MAX_BYTES) {
            lines.push(makeLine("warn", `${file.name} is over 20 MB and was skipped.`));
            continue;
          }
          try {
            await saveFile({ name: file.name, type: file.type, blob: file });
            lines.push(makeLine("ok", `Stored ${file.name}.`));
          } catch {
            lines.push(makeLine("warn", `Could not store ${file.name}.`));
          }
        }
        const files = await listFiles().catch(() => get().files);
        set({ files, logs: push(() => get().logs, lines) });
      },
      removeFile: async (id) => {
        const name = get().files.find((file) => file.id === id)?.name ?? "file";
        await deleteFile(id);
        const files = await listFiles();
        set({
          files,
          logs: push(() => get().logs, [makeLine("info", `Removed ${name}.`)]),
        });
      },
      saveNote: ({ id, title, body }) => {
        const now = Date.now();
        const cleanTitle = title.trim() || "Untitled";
        const notes = get().notes;
        const existing = id ? notes.find((note) => note.id === id) : undefined;
        const next: Note = {
          id: existing?.id ?? crypto.randomUUID(),
          title: cleanTitle,
          body,
          updatedAt: now,
        };
        const without = notes.filter((note) => note.id !== next.id);
        set({
          notes: [next, ...without],
          logs: push(() => get().logs, [makeLine("ok", `Saved note “${cleanTitle}”.`)]),
        });
      },
      deleteNote: (id) => {
        const note = get().notes.find((item) => item.id === id);
        set({
          notes: get().notes.filter((item) => item.id !== id),
          logs: push(() => get().logs, [
            makeLine("info", `Removed note “${note?.title ?? "Untitled"}”.`),
          ]),
        });
      },
      clearLog: () => {
        set({ logs: [makeLine("info", "Log cleared.")] });
      },
      runCommand: async (raw) => {
        const input = raw.trim();
        if (!input) return;
        const lines: LogLine[] = [makeLine("cmd", `$ ${input}`)];
        const space = input.indexOf(" ");
        const cmd = (space === -1 ? input : input.slice(0, space)).toLowerCase();
        const rest = space === -1 ? "" : input.slice(space + 1).trim();
        const say = (level: LogLevel, text: string) => lines.push(makeLine(level, text));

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
        } else if (cmd === "uptime") {
          say("info", `Up ${formatDuration(Date.now() - get().bootedAt)}.`);
        } else if (cmd === "ls") {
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
          else {
            try {
              const blob = new Blob([body], { type: "text/plain" });
              await saveFile({ name, type: "text/plain", blob });
              say("ok", `Wrote ${name}.`);
            } catch {
              say("warn", `Could not write ${name}.`);
            }
          }
        } else if (cmd === "rm") {
          if (!rest) say("warn", "Usage: rm name");
          else {
            const file = get().files.find((item) => item.name === rest);
            if (!file) say("warn", `No file named ${rest}.`);
            else {
              try {
                await deleteFile(file.id);
                say("info", `Removed ${file.name}.`);
              } catch {
                say("warn", `Could not remove ${file.name}.`);
              }
            }
          }
        } else if (cmd === "cat") {
          if (!rest) {
            say("warn", "Usage: cat name");
          } else {
            const file = get().files.find((item) => item.name === rest);
            if (!file) say("warn", `No file named ${rest}.`);
            else if (!isText(file.type, file.name)) say("info", `${file.name} is binary, ${formatBytes(file.size)}.`);
            else {
              const text = await file.blob.text();
              const clipped = text.length > 500 ? `${text.slice(0, 500)}…` : text;
              say("info", clipped || "(empty)");
            }
          }
        } else if (cmd === "note") {
          if (!rest) say("warn", "Usage: note Title | body");
          else {
            const [titlePart, ...bodyParts] = rest.split("|");
            const title = titlePart.trim() || "Untitled";
            const body = bodyParts.join("|").trim();
            const note: Note = {
              id: crypto.randomUUID(),
              title,
              body,
              updatedAt: Date.now(),
            };
            set({ notes: [note, ...get().notes] });
            say("ok", `Saved note “${title}”.`);
          }
        } else {
          say("warn", `Unknown command “${cmd}”. Type help.`);
        }

        const files =
          cmd === "write" || cmd === "rm" ? await listFiles().catch(() => get().files) : get().files;
        set({ files, logs: push(() => get().logs, lines) });
      },
    }),
    {
      name: "asaph-server",
      skipHydration: true,
      storage: createJSONStorage(() =>
        typeof window === "undefined" ? memoryStorage() : window.localStorage,
      ),
      partialize: (state) => ({
        bootedAt: state.bootedAt,
        notes: state.notes,
        logs: state.logs,
      }),
    },
  ),
);

export function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export function formatDuration(ms: number): string {
  const total = Math.max(0, Math.floor(ms / 1000));
  const hours = Math.floor(total / 3600);
  const minutes = Math.floor((total % 3600) / 60);
  const seconds = total % 60;
  if (hours > 0) return `${hours}h ${minutes}m`;
  if (minutes > 0) return `${minutes}m ${seconds}s`;
  return `${seconds}s`;
}

export function formatClock(at: number): string {
  return new Date(at).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
}

function isText(type: string, name: string): boolean {
  if (type.startsWith("text/")) return true;
  return /\.(txt|md|json|csv|log|svg|html|css|js|ts)$/i.test(name);
}
