import { useEffect, useRef, useState } from "react";
import { Download, Trash2, Upload } from "lucide-react";
import { cn } from "@/lib/cn";
import {
  formatBytes,
  formatClock,
  formatDuration,
  useServer,
  type LogLine,
  type Note,
} from "@/lib/server-store";
import type { VaultRecord } from "@/lib/vault";

type View = "status" | "files" | "notes" | "log";

const VIEWS: { id: View; label: string }[] = [
  { id: "status", label: "Status" },
  { id: "files", label: "Files" },
  { id: "notes", label: "Notes" },
  { id: "log", label: "Log" },
];

export function ServerApp() {
  const [view, setView] = useState<View>("status");
  const online = useServer((state) => state.online);

  useEffect(() => {
    let live = true;
    const onChange = () => useServer.getState().setOnline(navigator.onLine);
    window.addEventListener("online", onChange);
    window.addEventListener("offline", onChange);
    void (async () => {
      await useServer.persist.rehydrate();
      if (!live) return;
      useServer.setState({ hydrated: true, online: navigator.onLine });
      try {
        await useServer.getState().refreshFiles();
      } catch {
        useServer.setState((state) => ({
          logs: [
            ...state.logs,
            {
              id: crypto.randomUUID(),
              at: Date.now(),
              level: "warn",
              text: "Vault could not be opened.",
            },
          ],
        }));
      }
    })();
    return () => {
      live = false;
      window.removeEventListener("online", onChange);
      window.removeEventListener("offline", onChange);
    };
  }, []);

  return (
    <div className="px-5 pt-10 pb-8">
      <header className="flex items-start justify-between gap-4">
        <div>
          <h1 className="font-display text-4xl font-medium tracking-tight text-fg">Asaph Server</h1>
          <p className="mt-2 text-sm text-muted">
            {online ? "Local & Live setup working." : "Local only. The live link is down."}
          </p>
        </div>
        <p className="mt-2 inline-flex h-8 items-center gap-2 rounded-sm border border-line bg-surface px-3 text-xs font-medium text-fg">
          <span className={cn("size-1.5 rounded-full bg-ok", online && "live-dot")} aria-hidden />
          {online ? "Live" : "Local"}
        </p>
      </header>

      <div className="mt-6 grid grid-cols-4 border-b border-line" role="tablist" aria-label="Server">
        {VIEWS.map((item) => (
          <button
            key={item.id}
            type="button"
            role="tab"
            aria-selected={view === item.id}
            className={cn(
              "h-11 text-sm font-medium",
              view === item.id
                ? "border-b-2 border-accent text-fg"
                : "border-b-2 border-transparent text-faint",
            )}
            onClick={() => setView(item.id)}
          >
            {item.label}
          </button>
        ))}
      </div>

      <div className="mt-6">
        {view === "status" ? (
          <Status />
        ) : view === "files" ? (
          <Files />
        ) : view === "notes" ? (
          <Notes />
        ) : (
          <Log />
        )}
      </div>
    </div>
  );
}

function publicStoreLink(): string {
  const published = String(import.meta.env.VITE_PUBLIC_HOSTNAME ?? "")
    .trim()
    .replace(/^https?:\/\//, "")
    .replace(/\/$/, "");
  if (published.includes(".")) return `https://${published}/`;
  if (typeof window === "undefined") return "";
  const host = window.location.hostname;
  if (host === "localhost" || host.endsWith(".local") || /^\d{1,3}(?:\.\d{1,3}){3}$/.test(host)) return "";
  if (!host.endsWith(".grok.me")) return "";
  return `${window.location.origin}/`;
}

function ServerLink() {
  const [href, setHref] = useState("");
  const [copied, setCopied] = useState(false);

  useEffect(() => {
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

  return (
    <div className="rounded-lg border border-line bg-surface p-4">
      <h2 className="text-sm font-medium text-fg">Server link</h2>
      <p className="mt-1 text-xs text-faint">
        {href
          ? "Paste this into your app store."
          : "Publish this app. The public link for your app store will show here."}
      </p>
      <input
        readOnly
        value={href}
        placeholder="Publish to get the public link"
        aria-label="Server link"
        className="mt-3 h-11 w-full rounded-sm border border-line bg-subtle px-3 font-mono text-sm text-fg"
      />
      <button
        type="button"
        className="press mt-3 h-11 rounded-sm bg-accent px-4 text-sm font-medium text-accent-fg disabled:opacity-40"
        onClick={() => void copy()}
        disabled={!href}
      >
        {copied ? "Copied" : "Copy link"}
      </button>
    </div>
  );
}

function Status() {
  const bootedAt = useServer((state) => state.bootedAt);
  const files = useServer((state) => state.files);
  const notes = useServer((state) => state.notes);
  const logs = useServer((state) => state.logs);
  const online = useServer((state) => state.online);
  const [now, setNow] = useState(0);
  const [cores, setCores] = useState(0);
  const [quota, setQuota] = useState<string | null>(null);
  const mounted = now > 0;

  useEffect(() => {
    const tick = () => setNow(Date.now());
    tick();
    setCores(navigator.hardwareConcurrency || 0);
    const id = window.setInterval(tick, 1000);
    return () => window.clearInterval(id);
  }, []);

  useEffect(() => {
    let live = true;
    void navigator.storage?.estimate().then((estimate) => {
      if (!live || estimate.quota == null) return;
      setQuota(`${formatBytes(estimate.usage ?? 0)} of ${formatBytes(estimate.quota)}`);
    });
    return () => {
      live = false;
    };
  }, [files.length]);

  const used = files.reduce((sum, file) => sum + file.size, 0);
  const recent = [...logs].reverse().slice(0, 4);

  return (
      <section className="space-y-4">
      <ServerLink />
      <p className="font-mono text-xs tabular-nums text-faint">
        {mounted ? formatClock(now) : "--:--"}
        {mounted && cores ? ` · ${cores} cores` : ""}
        {` · ${online ? "live" : "local only"}`}
      </p>
      <dl className="grid grid-cols-2 gap-3">
        <Stat label="Uptime" value={mounted && bootedAt ? formatDuration(now - bootedAt) : "—"} />
        <Stat label="Files" value={String(files.length)} />
        <Stat label="Notes" value={String(notes.length)} />
        <Stat label="Vault" value={formatBytes(used)} />
      </dl>
      {quota ? <p className="text-xs text-faint">Device storage {quota}.</p> : null}
      <div className="rounded-lg border border-line bg-surface p-4">
        <h2 className="text-sm font-medium text-fg">Recent</h2>
        <ul className="mt-3 space-y-2">
          {recent.map((line) => (
            <li key={line.id} className="flex gap-3 text-sm">
              <span className="font-mono text-xs tabular-nums text-faint">
                {mounted ? formatClock(line.at) : "--:--"}
              </span>
              <span className={lineClass(line)}>{line.text}</span>
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-lg border border-line bg-surface px-4 py-3">
      <dt className="text-xs font-medium text-faint">{label}</dt>
      <dd className="mt-1 font-mono text-lg tabular-nums text-fg">{value}</dd>
    </div>
  );
}

function Files() {
  const files = useServer((state) => state.files);
  const addUploads = useServer((state) => state.addUploads);
  const [over, setOver] = useState(false);
  const [pending, setPending] = useState<string | null>(null);

  const take = (list: FileList | null) => {
    if (!list || list.length === 0) return;
    void addUploads(Array.from(list));
  };

  return (
    <section className="space-y-4">
      <label
        className={cn(
          "flex min-h-28 cursor-pointer flex-col items-center justify-center rounded-lg border border-dashed bg-surface px-4 py-6 text-center",
          over ? "border-accent" : "border-line",
        )}
        onDragOver={(event) => {
          event.preventDefault();
          setOver(true);
        }}
        onDragLeave={() => setOver(false)}
        onDrop={(event) => {
          event.preventDefault();
          setOver(false);
          take(event.dataTransfer.files);
        }}
      >
        <Upload className="size-5 text-muted" aria-hidden />
        <span className="mt-2 text-sm font-medium text-fg">Add files</span>
        <span className="mt-1 text-xs text-faint">They stay on this device. 20 MB each.</span>
        <input
          type="file"
          multiple
          className="sr-only"
          onChange={(event) => {
            take(event.target.files);
            event.target.value = "";
          }}
        />
      </label>
      {files.length === 0 ? (
        <p className="text-sm text-muted">Nothing stored yet. Add a photo, a note export, or anything you want kept here.</p>
      ) : (
        <ul className="rounded-lg border border-line bg-surface">
          {files.map((file) => (
            <FileRow
              key={file.id}
              file={file}
              pending={pending === file.id}
              onAsk={() => setPending(file.id)}
              onCancel={() => setPending(null)}
            />
          ))}
        </ul>
      )}
    </section>
  );
}

function FileRow({
  file,
  pending,
  onAsk,
  onCancel,
}: {
  file: VaultRecord;
  pending: boolean;
  onAsk: () => void;
  onCancel: () => void;
}) {
  const removeFile = useServer((state) => state.removeFile);
  const [url, setUrl] = useState<string | null>(null);
  const image = file.type.startsWith("image/");

  useEffect(() => {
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

  return (
    <li className="flex items-center gap-3 border-b border-line px-3 py-2 last:border-b-0">
      {url ? (
        <img src={url} alt="" className="size-11 rounded-sm object-cover" />
      ) : (
        <span className="grid size-11 place-items-center rounded-sm bg-subtle font-mono text-xs text-faint">
          {file.name.split(".").pop()?.slice(0, 4) || "file"}
        </span>
      )}
      <div className="min-w-0 flex-1">
        <p className="truncate text-sm text-fg">{file.name}</p>
        <p className="font-mono text-xs tabular-nums text-faint">
          {formatBytes(file.size)} · {formatClock(file.addedAt)}
        </p>
      </div>
      <button type="button" className="press grid size-11 place-items-center text-muted" aria-label={`Download ${file.name}`} onClick={download}>
        <Download className="size-4" />
      </button>
      {pending ? (
        <button
          type="button"
          className="press h-11 rounded-sm px-2 text-xs font-medium text-warn"
          onClick={() => {
            void removeFile(file.id);
            onCancel();
          }}
        >
          Confirm
        </button>
      ) : (
        <button type="button" className="press grid size-11 place-items-center text-muted" aria-label={`Remove ${file.name}`} onClick={onAsk}>
          <Trash2 className="size-4" />
        </button>
      )}
    </li>
  );
}

function Notes() {
  const notes = useServer((state) => state.notes);
  const saveNote = useServer((state) => state.saveNote);
  const deleteNote = useServer((state) => state.deleteNote);
  const [draft, setDraft] = useState<{ id?: string; title: string; body: string }>({
    title: "",
    body: "",
  });
  const [confirm, setConfirm] = useState(false);

  const load = (note: Note) => {
    setDraft({ id: note.id, title: note.title, body: note.body });
    setConfirm(false);
  };

  return (
    <section className="space-y-4">
      <form
        className="space-y-3 rounded-lg border border-line bg-surface p-4"
        onSubmit={(event) => {
          event.preventDefault();
          if (!draft.title.trim() && !draft.body.trim()) return;
          saveNote(draft);
          setDraft({ title: "", body: "" });
          setConfirm(false);
        }}
      >
        <label className="block">
          <span className="text-xs font-medium text-faint">Title</span>
          <input
            value={draft.title}
            onChange={(event) => setDraft((current) => ({ ...current, title: event.target.value }))}
            placeholder="Untitled"
            className="mt-1 h-11 w-full rounded-sm border border-line bg-subtle px-3 text-sm text-fg placeholder:text-faint"
          />
        </label>
        <label className="block">
          <span className="text-xs font-medium text-faint">Note</span>
          <textarea
            value={draft.body}
            onChange={(event) => setDraft((current) => ({ ...current, body: event.target.value }))}
            rows={5}
            placeholder="Stays on this device."
            className="mt-1 w-full resize-y rounded-sm border border-line bg-subtle px-3 py-3 text-sm text-fg placeholder:text-faint"
          />
        </label>
        <div className="flex flex-wrap gap-2">
          <button type="submit" className="press h-11 rounded-sm bg-accent px-4 text-sm font-medium text-accent-fg text-slate-950">
            Save note
          </button>
          <button
            type="button"
            className="press h-11 rounded-sm border border-line px-4 text-sm font-medium text-fg"
            onClick={() => {
              setDraft({ title: "", body: "" });
              setConfirm(false);
            }}
          >
            New
          </button>
          {draft.id ? (
            <button
              type="button"
              className={cn(
                "press h-11 rounded-sm px-3 text-sm font-medium",
                confirm ? "text-warn" : "text-muted",
              )}
              onClick={() => {
                if (!confirm) {
                  setConfirm(true);
                  return;
                }
                deleteNote(draft.id!);
                setDraft({ title: "", body: "" });
                setConfirm(false);
              }}
            >
              {confirm ? "Confirm delete" : "Delete"}
            </button>
          ) : null}
        </div>
      </form>
      {notes.length === 0 ? (
        <p className="text-sm text-muted">No notes yet.</p>
      ) : (
        <ul className="space-y-2">
          {notes.map((note) => (
            <li key={note.id}>
              <button
                type="button"
                onClick={() => load(note)}
                className={cn(
                  "w-full rounded-lg border px-4 py-3 text-left",
                  draft.id === note.id ? "border-accent bg-surface" : "border-line bg-surface",
                )}
              >
                <span className="block truncate text-sm font-medium text-fg">{note.title}</span>
                <span className="mt-1 block truncate text-xs text-faint">
                  {note.body || "Empty"} · {formatClock(note.updatedAt)}
                </span>
              </button>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

function Log() {
  const logs = useServer((state) => state.logs);
  const runCommand = useServer((state) => state.runCommand);
  const [command, setCommand] = useState("");
  const scroller = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const node = scroller.current;
    if (node) node.scrollTop = node.scrollHeight;
  }, [logs]);

  return (
    <section className="space-y-3">
      <div
        ref={scroller}
        className="max-h-[55vh] overflow-y-auto rounded-lg border border-line bg-surface p-4"
      >
        <ul className="space-y-1.5 font-mono text-xs leading-relaxed">
          {logs.map((line) => (
            <li key={line.id} className="flex gap-3">
              <span className="shrink-0 tabular-nums text-faint">{formatClock(line.at)}</span>
              <span className={cn("min-w-0 break-words", lineClass(line))}>{line.text}</span>
            </li>
          ))}
        </ul>
      </div>
      <form
        className="flex items-center gap-2 rounded-lg border border-line bg-surface px-3"
        onSubmit={(event) => {
          event.preventDefault();
          const next = command;
          setCommand("");
          void runCommand(next);
        }}
      >
        <span className="font-mono text-sm text-faint" aria-hidden>
          $
        </span>
        <input
          value={command}
          onChange={(event) => setCommand(event.target.value)}
          placeholder="help"
          aria-label="Server command"
          autoCapitalize="off"
          autoCorrect="off"
          spellCheck={false}
          className="h-11 min-w-0 flex-1 bg-transparent font-mono text-sm text-fg placeholder:text-faint"
        />
        <button type="submit" className="press h-11 shrink-0 text-sm font-medium text-fg disabled:text-faint">
          Run
        </button>
      </form>
    </section>
  );
}

function lineClass(line: LogLine): string {
  if (line.level === "ok") return "text-ok";
  if (line.level === "warn") return "text-warn";
  if (line.level === "cmd") return "text-faint";
  return "text-fg";
}
