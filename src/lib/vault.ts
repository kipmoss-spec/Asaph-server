export type VaultRecord = {
  id: string;
  name: string;
  type: string;
  size: number;
  addedAt: number;
  blob: Blob;
};

const DB_NAME = "asaph-vault";
const STORE = "files";

function openDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, 1);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE)) {
        db.createObjectStore(STORE, { keyPath: "id" });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error ?? new Error("Could not open the vault"));
  });
}

function request<T>(req: IDBRequest<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error ?? new Error("Vault request failed"));
  });
}

async function withStore<T>(
  mode: IDBTransactionMode,
  run: (store: IDBObjectStore) => Promise<T>,
): Promise<T> {
  const db = await openDb();
  try {
    const tx = db.transaction(STORE, mode);
    const done = new Promise<void>((resolve, reject) => {
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error ?? new Error("Vault transaction failed"));
      tx.onabort = () => reject(tx.error ?? new Error("Vault transaction aborted"));
    });
    const result = await run(tx.objectStore(STORE));
    await done;
    return result;
  } finally {
    db.close();
  }
}

export async function listFiles(): Promise<VaultRecord[]> {
  const rows = await withStore("readonly", (store) => request<VaultRecord[]>(store.getAll()));
  return rows.sort((a, b) => b.addedAt - a.addedAt);
}

export async function saveFile(input: {
  name: string;
  type: string;
  blob: Blob;
}): Promise<VaultRecord> {
  const existing = await listFiles();
  const prior = existing.find((file) => file.name === input.name);
  const record: VaultRecord = {
    id: prior?.id ?? crypto.randomUUID(),
    name: input.name,
    type: input.type || "application/octet-stream",
    size: input.blob.size,
    addedAt: Date.now(),
    blob: input.blob,
  };
  await withStore("readwrite", async (store) => {
    await request(store.put(record));
  });
  return record;
}

export async function deleteFile(id: string): Promise<void> {
  await withStore("readwrite", async (store) => {
    await request(store.delete(id));
  });
}
