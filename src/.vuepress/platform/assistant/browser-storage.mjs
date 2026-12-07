let opening;
function database() {
  opening ??= new Promise((resolve, reject) => {
    const request = indexedDB.open("avalanche-blog-assistant-v1", 1);
    request.onupgradeneeded = () => {
      request.result.createObjectStore("config");
      request.result.createObjectStore("chats", { keyPath: "id" });
    };
    request.onsuccess = () => {
      request.result.onversionchange = () => { request.result.close(); opening = undefined; };
      resolve(request.result);
    };
    request.onerror = () => reject(request.error);
  }).catch((error) => { opening = undefined; throw error; });
  return opening;
}

export async function readLocal(table, key) {
  const db = await database();
  return new Promise((resolve, reject) => {
    const store = db.transaction(table).objectStore(table);
    const pending = key === undefined ? store.getAll() : store.get(key);
    pending.onsuccess = () => resolve(pending.result);
    pending.onerror = () => reject(pending.error);
  });
}

export async function updateLocal(table, key, edit) {
  const db = await database();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(table, "readwrite");
    const store = tx.objectStore(table);
    const current = store.get(key);
    let next;
    let failed;
    current.onsuccess = () => {
      try {
        next = edit(current.result);
        if (next === undefined) store.delete(key);
        else if (table === "config") store.put(next, key);
        else store.put(next);
      } catch (error) {
        failed = error;
        tx.abort();
      }
    };
    tx.oncomplete = () => resolve(next);
    tx.onabort = () => reject(failed ?? tx.error ?? Error("浏览器存储操作已取消。"));
  });
}
