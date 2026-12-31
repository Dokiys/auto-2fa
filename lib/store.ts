import type { Preference } from "./language";
import type { Account } from "./otp";
const db = new Promise<IDBDatabase>((resolve, reject) => {
  const req = indexedDB.open("auto2fa", 1);
  req.onupgradeneeded = () => req.result.createObjectStore("vault");
  req.onsuccess = () => resolve(req.result);
  req.onerror = () => reject(req.error);
});
async function read(id: string) {
  const tx = (await db).transaction("vault");
  return new Promise<any>((resolve, reject) => {
    const req = tx.objectStore("vault").get(id);
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}
async function put(id: string, data: unknown) {
  const tx = (await db).transaction("vault", "readwrite");
  return new Promise<void>((resolve, reject) => {
    tx.oncomplete = () => resolve();
    tx.onabort = () => reject(tx.error);
    tx.objectStore("vault").put(data, id);
  });
}
export async function accounts(): Promise<Account[]> {
  const data = await read("accounts");
  if (!data) return [];
  const plain = await crypto.subtle.decrypt(
    { name: "AES-GCM", iv: data.iv },
    await read("key"),
    data.body,
  );
  return JSON.parse(new TextDecoder().decode(plain));
}
export async function change(
  fn: (rows: Account[]) => Account[] | Promise<Account[]>,
) {
  await navigator.locks.request("auto2fa-write", async () => {
    const next = await fn(await accounts());
    let key = await read("key");
    if (!key) {
      key = await crypto.subtle.generateKey(
        { name: "AES-GCM", length: 256 },
        false,
        ["encrypt", "decrypt"],
      );
      await put("key", key);
    }
    const iv = crypto.getRandomValues(new Uint8Array(12));
    const body = await crypto.subtle.encrypt(
      { name: "AES-GCM", iv },
      key,
      new TextEncoder().encode(JSON.stringify(next)),
    );
    await put("accounts", { iv, body });
  });
}

export async function readLanguage(): Promise<Preference> {
  const preference = await read("language");
  return preference === "en" || preference === "zh-CN" ? preference : "auto";
}
export function saveLanguage(language: Preference) {
  return put("language", language);
}
