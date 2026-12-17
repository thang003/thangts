# Bot trả lời tin nhắn Messenger cho Fanpage

Server Node.js + TypeScript nhận tin nhắn Messenger của Fanpage qua Webhook và trả lời qua Send API.
Phiên bản đầu tiên chỉ **lặp lại (echo)** tin của khách; phần từ khóa, AI (Claude) và chuyển người thật sẽ được ghép vào qua `MessageHandler`.

## Yêu cầu

- Node.js 20 trở lên
- Một Fanpage và một App trên [Meta for Developers](https://developers.facebook.com/) có sản phẩm Messenger
- Một địa chỉ HTTPS công khai trỏ về máy chạy bot (khi thử trên máy cá nhân có thể dùng ngrok hoặc Cloudflare Tunnel)

## Cài đặt

```bash
npm install
cp .env.example .env   # rồi điền các giá trị bên dưới
npm run dev            # chạy thử, tự tải lại khi sửa code
```

Chạy thật: `npm run build && npm start`.

### Biến môi trường (`.env`)

| Biến | Lấy ở đâu |
|---|---|
| `PAGE_ACCESS_TOKEN` | App > Messenger > Cài đặt API > Tạo token cho Fanpage |
| `VERIFY_TOKEN` | Chuỗi bí mật bạn tự đặt, nhập lại giống hệt ở bước đăng ký Webhook |
| `APP_SECRET` | App > Cài đặt > Cơ bản > Khóa bí mật của ứng dụng |
| `PORT` | Cổng server, mặc định 3000 |
| `GRAPH_API_VERSION` | Mặc định `v26.0` |

## Đăng ký Webhook trên Meta

1. Chạy bot và mở đường HTTPS công khai, ví dụ `ngrok http 3000`.
2. Trong App > Messenger > Cài đặt API > Webhook, nhập:
   - URL gọi lại: `https://<tên-miền-của-bạn>/webhook`
   - Mã xác minh: giá trị `VERIFY_TOKEN`
3. Bấm xác minh. Bot trả lại `hub.challenge` nếu mã đúng.
4. Đăng ký Fanpage với các trường `messages` (và `messaging_postbacks` nếu cần sau này).
5. Nhắn thử vào Fanpage bằng tài khoản có vai trò trong App (khi App chưa được duyệt, chỉ những tài khoản này nhận được trả lời).

## Cấu trúc

```
src/
  index.ts              khởi động server
  app.ts                Express: GET/POST /webhook, /health
  config.ts             đọc .env
  messenger/
    signature.ts        kiểm chữ ký X-Hub-Signature-256
    sendApi.ts          gửi tin qua Send API
    types.ts            MessageHandler + echoHandler mặc định
test/webhook.test.ts    test xác minh, chữ ký, echo, Send API
```

## Ghép logic trả lời

`createApp({ handler })` nhận một hàm:

```ts
type MessageHandler = (msg: { psid: string; text: string }) =>
  Promise<{ reply?: string; handoff?: boolean }>;
```

Trả `reply` để gửi lại cho khách, `handoff: true` để đánh dấu cần người thật. Bỏ trống `handler` thì bot echo.

Tùy chọn `onPageEcho({ psid, text, appId })` được gọi khi Fanpage gửi tin cho khách (sự kiện `message_echoes`, cần đăng ký trường này ở bước Webhook), ví dụ khi nhân viên trả lời trực tiếp. Tin do chính bot gửi cũng đến đây, có `appId` là ID của App.

## Kiểm thử

```bash
npm test
```

## Ghi chú

- Bot bỏ qua tin `is_echo` (tin do chính Fanpage gửi) và các sự kiện không phải văn bản.
- Bot xử lý tin xong mới trả 200 cho Meta. Meta chờ tối đa khoảng 20 giây, nên khi gọi AI lâu hơn cần chuyển sang xử lý nền.
