import type { SendText } from "./types.js";

/** Tạo hàm gửi tin văn bản qua Messenger Send API. */
export function createSendText(opts: {
  pageAccessToken: string;
  graphApiVersion: string;
  fetchImpl?: typeof fetch;
}): SendText {
  const doFetch = opts.fetchImpl ?? fetch;
  const url = `https://graph.facebook.com/${opts.graphApiVersion}/me/messages`;
  return async (psid, text) => {
    const res = await doFetch(`${url}?access_token=${encodeURIComponent(opts.pageAccessToken)}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        recipient: { id: psid },
        messaging_type: "RESPONSE",
        message: { text },
      }),
    });
    if (!res.ok) {
      throw new Error(`Send API lỗi ${res.status}: ${await res.text()}`);
    }
  };
}
