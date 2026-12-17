import { createApp } from "./app.js";
import { loadConfig } from "./config.js";
import { createSendText } from "./messenger/sendApi.js";

const config = loadConfig();
const app = createApp({
  verifyToken: config.verifyToken,
  appSecret: config.appSecret,
  sendText: createSendText(config),
});

app.listen(config.port, () => {
  console.info(`Bot Messenger đang chạy ở cổng ${config.port} (webhook: /webhook)`);
});
