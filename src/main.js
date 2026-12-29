// src/main.js
import { createApp } from 'vue'
import App from './App.vue'
import router from './Router/index.js';
import ToastPlugin from 'vue-toast-notification'
import 'vue-toast-notification/dist/theme-bootstrap.css'

// import { createApp } from 'https://unpkg.com/vue@3/dist/vue.esm-browser.js';

const app = createApp(App)
app.use(ToastPlugin, {
    position: 'top-right',
    duration: 3000,
})

app.use(router)
app.mount('#app')   