import express, { type Request } from "express";
import { verifySignature } from "./messenger/signature.js";
import { echoHandler, type MessageHandler, type SendText } from "./messenger/types.js";

export interface AppOptions {
  verifyToken: string;
  appSecret: string;
  sendText: SendText;
  handler?: MessageHandler;
  logger?: Pick<Console, "info" | "error">;
}

type RawRequest = Request & { rawBody?: Buffer };

// Dạng rút gọn của payload webhook Messenger (chỉ phần cần dùng).
interface MessagingEvent {
  sender?: { id?: string };
  message?: { text?: string; is_echo?: boolean };
}
interface WebhookBody {
  object?: string;
  entry?: { messaging?: MessagingEvent[] }[];
}

export function createApp(opts: AppOptions) {
  const handler = opts.handler ?? echoHandler;
  const log = opts.logger ?? console;
  const app = express();

  // Giữ body gốc để kiểm chữ ký.
  app.use(
    express.json({
      verify: (req, _res, buf) => {
        (req as RawRequest).rawBody = buf;
      },
    }),
  );

  app.get("/health", (_req, res) => {
    res.json({ ok: true });
  });

  // Bước xác minh khi đăng ký Webhook trên Meta.
  app.get("/webhook", (req, res) => {
    const mode = req.query["hub.mode"];
    const token = req.query["hub.verify_token"];
    const challenge = req.query["hub.challenge"];
    if (mode === "subscribe" && token === opts.verifyToken && typeof challenge === "string") {
      res.status(200).type("text/plain").send(challenge);
      return;
    }
    res.sendStatus(403);
  });

  // Nhận sự kiện tin nhắn.
  app.post("/webhook", async (req, res) => {
    const raw = (req as RawRequest).rawBody ?? Buffer.alloc(0);
    if (!verifySignature(raw, req.get("x-hub-signature-256"), opts.appSecret)) {
      res.sendStatus(403);
      return;
    }
    const body = req.body as WebhookBody;
    if (body.object !== "page") {
      res.sendStatus(404);
      return;
    }

    // Meta yêu cầu trả 200 nhanh; xử lý tin trước rồi trả lời trong cùng request
    // vẫn ổn với bot nhỏ. Nếu sau này xử lý lâu (AI), nên chuyển sang hàng đợi.
    const events = (body.entry ?? []).flatMap((e) => e.messaging ?? []);
    for (const ev of events) {
      const psid = ev.sender?.id;
      const text = ev.message?.text;
      if (!psid || !text || ev.message?.is_echo) continue;
      try {
        const result = await handler({ psid, text });
        if (result.reply) await opts.sendText(psid, result.reply);
        if (result.handoff) log.info(`[handoff] khách ${psid} cần người thật hỗ trợ`);
      } catch (err) {
        log.error(`Lỗi xử lý tin từ ${psid}:`, err);
      }
    }
    res.status(200).send("EVENT_RECEIVED");
  });

  return app;
}
