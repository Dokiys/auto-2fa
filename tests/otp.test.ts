import { expect, it } from "vitest";
import { parse, serialize, code, origin, decode } from "../lib/otp";
const uri =
  "otpauth://totp/GitHub:Dokiys?secret=GEZDGNBVGY3TQOJQGEZDGNBVGY3TQOJQ&issuer=GitHub";
it("round trips a standard line without site bindings", () => {
  const a = parse(uri);
  expect(a).toMatchObject({
    name: "Dokiys",
    issuer: "GitHub",
    period: 30,
    digits: 6,
  });
  a.sites = ["https://github.com"];
  expect(parse(serialize(a))).toEqual({
    ...a,
    id: expect.any(String),
    sites: [],
  });
});
it("handles encoded labels", () => {
  const a = parse(
    uri.replace("GitHub:Dokiys", "GitHub%3A%E6%B5%8B%E8%AF%95%40a.com"),
  );
  expect(a.name).toBe("测试@a.com");
});
it("rejects unsupported input", () => {
  for (const s of ["A", "xxxxxx", "ABC0", "123"])
    expect(() => decode(s)).toThrow();
  for (const s of [
    uri.replace("totp", "hotp"),
    uri + "&period=0",
    uri + "&digits=9",
    uri + "&algorithm=md5",
  ])
    expect(() => parse(s)).toThrow();
});
it("only accepts explicit HTTPS origins", () => {
  expect(origin("GitHub.com")).toBe("https://github.com");
  expect(origin("https://example.org:8080")).toBe("https://example.org:8080");
  for (const s of [
    "http://example.org",
    "https://user@example.org",
    "example.org/path",
  ])
    expect(() => origin(s)).toThrow();
});
it.each([
  [59, "94287082"],
  [1111111109, "07081804"],
  [1111111111, "14050471"],
  [1234567890, "89005924"],
  [2000000000, "69279037"],
  [20000000000, "65353130"],
])("TOTP vector %d", async (t, value) => {
  expect(await code(parse(uri + "&digits=8"), t * 1000)).toBe(value);
});
it("rejects wildcard host grants", () => {
  expect(() => origin("https://*.example.net")).toThrow();
});
it("changes exactly at a period boundary", async () => {
  const a = parse(uri);
  expect(await code(a, 30000)).toBe(await code(a, 59999));
  expect(await code(a, 60000)).not.toBe(await code(a, 59999));
});
