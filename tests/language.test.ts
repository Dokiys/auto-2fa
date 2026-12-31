import { expect, it } from "vitest";
import { choiceText, digitsText, resolveLanguage } from "../lib/language";
import { translate } from "../lib/messages";

it("selects Chinese in Chinese UI variants and English for unsupported locales", () => {
  for (const language of ["zh", "zh-CN", "zh_Hans", "zh-TW"])
    expect(resolveLanguage("auto", language)).toBe("zh-CN");
  for (const language of ["en-US", "ja", "fr-CA", ""])
    expect(resolveLanguage("auto", language)).toBe("en");
  expect(resolveLanguage("en", "zh-CN")).toBe("en");
  expect(resolveLanguage("zh-CN", "en-US")).toBe("zh-CN");
});
it("preserves user labels literally while substituting translated values", () => {
  expect(translate("en", "editName", "$1 / $$ / <script>")).toBe(
    "Edit $1 / $$ / <script>",
  );
  expect(translate("zh-CN", "imported", 2, 3)).toBe(
    "已导入 2 个账号，跳过 3 个重复项。",
  );
});
it("shows the destination including the HTTPS port on first use", () => {
  expect(choiceText("en", true, "example.test:8888")).toBe(
    "Select and link to example.test:8888",
  );
  expect(choiceText("zh-CN", true, "example.test:8888")).toBe(
    "选择并绑定到 example.test:8888",
  );
  expect(digitsText("en", 8)).toBe("8-digit code");
});
