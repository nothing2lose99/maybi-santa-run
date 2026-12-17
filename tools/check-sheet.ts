/** npm run sheet:check – gửi 1 dòng thử để kiểm tra kết nối Google Sheet. Chạy lại không tạo thêm dòng. */
import { appsScriptWriter } from '../server/sheet-sync.ts';

const { SHEET_WEBHOOK_URL: url, SHEET_WEBHOOK_SECRET: secret } = process.env;
if (!url || !secret) {
  console.error('Chưa điền SHEET_WEBHOOK_URL và SHEET_WEBHOOK_SECRET trong .env.server.local');
  process.exit(1);
}
try {
  await appsScriptWriter(url, secret)([{
    id: 'DONG-THU', createdAt: Date.now(), name: 'Dòng thử (xoá được)', phone: '0900000000', choice: 'Nhận quà', gifts: '', voucherStatus: '',
  }]);
  console.log('Đã ghi được vào Google Sheet. Mở trang "Khách chốt quà" để xem dòng thử, sau đó xoá dòng này.');
} catch (e) {
  console.error('Chưa ghi được:', e instanceof Error ? e.message : e);
  process.exitCode = 1;
}
