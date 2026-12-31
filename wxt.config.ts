import { defineConfig } from "wxt";
import tailwind from "@tailwindcss/vite";
export default defineConfig({
  zip: { artifactTemplate: "Auto-2FA-{{version}}{{modeSuffix}}.zip" },
  modules: ["@wxt-dev/module-vue"],
  vite: () => ({ plugins: [tailwind()] }),
  manifest: ({ command }) => ({
    icons: { 16: "16.png", 32: "32.png", 48: "48.png", 128: "128.png" },
    default_locale: "en",
    name: "__MSG_extensionName__",
    description: "__MSG_extensionDescription__",
    // The production extension needs no remote requests. Let WXT use its
    // local development server only while running the development command.
    ...(command === "build"
      ? {
          content_security_policy: {
            extension_pages:
              "default-src 'self'; script-src 'self'; object-src 'none'; connect-src 'none'; img-src 'self' data:; base-uri 'none'; frame-src 'none'; frame-ancestors 'none'; form-action 'none'",
          },
        }
      : {}),
    options_ui: { page: "options.html", open_in_tab: true },
    permissions: ["activeTab", "scripting"],
    optional_host_permissions: ["https://*/*"],
  }),
});
