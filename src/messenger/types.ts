/** Tin nhắn văn bản khách gửi tới Fanpage. psid = Page-Scoped ID của khách. */
export interface IncomingText {
  psid: string;
  text: string;
}

/** Kết quả xử lý: reply để gửi lại cho khách, handoff = chuyển cho người thật. */
export interface HandlerResult {
  reply?: string;
  handoff?: boolean;
}

export type MessageHandler = (msg: IncomingText) => Promise<HandlerResult>;

/** Hàm gửi tin văn bản cho khách (mặc định gọi Send API). */
export type SendText = (psid: string, text: string) => Promise<void>;

/** Bộ xử lý mặc định: lặp lại tin của khách. */
export const echoHandler: MessageHandler = async ({ text }) => ({ reply: text });
