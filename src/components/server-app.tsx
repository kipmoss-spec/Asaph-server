import { useCallback, useEffect, useRef, useState } from "react";
import { Check, Copy, Download, Link2, Trash2, Upload } from "lucide-react";
import { cn } from "@/lib/cn";
import { UserButton } from "@/lib/auth/gates";
import {
  formatBytes,
  formatClock,
  formatDuration,
  useServer,
  type LogLine,
  type Note,
} from "@/lib/server-store";

type View = "status" | "files" | "notes" | "log";

const VIEWS: { id: View; label: string }[] = [
  { id: "status", label: "Status" },
  { id: "files", label: "Files" },
  { id: "notes", label: "Notes" },
  { id: "log", label: "Log" },
];

const MAX_UPLOAD_BYTES = 500 * 1024 * 1024;
const DEVELOPER_NAME = "Gitz Note";

type CloudApp = {
  id: string;
  name: string;
  version: string;
  size: string;
  downloadUrl: string;
  apkName: string;
  whatsNew: string;
  tagline: string;
  description: string;
  developer: string;
};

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
              text: "Local vault could not be opened (cloud files still work).",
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
        <div className="flex flex-col items-end gap-2">
          <p className="inline-flex h-8 items-center gap-2 rounded-sm border border-line bg-surface px-3 text-xs font-medium text-fg">
            <span className={cn("size-1.5 rounded-full bg-ok", online && "live-dot")} aria-hidden />
            {online ? "Live" : "Local"}
          </p>
          <UserButton />
        </div>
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
  const published = String(import.meta.env.VITE_PUBLIC_HOSTNAME ?? "").trim();
  if (published) return `https://${published}`;
  if (typeof window === "undefined") return "";
  return window.location.origin;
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
      window.setTimeout(() => setCopied(false), 1500);
    } catch {
      /* ignore */
    }
  }

  if (!href) return null;
  return (
    <button
      type="button"
      onClick={() => void copy()}
      className="press mt-3 inline-flex items-center gap-2 rounded-sm border border-line bg-surface px-3 py-2 text-xs text-fg"
    >
      {copied ? <Check className="size-3.5 text-ok" /> : <Link2 className="size-3.5" />}
      {copied ? "Copied link" : href.replace(/^https?:\/\//, "")}
    </button>
  );
}

function Status() {
  const bootedAt = useServer((state) => state.bootedAt);
  const notes = useServer((state) => state.notes);
  const logs = useServer((state) => state.logs);
  const online = useServer((state) => state.online);
  const [now, setNow] = useState(0);
  const [cores, setCores] = useState(0);
  const [appCount, setAppCount] = useState<number | null>(null);

  useEffect(() => {
    const tick = () => setNow(Date.now());
    tick();
    const id = window.setInterval(tick, 1000);
    setCores(navigator.hardwareConcurrency || 0);
    void fetch("/api/apps")
      .then((r) => r.json())
      .then((data) => setAppCount(Array.isArray(data?.apps) ? data.apps.length : 0))
      .catch(() => setAppCount(null));
    return () => window.clearInterval(id);
  }, []);

  const recent = [...logs].reverse().slice(0, 4);

  return (
    <section className="space-y-5">
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <Stat label="Uptime" value={now && bootedAt ? formatDuration(now - bootedAt) : "—"} />
        <Stat label="Cloud apps" value={appCount === null ? "…" : String(appCount)} />
        <Stat label="Notes" value={String(notes.length)} />
        <Stat label="Cores" value={cores ? String(cores) : "—"} />
      </div>

      <div className="rounded-lg border border-line bg-surface p-4">
        <p className="text-sm font-medium text-fg">Public API</p>
        <p className="mt-1 text-xs text-muted">
          {online
            ? "GET /api/apps is open for your app store. Dashboard requires sign-in."
            : "Offline — cloud catalog may still be reachable."}
        </p>
        <ServerLink />
      </div>

      {recent.length > 0 && (
        <div>
          <p className="text-xs font-medium text-faint">Recent log</p>
          <ul className="mt-2 space-y-1 font-mono text-xs">
            {recent.map((line) => (
              <li key={line.id} className="flex gap-2 text-muted">
                <span className="tabular-nums text-faint">{formatClock(line.at)}</span>
                <span className="min-w-0 truncate">{line.text}</span>
              </li>
            ))}
          </ul>
        </div>
      )}
    </section>
  );
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-lg border border-line bg-surface px-3 py-3">
      <p className="text-xs text-faint">{label}</p>
      <p className="mt-1 text-lg font-medium tabular-nums text-fg">{value}</p>
    </div>
  );
}

function Files() {
  const [apps, setApps] = useState<CloudApp[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [name, setName] = useState("");
  const [version, setVersion] = useState("1.0.0");
  const [whatsNew, setWhatsNew] = useState("");
  const [file, setFile] = useState<File | null>(null);
  const [busy, setBusy] = useState(false);
  const [progress, setProgress] = useState<string | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const screenshotInputRef = useRef<HTMLInputElement | null>(null);
  const [screenshots, setScreenshots] = useState<File[]>([]);

  const refresh = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch("/api/apps");
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(typeof data?.error === "string" ? data.error : `Failed (${res.status})`);
      const list = Array.isArray(data?.apps) ? data.apps : [];
      setApps(
        list.map((a: Record<string, unknown>) => ({
          id: String(a.id),
          name: String(a.name),
          version: String(a.version ?? "1.0.0"),
          size: String(a.size ?? ""),
          downloadUrl: String(a.downloadUrl ?? a.download_url ?? ""),
          apkName: String(a.apkName ?? a.apk_name ?? ""),
          whatsNew: String(a.whatsNew ?? a.whats_new ?? ""),
          tagline: String(a.tagline ?? ""),
          description: String(a.description ?? ""),
          developer: String(a.developer ?? DEVELOPER_NAME),
        })),
      );
    } catch {
      setError("Could not load cloud apps.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  async function publish() {
    if (!name.trim()) {
      setError("App name is required.");
      return;
    }
    if (!file) {
      setError("Choose an APK (or any file) to upload.");
      return;
    }
    if (file.size > MAX_UPLOAD_BYTES) {
      setError(`File is too large. Max is ${formatBytes(MAX_UPLOAD_BYTES)}.`);
      return;
    }

    setBusy(true);
    setError(null);
    setProgress("Requesting upload slot…");

    try {
      const slotRes = await fetch("/api/upload-url", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          filename: file.name,
          contentType: file.type || "application/vnd.android.package-archive",
        }),
      });
      const slot = await slotRes.json();
      if (!slotRes.ok || !slot.signedUrl) {
        throw new Error(slot.error || "Could not get upload URL");
      }

      setProgress(`Uploading ${formatBytes(file.size)}…`);
      const putRes = await fetch(slot.signedUrl, {
        method: "PUT",
        headers: {
          "content-type": file.type || "application/octet-stream",
        },
        body: file,
      });
      if (!putRes.ok) {
        throw new Error(`Upload failed (${putRes.status})`);
      }

      const publicUrl = String(slot.publicUrl);
      const sizeLabel = formatBytes(file.size);

      setProgress("Saving catalog entry…");
      const screenshotUrls: string[] = [];
      for (let i = 0; i < screenshots.length; i += 1) {
        const shot = screenshots[i];
        setProgress(`Uploading screenshot ${i + 1} of ${screenshots.length}…`);
        const shotSlotRes = await fetch("/api/upload-url", {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({
            filename: shot.name,
            folder: "screenshots",
          }),
        });
        const shotSlot = await shotSlotRes.json();
        if (!shotSlotRes.ok || !shotSlot.signedUrl) {
          throw new Error(shotSlot.error || "Could not get screenshot upload URL");
        }
        const shotPutRes = await fetch(shotSlot.signedUrl, {
          method: "PUT",
          headers: {
            "content-type": shot.type || "application/octet-stream",
          },
          body: shot,
        });
        if (!shotPutRes.ok) {
          throw new Error(`Screenshot upload failed (${shotPutRes.status})`);
        }
        if (shotSlot.publicUrl) {
          screenshotUrls.push(String(shotSlot.publicUrl));
        }
      }

      const entry = {
        name: name.trim(),
        version: version.trim() || "1.0.0",
        whatsNew: whatsNew.trim(),
        description: whatsNew.trim() || name.trim(),
        tagline: whatsNew.trim().slice(0, 120) || name.trim(),
        size: sizeLabel,
        downloadUrl: publicUrl,
        apkName: file.name,
        screenshots: screenshotUrls,
        developer: DEVELOPER_NAME,
        category: "Utilities",
        price: "Free",
      };

      const saveRes = await fetch("/api/apps", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(entry),
      });
      const saved = await saveRes.json();
      if (!saveRes.ok) {
        throw new Error(saved.error || "Could not save app entry");
      }

      setName("");
      setVersion("1.0.0");
      setWhatsNew("");
      setFile(null);
      if (inputRef.current) inputRef.current.value = "";
      setScreenshots([]);
      if (screenshotInputRef.current) screenshotInputRef.current.value = "";
      setProgress(null);
      await refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Publish failed");
      setProgress(null);
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="space-y-6">
      <div className="rounded-lg border border-line bg-surface p-4 space-y-3">
        <p className="text-sm font-medium text-fg">Publish to cloud</p>
        <p className="text-xs text-muted">
          Files go to Supabase Storage (bucket <code className="text-fg">asaph-apks</code>).
          Developer: <span className="text-fg">{DEVELOPER_NAME}</span>. Limit{" "}
          {formatBytes(MAX_UPLOAD_BYTES)}.
        </p>

        <label className="block">
          <span className="text-xs font-medium text-faint">App name</span>
          <input
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="My App"
            className="mt-1 h-11 w-full rounded-sm border border-line bg-subtle px-3 text-sm text-fg"
          />
        </label>

        <label className="block">
          <span className="text-xs font-medium text-faint">Version</span>
          <input
            value={version}
            onChange={(e) => setVersion(e.target.value)}
            placeholder="1.0.0"
            className="mt-1 h-11 w-full rounded-sm border border-line bg-subtle px-3 text-sm text-fg"
          />
        </label>

        <label className="block">
          <span className="text-xs font-medium text-faint">Release notes</span>
          <textarea
            value={whatsNew}
            onChange={(e) => setWhatsNew(e.target.value)}
            rows={3}
            placeholder="What’s new in this build…"
            className="mt-1 w-full rounded-sm border border-line bg-subtle px-3 py-2 text-sm text-fg"
          />
        </label>

        <div className="flex flex-wrap items-center gap-3">
          <input
            ref={inputRef}
            type="file"
            accept=".apk,application/vnd.android.package-archive,*/*"
            className="text-sm text-muted file:mr-3 file:rounded-sm file:border-0 file:bg-subtle file:px-3 file:py-2 file:text-sm file:font-medium file:text-fg"
            onChange={(e) => setFile(e.target.files?.[0] ?? null)}
          />
          {file && (
            <span className="text-xs text-muted">
              {file.name} · {formatBytes(file.size)}
            </span>
          )}
        </div>

        <div className="space-y-2">
          <div className="flex flex-wrap items-center gap-3">
            <input
              ref={screenshotInputRef}
              type="file"
              accept="image/*"
              multiple
              className="text-sm text-muted file:mr-3 file:rounded-sm file:border-0 file:bg-subtle file:px-3 file:py-2 file:text-sm file:font-medium file:text-fg"
              onChange={(e) => setScreenshots(Array.from(e.target.files ?? []))}
            />
            {screenshots.length > 0 && (
              <button
                type="button"
                className="text-xs text-muted underline"
                onClick={() => {
                  setScreenshots([]);
                  if (screenshotInputRef.current) screenshotInputRef.current.value = "";
                }}
              >
                Clear ({screenshots.length})
              </button>
            )}
          </div>
          {screenshots.length > 0 && (
            <p className="text-xs text-muted">
              Optional screenshots: {screenshots.map((s) => s.name).join(", ")}
            </p>
          )}
        </div>

        {error && <p className="text-sm text-warn">{error}</p>}
        {progress && <p className="text-sm text-muted">{progress}</p>}

        <button
          type="button"
          disabled={busy}
          onClick={() => void publish()}
          className="press inline-flex h-11 items-center gap-2 rounded-lg bg-accent px-4 text-sm font-medium text-accent-fg disabled:opacity-60"
        >
          <Upload className="size-4" />
          {busy ? "Publishing…" : "Publish"}
        </button>
      </div>

      <div>
        <p className="text-sm font-medium text-fg">Cloud catalog</p>
        {loading ? (
          <p className="mt-3 text-sm text-muted">Loading…</p>
        ) : apps.length === 0 ? (
          <p className="mt-3 text-sm text-muted">No apps published yet.</p>
        ) : (
          <ul className="mt-3 space-y-2">
            {apps.map((app) => (
              <CloudAppRow key={app.id} app={app} onChanged={() => void refresh()} />
            ))}
          </ul>
        )}
      </div>
    </section>
  );
}

function CloudAppRow({ app, onChanged }: { app: CloudApp; onChanged: () => void }) {
  const [copied, setCopied] = useState(false);
  const [confirm, setConfirm] = useState(false);

  async function copyUrl() {
    if (!app.downloadUrl) return;
    try {
      await navigator.clipboard.writeText(app.downloadUrl);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1500);
    } catch {
      /* ignore */
    }
  }

  return (
    <li className="flex items-start gap-3 rounded-lg border border-line bg-surface p-3">
      <div className="min-w-0 flex-1">
        <p className="truncate text-sm font-medium text-fg">
          {app.name}{" "}
          <span className="font-normal text-faint">v{app.version}</span>
        </p>
        <p className="mt-0.5 text-xs text-muted">
          {app.developer} · {app.size || "—"}
          {app.apkName ? ` · ${app.apkName}` : ""}
        </p>
        {app.whatsNew ? (
          <p className="mt-1 line-clamp-2 text-xs text-faint">{app.whatsNew}</p>
        ) : null}
      </div>
      <div className="flex shrink-0 items-center gap-1">
        <button
          type="button"
          className="press grid size-10 place-items-center text-muted"
          aria-label="Copy download URL"
          onClick={() => void copyUrl()}
          title="Copy download URL"
        >
          {copied ? <Check className="size-4 text-ok" /> : <Copy className="size-4" />}
        </button>
        {app.downloadUrl ? (
          <a
            href={app.downloadUrl}
            target="_blank"
            rel="noreferrer"
            className="press grid size-10 place-items-center text-muted"
            aria-label={`Download ${app.name}`}
          >
            <Download className="size-4" />
          </a>
        ) : null}
        {confirm ? (
          <button
            type="button"
            className="press h-10 rounded-sm bg-warn/15 px-2 text-xs font-medium text-warn"
            onClick={() => {
              void (async () => {
                try {
                  await fetch("/api/apps", {
                    method: "DELETE",
                    headers: { "content-type": "application/json" },
                    body: JSON.stringify({ id: app.id }),
                  });
                } catch {
                  /* ignore */
                }
                setConfirm(false);
                onChanged();
              })();
            }}
          >
            Confirm
          </button>
        ) : (
          <button
            type="button"
            className="press grid size-10 place-items-center text-muted"
            aria-label={`Remove ${app.name}`}
            onClick={() => setConfirm(true)}
          >
            <Trash2 className="size-4" />
          </button>
        )}
      </div>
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
      <div className="rounded-lg border border-line bg-surface p-4 space-y-3">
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
            rows={4}
            placeholder="Write something…"
            className="mt-1 w-full rounded-sm border border-line bg-subtle px-3 py-2 text-sm text-fg placeholder:text-faint"
          />
        </label>
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            className="press h-10 rounded-sm bg-accent px-4 text-sm font-medium text-accent-fg text-slate-950"
            onClick={() => {
              void saveNote(draft.title, draft.body, draft.id);
              setDraft({ title: "", body: "" });
              setConfirm(false);
            }}
          >
            Save
          </button>
          {draft.id &&
            (confirm ? (
              <button
                type="button"
                className="press h-10 rounded-sm border border-warn px-4 text-sm font-medium text-warn"
                onClick={() => {
                  void deleteNote(draft.id!);
                  setDraft({ title: "", body: "" });
                  setConfirm(false);
                }}
              >
                Confirm delete
              </button>
            ) : (
              <button
                type="button"
                className="press h-10 rounded-sm border border-line px-4 text-sm text-muted"
                onClick={() => setConfirm(true)}
              >
                Delete
              </button>
            ))}
        </div>
      </div>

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
                  "w-full rounded-lg border px-3 py-3 text-left",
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
