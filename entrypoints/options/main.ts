import { createApp } from "vue";
import "../style.css";
import App from "./App.vue";
import { initializeLanguage } from "../../lib/ui";
void initializeLanguage().then(() => createApp(App).mount("#app"));
