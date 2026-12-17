/**
 * Santa Run → Google Sheet.
 * Dán toàn bộ file này vào Apps Script (mở từ chính Sheet: Tiện ích mở rộng → Apps Script),
 * chạy hàm caiDat một lần, rồi triển khai dạng Ứng dụng web.
 */
const TEN_TRANG = 'Khách chốt quà';
const TIEU_DE = ['Thời gian', 'Họ và tên', 'Số điện thoại', 'Lựa chọn', 'Quà đã chọn', 'Trạng thái voucher', 'Mã lần chốt'];
const COT_TRANG_THAI = 6;
const COT_MA = 7;

/** Chạy tay 1 lần: tạo trang tính và in ra mã bí mật. Chạy lại không làm mất dữ liệu, không đổi mã. */
function caiDat() {
  const file = SpreadsheetApp.getActiveSpreadsheet();
  if (!file) throw new Error('Hãy mở Apps Script từ chính Google Sheet: Tiện ích mở rộng → Apps Script.');
  file.setSpreadsheetTimeZone('Asia/Ho_Chi_Minh');
  layTrang_();
  const kho = PropertiesService.getScriptProperties();
  if (!kho.getProperty('SECRET')) kho.setProperty('SECRET', (Utilities.getUuid() + Utilities.getUuid()).replace(/-/g, ''));
  console.log('SHEET_WEBHOOK_SECRET=' + kho.getProperty('SECRET'));
}

/** Mở link /exec bằng trình duyệt để xem đã triển khai đúng chưa. */
function doGet() {
  return traLoi_({ ok: true, message: 'Santa Run đã sẵn sàng nhận dữ liệu' });
}

/** Server game gọi vào đây: { secret, rows: [{ id, createdAt, name, phone, choice, gifts, voucherStatus }] } */
function doPost(e) {
  let body;
  try {
    body = JSON.parse(e.postData.contents);
  } catch (err) {
    return traLoi_({ ok: false, error: 'BAD_JSON' });
  }
  const secret = PropertiesService.getScriptProperties().getProperty('SECRET');
  if (!secret) return traLoi_({ ok: false, error: 'CHUA_CHAY_caiDat' });
  if (!body || body.secret !== secret || !Array.isArray(body.rows)) return traLoi_({ ok: false, error: 'SAI_MA_BI_MAT' });

  const khoa = LockService.getScriptLock();
  if (!khoa.tryLock(15000)) return traLoi_({ ok: false, error: 'DANG_BAN' });
  try {
    const trang = layTrang_();
    const cuoi = trang.getLastRow();
    const dongTheoMa = {};
    if (cuoi > 1) trang.getRange(2, COT_MA, cuoi - 1, 1).getValues().forEach((r, i) => { dongTheoMa[r[0]] = i + 2; });

    body.rows.forEach((r) => {
      const dong = dongTheoMa[r.id];
      if (dong) {
        // Server gửi lại: không thêm dòng mới, chỉ cập nhật trạng thái voucher.
        trang.getRange(dong, COT_TRANG_THAI).setValue(chu_(r.voucherStatus));
        return;
      }
      trang.appendRow([new Date(r.createdAt), chu_(r.name), chu_(r.phone), chu_(r.choice), chu_(r.gifts), chu_(r.voucherStatus), chu_(r.id)]);
      const moi = trang.getLastRow();
      trang.getRange(moi, 1).setNumberFormat('dd/MM/yyyy HH:mm:ss');
      dongTheoMa[r.id] = moi;
    });
    SpreadsheetApp.flush();
    return traLoi_({ ok: true, count: body.rows.length });
  } catch (err) {
    return traLoi_({ ok: false, error: String(err) });
  } finally {
    khoa.releaseLock();
  }
}

function layTrang_() {
  const file = SpreadsheetApp.getActiveSpreadsheet();
  let trang = file.getSheetByName(TEN_TRANG);
  if (!trang) trang = file.insertSheet(TEN_TRANG);
  if (trang.getLastRow() === 0) {
    trang.appendRow(TIEU_DE);
    trang.getRange(1, 1, 1, TIEU_DE.length).setFontWeight('bold');
    trang.setFrozenRows(1);
  }
  return trang;
}

/** Dấu ' ở đầu buộc Sheet hiểu là chữ: giữ số 0 đầu SĐT và không chạy công thức khách nhập vào ô tên. */
function chu_(v) {
  return v ? "'" + String(v) : '';
}

function traLoi_(o) {
  return ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON);
}
