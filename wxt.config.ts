import { defineConfig } from "wxt";
import tailwind from "@tailwindcss/vite";
export default defineConfig({
  modules: ["@wxt-dev/module-vue"],
  vite: () => ({ plugins: [tailwind()] }),
  manifest: {
    icons: { 16: "16.png", 32: "32.png", 48: "48.png", 128: "128.png" },
    name: "Auto 2FA",
    description: "本地生成动态验证码，点击输入框选择账号填充。",
    options_ui: { page: "options.html", open_in_tab: true },
    permissions: ["activeTab", "scripting"],
    optional_host_permissions: ["https://*/*"],
  },
});
