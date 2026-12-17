import { createHmac } from "node:crypto";
import request from "supertest";
import { describe, expect, it, vi } from "vitest";
import { createApp } from "../src/app.js";
import { createSendText } from "../src/messenger/sendApi.js";

const APP_SECRET = "test-secret";
const VERIFY_TOKEN = "test-verify";
const silent = { info: () => {}, error: () => {} };

function sign(body: string, secret = APP_SECRET) {
  return "sha256=" + createHmac("sha256", secret).update(body).digest("hex");
}

function textEvent(psid: string, text: string, extra: Record<string, unknown> = {}) {
  return JSON.stringify({
    object: "page",
    entry: [{ id: "PAGE", time: 1, messaging: [{ sender: { id: psid }, recipient: { id: "PAGE" }, message: { mid: "m1", text, ...extra } }] }],
  });
}

function makeApp(overrides: Partial<Parameters<typeof createApp>[0]> = {}) {
  const sendText = vi.fn(async () => {});
  const app = createApp({ verifyToken: VERIFY_TOKEN, appSecret: APP_SECRET, sendText, logger: silent, ...overrides });
  return { app, sendText };
}

describe("GET /webhook (xác minh)", () => {
  it("trả về hub.challenge khi token đúng", async () => {
    const { app } = makeApp();
    const res = await request(app).get("/webhook").query({ "hub.mode": "subscribe", "hub.verify_token": VERIFY_TOKEN, "hub.challenge": "12345" });
    expect(res.status).toBe(200);
    expect(res.text).toBe("12345");
  });

  it("từ chối khi token sai", async () => {
    const { app } = makeApp();
    const res = await request(app).get("/webhook").query({ "hub.mode": "subscribe", "hub.verify_token": "sai", "hub.challenge": "12345" });
    expect(res.status).toBe(403);
  });
});

describe("POST /webhook (nhận tin)", () => {
  it("echo lại tin nhắn văn bản", async () => {
    const { app, sendText } = makeApp();
    const body = textEvent("USER1", "Xin chào shop");
    const res = await request(app).post("/webhook").set("Content-Type", "application/json").set("X-Hub-Signature-256", sign(body)).send(body);
    expect(res.status).toBe(200);
    expect(sendText).toHaveBeenCalledWith("USER1", "Xin chào shop");
  });

  it("từ chối chữ ký sai hoặc thiếu", async () => {
    const { app, sendText } = makeApp();
    const body = textEvent("USER1", "hi");
    const bad = await request(app).post("/webhook").set("Content-Type", "application/json").set("X-Hub-Signature-256", sign(body, "khac")).send(body);
    const none = await request(app).post("/webhook").set("Content-Type", "application/json").send(body);
    expect(bad.status).toBe(403);
    expect(none.status).toBe(403);
    expect(sendText).not.toHaveBeenCalled();
  });

  it("bỏ qua tin echo của chính Fanpage", async () => {
    const { app, sendText } = makeApp();
    const body = textEvent("PAGE", "tin của page", { is_echo: true });
    const res = await request(app).post("/webhook").set("Content-Type", "application/json").set("X-Hub-Signature-256", sign(body)).send(body);
    expect(res.status).toBe(200);
    expect(sendText).not.toHaveBeenCalled();
  });

  it("dùng handler tùy chỉnh và không gửi khi không có reply", async () => {
    const handler = vi.fn(async () => ({ handoff: true }));
    const { app, sendText } = makeApp({ handler });
    const body = textEvent("USER2", "cho gặp nhân viên");
    const res = await request(app).post("/webhook").set("Content-Type", "application/json").set("X-Hub-Signature-256", sign(body)).send(body);
    expect(res.status).toBe(200);
    expect(handler).toHaveBeenCalledWith({ psid: "USER2", text: "cho gặp nhân viên" });
    expect(sendText).not.toHaveBeenCalled();
  });
});

describe("Tin echo của Fanpage", () => {
  it("gọi onPageEcho với psid của khách", async () => {
    const onPageEcho = vi.fn();
    const { app, sendText } = makeApp({ onPageEcho });
    const body = JSON.stringify({
      object: "page",
      entry: [{ messaging: [{ sender: { id: "PAGE" }, recipient: { id: "USER3" }, message: { text: "nhân viên trả lời", is_echo: true, app_id: 123 } }] }],
    });
    const res = await request(app).post("/webhook").set("Content-Type", "application/json").set("X-Hub-Signature-256", sign(body)).send(body);
    expect(res.status).toBe(200);
    expect(onPageEcho).toHaveBeenCalledWith({ psid: "USER3", text: "nhân viên trả lời", appId: "123" });
    expect(sendText).not.toHaveBeenCalled();
  });
});

describe("Send API", () => {
  it("gọi Graph API đúng định dạng", async () => {
    const fetchImpl = vi.fn(async () => new Response("{}", { status: 200 }));
    const send = createSendText({ pageAccessToken: "TOKEN", graphApiVersion: "v26.0", fetchImpl });
    await send("USER1", "chào");
    const [url, init] = fetchImpl.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe("https://graph.facebook.com/v26.0/me/messages?access_token=TOKEN");
    expect(JSON.parse(init.body as string)).toEqual({ recipient: { id: "USER1" }, messaging_type: "RESPONSE", message: { text: "chào" } });
  });

  it("báo lỗi khi Graph API trả lỗi", async () => {
    const fetchImpl = vi.fn(async () => new Response("bad", { status: 400 }));
    const send = createSendText({ pageAccessToken: "T", graphApiVersion: "v26.0", fetchImpl });
    await expect(send("U", "x")).rejects.toThrow("400");
  });
});
