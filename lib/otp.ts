export type Account = {
  id: string;
  issuer: string;
  name: string;
  secret: string;
  algorithm: string;
  digits: number;
  period: number;
  sites: string[];
};
const alphabet = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567";
export function decode(value: string) {
  const s = value.toUpperCase().replace(/[\s-]/g, "").replace(/=+$/, "");
  if (!s || /[^A-Z2-7]/.test(s) || [1, 3, 6].includes(s.length % 8))
    throw Error("Base32 密钥格式不正确");
  let n = 0,
    bits = 0;
  const bytes = [];
  for (const c of s) {
    n = (n << 5) | alphabet.indexOf(c);
    bits += 5;
    if (bits >= 8) {
      bits -= 8;
      bytes.push((n >>> bits) & 255);
    }
  }
  if (n & ((1 << bits) - 1)) throw Error("Base32 密钥末尾无效");
  return new Uint8Array(bytes);
}
export function origin(s: string) {
  const u = new URL(s.includes("://") ? s : "https://" + s);
  if (u.hostname.includes("*")) throw Error("不支持通配符");
  if (
    u.protocol !== "https:" ||
    u.username ||
    u.password ||
    u.pathname !== "/" ||
    u.search ||
    u.hash
  )
    throw Error("请填写 HTTPS 网站地址，不含路径");
  return u.origin;
}
export function validate(a: Account): Account {
  decode(a.secret);
  if (!a.name.trim() || /[\r\n:]/.test(a.name + a.issuer))
    throw Error("请填写账号，名称不能包含冒号或换行");
  if (
    !["SHA1", "SHA256", "SHA512"].includes(a.algorithm) ||
    ![6, 7, 8].includes(a.digits) ||
    !Number.isSafeInteger(a.period) ||
    a.period < 1 ||
    a.period > 86400
  )
    throw Error("不支持的算法、位数或周期");
  return {
    ...a,
    secret: a.secret.toUpperCase().replace(/[\s=-]/g, ""),
    sites: [...new Set(a.sites.map(origin))],
  };
}
export function parse(line: string) {
  const u = new URL(line.trim()),
    q = u.searchParams;
  if (
    u.protocol !== "otpauth:" ||
    u.host !== "totp" ||
    u.username ||
    u.password
  )
    throw Error("仅支持 otpauth://totp/");
  const label = decodeURIComponent(u.pathname.slice(1)),
    i = label.indexOf(":");
  return validate({
    id: crypto.randomUUID(),
    issuer: q.get("issuer") || (i < 0 ? "" : label.slice(0, i)),
    name: label.slice(i + 1).trim(),
    secret: q.get("secret") || "",
    algorithm: (q.get("algorithm") || "SHA1").toUpperCase().replace("-", ""),
    digits: Number(q.get("digits") || 6),
    period: Number(q.get("period") || 30),
    sites: [],
  });
}
export function serialize(a: Account) {
  const label = [a.issuer, a.name]
    .filter(Boolean)
    .map(encodeURIComponent)
    .join(":");
  const q = new URLSearchParams({
    secret: a.secret,
    issuer: a.issuer,
    algorithm: a.algorithm,
    digits: String(a.digits),
    period: String(a.period),
  });
  return "otpauth://totp/" + label + "?" + q;
}
export async function code(a: Account, time = Date.now()) {
  const key = await crypto.subtle.importKey(
    "raw",
    decode(a.secret),
    { name: "HMAC", hash: a.algorithm.replace("SHA", "SHA-") },
    false,
    ["sign"],
  );
  const counter = new DataView(new ArrayBuffer(8));
  counter.setBigUint64(0, BigInt(Math.floor(time / 1000 / a.period)));
  const mac = new DataView(await crypto.subtle.sign("HMAC", key, counter));
  const number =
    mac.getUint32(mac.getUint8(mac.byteLength - 1) & 15) & 0x7fffffff;
  return String(number % 10 ** a.digits).padStart(a.digits, "0");
}
