let opening;
const TABLE = "drafts";
function openDatabase() {
  if (!opening) opening = new Promise((resolve, reject) => {
    const request = indexedDB.open("avalanche-blog-note-editor-v1", 1);
    request.onupgradeneeded = () => request.result.createObjectStore(TABLE, { keyPath: "source" });
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  }).catch((error) => { opening = undefined; throw error; });
  return opening;
}

async function read(method, key) {
  const db = await openDatabase();
  return new Promise((resolve, reject) => {
    const store = db.transaction(TABLE).objectStore(TABLE);
    const request = key === undefined ? store[method]() : store[method](key);
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}
export const listDrafts = () => read("getAllKeys");
export const getDraft = (source) => read("get", source);

// A single read/write transaction prevents an older tab replacing a newer draft.
export async function saveDraft(draft, remove = false) {
  const db = await openDatabase();
  const revision = crypto.randomUUID();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(TABLE, "readwrite");
    const store = tx.objectStore(TABLE);
    const current = store.get(draft.source);
    let conflict = false;
    current.onsuccess = () => {
      if ((current.result?.revision ?? null) !== draft.revision) {
        conflict = true;
        tx.abort();
      } else if (remove) store.delete(draft.source);
      else store.put({ ...draft, revision });
    };
    tx.oncomplete = () => resolve(revision);
    tx.onabort = () => reject(conflict ? Error("另一标签页已修改此草稿。请先导出当前版本，再重新打开。") : tx.error);
    tx.onerror = () => reject(tx.error);
  });
}
