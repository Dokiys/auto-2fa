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
it("rejects wildcard host grants before and after URL normalization", () => {
  for (const host of ["*.example.net", "＊.example.net", "＊"])
    expect(() => origin("https://" + host)).toThrow();
});
it("changes exactly at a period boundary", async () => {
  const a = parse(uri);
  expect(await code(a, 30000)).toBe(await code(a, 59999));
  expect(await code(a, 60000)).not.toBe(await code(a, 59999));
});
it("rejects ambiguous backup parameters instead of silently choosing a secret", () => {
  for (const extra of [
    "&secret=MY",
    "&%73ecret=MY",
    "&issuer=Other",
    "&digits=6&digits=8",
    "&period=30&period=60",
    "&algorithm=SHA1&algorithm=SHA512",
    "#fragment",
  ]) {
    expect(() => parse(uri + extra)).toThrow();
  }
});
it("rejects hidden breaks and direction overrides in account labels", () => {
  for (const hidden of ["%00", "%0D", "%E2%80%AE", "%E2%80%A8", "%E2%81%A6"]) {
    expect(() =>
      parse(uri.replace("Dokiys", "Alice" + hidden + "Bob")),
    ).toThrow();
  }
});
it("preserves non-ASCII labels and URL metacharacters without restoring sites", () => {
  const account = parse(
    "otpauth://totp/Example:%E6%9D%8E%2B%25%40example.com?secret=MY&issuer=R%26D%20%2B%20QA&sites=https%3A%2F%2Ftest.example",
  );
  expect(account).toMatchObject({
    issuer: "R&D + QA",
    name: "李+%@example.com",
    sites: [],
  });
  expect(parse(serialize(account))).toEqual({
    ...account,
    id: expect.any(String),
  });
});

it("only accepts plain decimal TOTP options and syntactically valid Base32 padding", () => {
  for (const option of [
    "&digits=6e0",
    "&period=0x1e",
    "&period=30.0",
    "&algorithm=",
  ]) {
    expect(() => parse(uri + option)).toThrow();
  }
  expect(() => decode("MY=======")).toThrow();
  expect(decode("MY======")).toEqual(decode("MY"));
});
it("does not silently normalize paths, wildcards or credentials into grants", () => {
  for (const s of [
    "https://example.test/path/..",
    "https://example.test/?",
    "https://example.test/#",
    "https://@example.test",
    "https://%2A.example.test",
    "https:\\\\example.test",
    "https://exam\tple.test",
  ]) {
    expect(() => origin(s)).toThrow();
  }
});
