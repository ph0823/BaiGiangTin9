'use strict';
// Chế độ "Chơi nhóm" của AI9Game_LoTo.html. Tệp này chỉ được tải khi bấm nút "Chơi nhóm".
// Các máy trong nhóm dùng chung dữ liệu tại ai9_loto/<MÃ NHÓM> trên Firebase (quyền: AI9Game_LoTo_QuyenFirebase.txt).
//  - Người tạo nhóm (chủ nhóm) gọi số, đổi lựa chọn, mở ván mới và kiểm tra hàng được hô "Kinh!".
//  - Phiếu không gửi lên mạng: mỗi máy tự tạo lại từ mã ván và mã người chơi, nên máy chủ nhóm biết phiếu của mọi người.
const CAU_HINH = {
  apiKey: "AIzaSyDmzXo6VGoXP6zAkJ_kVDdIFKC-i2uOW7o", authDomain: "luyen-go.firebaseapp.com",
  databaseURL: "https://luyen-go-default-rtdb.asia-southeast1.firebasedatabase.app",
  projectId: "luyen-go", appId: "1:79498233127:web:a6c2e2bab71ba737ca9502"
};
const MAY_CHU = "https://www.gstatic.com/firebasejs/9.22.0/firebase-";
const CHO = ["a", "b", "c"]; // nhóm tối đa 3 người: chỗ a của chủ nhóm, chỗ b và c của người vào sau
const HAN = 3 * 3600 * 1000; // sau 3 giờ, mã nhóm cũ được dùng lại
// Mã nhóm: danh từ tiếng Anh quen thuộc, kèm nghĩa tiếng Việt
const DANH_TU = ("apple:quả táo,banana:quả chuối,peach:quả đào,mango:quả xoài,lemon:quả chanh,orange:quả cam,grape:quả nho,cherry:quả anh đào," +
  "papaya:quả đu đủ,coconut:quả dừa,melon:quả dưa,flower:bông hoa,garden:khu vườn,forest:khu rừng,river:dòng sông,mountain:ngọn núi," +
  "ocean:đại dương,island:hòn đảo,beach:bãi biển,cloud:đám mây,rainbow:cầu vồng,sunshine:ánh nắng,spring:mùa xuân,summer:mùa hè," +
  "winter:mùa đông,star:ngôi sao,moon:mặt trăng,planet:hành tinh,earth:trái đất,tiger:con hổ,rabbit:con thỏ,dragon:con rồng," +
  "horse:con ngựa,goat:con dê,monkey:con khỉ,chicken:con gà,puppy:chó con,kitten:mèo con,panda:gấu trúc,dolphin:cá heo," +
  "eagle:đại bàng,turtle:con rùa,butterfly:con bướm,parrot:con vẹt,penguin:chim cánh cụt,giraffe:hươu cao cổ,elephant:con voi,zebra:ngựa vằn," +
  "bread:bánh mì,cake:bánh ngọt,candy:viên kẹo,cookie:bánh quy,honey:mật ong,noodle:mì sợi,rice:gạo,tea:trà," +
  "water:nước,milk:sữa,kitchen:nhà bếp,window:cửa sổ,table:cái bàn,chair:cái ghế,lamp:cái đèn,clock:đồng hồ," +
  "mirror:cái gương,candle:cây nến,lantern:đèn lồng,basket:cái giỏ,bottle:cái chai,umbrella:cái ô,pencil:bút chì,book:quyển sách," +
  "ruler:cái thước,school:trường học,teacher:giáo viên,student:học sinh,friend:người bạn,family:gia đình,village:ngôi làng,city:thành phố," +
  "market:khu chợ,bridge:cây cầu,street:con đường,house:ngôi nhà,castle:lâu đài,train:tàu hỏa,bicycle:xe đạp,rocket:tên lửa," +
  "airplane:máy bay,ship:con tàu,camera:máy ảnh,computer:máy tính,keyboard:bàn phím,robot:người máy,music:âm nhạc,guitar:đàn ghi-ta," +
  "drum:cái trống,picture:bức tranh,ticket:tấm vé,gift:món quà,balloon:bóng bay,kite:con diều,football:bóng đá,medal:huy chương," +
  "letter:lá thư,festival:lễ hội,holiday:ngày lễ,party:bữa tiệc,dream:giấc mơ,smile:nụ cười,luck:sự may mắn,winner:người thắng cuộc")
  .split(",").map(x => x.split(":"));
const nghiaCua = ma => (DANH_TU.find(([tu]) => tu.toUpperCase() === ma) || [])[1] || "";

let uid = "", csdl = null, phong = null, khoaVan = "", dangVao = false, dangGui = false, daKinh = false, daThay = false, dangGiu = false, noi = null;
const duLieu = ma => csdl.ref("ai9_loto/" + ma);

function taiTep(ten) {
  return new Promise((xongTai, loi) => {
    const s = document.createElement("script");
    s.src = MAY_CHU + ten + "-compat.js"; s.onload = xongTai;
    s.onerror = () => { s.remove(); loi(Error("mang")); };
    document.head.append(s);
  });
}
function choToi(viec, ms = 12000) {
  let h;
  return Promise.race([viec, new Promise((_, loi) => { h = setTimeout(() => loi(Error("mang")), ms); })]).finally(() => clearTimeout(h));
}
async function ketNoi() {
  if (csdl) return;
  if (!window.firebase) await choToi(taiTep("app"));
  if (!firebase.auth) await choToi(taiTep("auth"));
  if (!firebase.database) await choToi(taiTep("database"));
  const app = firebase.apps.find(a => a.name === "ai9_loto") || firebase.initializeApp(CAU_HINH, "ai9_loto");
  // Đăng nhập ẩn danh: không cần tài khoản, chỉ để phân biệt các máy
  const dn = app.auth();
  await choToi(new Promise(r => { const thoi = dn.onAuthStateChanged(() => { setTimeout(() => thoi()); r(); }); }));
  if (!dn.currentUser) await choToi(dn.signInAnonymously());
  uid = dn.currentUser.uid;
  csdl = app.database();
}
function loiRaChu(e) {
  const s = String(e.code || e.message);
  if (e.hieu) return e.message;
  if (/permission/i.test(s)) return "Chế độ nhóm chưa được mở quyền trên Firebase. Nhờ thầy cô kiểm tra.";
  return "Chưa kết nối được. Kiểm tra mạng rồi thử lại.";
}
const baoLoi = chu => Object.assign(Error(chu), {hieu: true});

// Số ngẫu nhiên lặp lại được: cùng một chuỗi thì ra cùng một phiếu
function ngauNhienTu(chuoi) {
  let h = 2166136261;
  for (const c of chuoi) h = Math.imul(h ^ c.charCodeAt(0), 16777619);
  return () => {
    h = h + 0x6D2B79F5 | 0;
    let t = Math.imul(h ^ h >>> 15, 1 | h);
    t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
    return ((t ^ t >>> 14) >>> 0) / 4294967296;
  };
}
function phieuCua(nguoi, p) {
  const cu = ngauNhien;
  ngauNhien = ngauNhienTu([p.hat, p.van, p.toiDa, p.soPhieu, nguoi].join("|"));
  try { return taoBoPhieu(); } finally { ngauNhien = cu; }
}
const daySo = s => s ? s.split(",").map(Number) : [];

// ---------- Tạo nhóm, vào nhóm, rời nhóm ----------
function tenNguoi() {
  const ten = $("tennhom").value.replace(/\s+/g, " ").trim();
  if (!ten) { $("tennhom").focus(); throw baoLoi("Hãy nhập tên gọi trong nhóm."); }
  return ten;
}
async function taoNhom() {
  const ten = tenNguoi();
  await ketNoi();
  const hat = () => Math.floor(Math.random() * 1e9);
  for (const [tu] of tron([...DANH_TU]).slice(0, 12)) {
    const ma = tu.toUpperCase(), cu = (await choToi(duLieu(ma).once("value"))).val();
    if (cu && Date.now() - cu.tao < HAN) continue;
    await choToi(duLieu(ma).set({
      chu: uid, tao: firebase.database.ServerValue.TIMESTAMP, toiDa, soPhieu, van: 1, hat: hat(), goi: "",
      nguoi: {a: {uid, ten}}
    }));
    return vaoPhong(ma, ten, "a");
  }
  throw baoLoi("Các mã nhóm đang bận. Hãy thử lại.");
}
async function vaoNhom() {
  const ten = tenNguoi(), ma = $("manhap").value.trim().toUpperCase();
  if (!/^[A-Z]{3,10}$/.test(ma)) { $("manhap").focus(); throw baoLoi("Mã nhóm là một từ tiếng Anh, viết liền, không dấu."); }
  await ketNoi();
  const p = (await choToi(duLieu(ma).once("value"))).val();
  if (!p || !p.chu) throw baoLoi("Không có nhóm " + ma + ". Hãy kiểm tra lại mã.");
  return vaoPhong(ma, ten, await giuCho(ma, ten, p));
}
// Giữ một chỗ trong nhóm. Quyền trên Firebase không cho ghi đè chỗ của người khác, nên không thể có người thứ tư.
async function giuCho(ma, ten, p) {
  let loi = null;
  for (let lan = 0; lan < 2; lan++) {
    const nguoi = p.nguoi || {}, cuaToi = CHO.find(c => nguoi[c]?.uid === uid);
    const thu = p.chu === uid ? ["a"] : cuaToi ? [cuaToi] : ["b", "c"].filter(c => !nguoi[c]);
    for (const c of thu) {
      const noiGhi = duLieu(ma).child("nguoi/" + c);
      try {
        await choToi(noiGhi.set({uid, ten}));
        noiGhi.onDisconnect().remove(); // mất mạng thì tự trả chỗ
        return c;
      } catch (e) { loi = e; }
    }
    // Có thể bạn khác vừa giữ chỗ trước: đọc lại rồi thử thêm một lần
    p = (await choToi(duLieu(ma).once("value"))).val() || {};
  }
  if (["b", "c"].every(c => p.nguoi?.[c])) throw baoLoi("Nhóm " + ma + " đã đủ 3 người. Hãy vào nhóm khác hoặc tạo nhóm mới.");
  throw loi || Error("mang");
}
// Có mạng lại sau khi bị ngắt: giữ lại chỗ cũ, nếu đã có người khác thì báo đủ người
async function giuLai() {
  if (!nhom || !phong || dangGiu || nhom.ngat) return;
  const ma = nhom.ma;
  dangGiu = true;
  try {
    const p = (await choToi(duLieu(ma).once("value"))).val();
    if (p && nhom && nhom.ma === ma && !CHO.some(c => p.nguoi?.[c]?.uid === uid)) {
      const c = await giuCho(ma, nhom.ten, p);
      if (nhom) nhom.cho = c;
    }
  } catch (e) { if (e.hieu) ketThuc(e.message); }
  finally { dangGiu = false; }
}
function vaoPhong(ma, ten, cho) {
  dungTuDong();
  nhom = {ma, ten, cho, chu: cho === "a", ngat: false};
  phong = null; khoaVan = ""; daThay = false;
  sessionStorage.setItem("loto_nhom", JSON.stringify({ma, ten}));
  duLieu(ma).on("value", s => nhanPhong(s.val()), () => ketThuc("Không đọc được nhóm này nữa."));
  // Mất mạng thì tên tự rút khỏi nhóm, có mạng lại thì tự vào lại
  noi = csdl.ref(".info/connected");
  noi.on("value", s => {
    if (!nhom) return;
    const ngatTruoc = nhom.ngat;
    nhom.ngat = !s.val();
    if (s.val()) {
      duLieu(ma).child("nguoi/" + nhom.cho).onDisconnect().remove();
      if (ngatTruoc) giuLai();
    }
    veNhom();
  });
  $("nhom").close();
}
function ketThuc(chu) {
  if (!nhom) return;
  const {ma, cho} = nhom;
  duLieu(ma).off(); noi.off();
  duLieu(ma).child("nguoi/" + cho).onDisconnect().cancel().catch(() => {});
  sessionStorage.removeItem("loto_nhom");
  nhom = phong = null;
  vanMoi(); veNhom();
  if (chu) { $("tin").textContent = chu; }
}
async function roiNhom() {
  if (!nhom) return;
  const {ma, chu, cho} = nhom;
  if (chu && !confirm("Rời đi sẽ đóng nhóm " + ma + " với mọi người. Đóng nhóm?")) return;
  const noiBo = chu ? duLieu(ma) : duLieu(ma).child("nguoi/" + cho);
  ketThuc(chu ? "Đã đóng nhóm." : "Đã rời nhóm.");
  await noiBo.remove().catch(() => {});
}

// ---------- Nhận dữ liệu chung ----------
function nhanPhong(p) {
  if (!nhom) return;
  if (!p || !p.chu) { ketThuc(daThay ? "Chủ nhóm đã đóng nhóm." : "Không tìm thấy nhóm."); return; }
  daThay = true;
  const truoc = phong; phong = p;
  nhom.chu = p.chu === uid;
  toiDa = p.toiDa; soPhieu = p.soPhieu;
  const khoa = [p.hat, p.van, toiDa, soPhieu].join("|");
  if (khoa !== khoaVan) { // ván mới: tạo lại phiếu, lấy lại các số đã đánh dấu nếu vừa tải lại trang
    khoaVan = khoa; daKinh = false; dungTuDong();
    phieu = phieuCua(uid, p);
    let luu = null;
    try { luu = JSON.parse(sessionStorage.getItem("loto_dau")); } catch { /* bỏ qua */ }
    dau = new Set(luu && luu.khoa === khoa ? luu.so : []);
    $("tin").textContent = truoc ? "Ván mới bắt đầu. Chúc may mắn!" : nhom.chu ? "Đọc mã nhóm cho các bạn, đủ người (tối đa 3) thì bấm “Gọi số”." : "Đã vào nhóm. Chờ chủ nhóm gọi số.";
  }
  const cu = luot;
  daGoi = daySo(p.goi); luot = daGoi.length;
  $("so").textContent = luot ? daGoi[luot - 1] : "–";
  $("rao").innerHTML = luot ? CAU_RAO[(p.hat + luot) % CAU_RAO.length] : "";
  if (luot > cu && !daKinh) $("tin").textContent = "";
  const thang = Object.values(p.thang || {});
  xong = thang.length > 0;
  if (xong) {
    dungTuDong();
    $("tin").textContent = p.thang[uid] ? "KINH! Em thắng sau " + p.thang[uid].luot + " lượt gọi. Chúc mừng năm mới!"
      : "KINH! " + thang.map(t => t.ten + " (" + t.hang.replace(/,/g, " – ") + ")").join("; ");
  }
  if (nhom.chu) xetKinh(p);
  if (!CHO.some(c => p.nguoi?.[c]?.uid === uid)) giuLai();
  ve(); veNhom();
}
// Chủ nhóm kiểm tra: người trong nhóm, đúng phiếu của người hô, đủ 5 số, số nào cũng đã gọi
function xetKinh(p) {
  for (const [ai, k] of Object.entries(p.kinh || {})) {
    if (p.thang && p.thang[ai]) continue;
    const goi = daySo(p.goi), hang = phieuCua(ai, p).map(h => h.filter(n => n)).find(h => h.join() === k.hang);
    const dung = k.van === p.van && CHO.some(c => p.nguoi?.[c]?.uid === ai) && hang && hang.every(n => goi.includes(n));
    // Có người thắng thì thôi gọi số, nên hai bạn hô gần như cùng lúc mà đều đúng thì cùng thắng
    const viec = dung ? duLieu(nhom.ma).child("thang/" + ai).set({ten: k.ten, hang: k.hang, luot: goi.length})
      : duLieu(nhom.ma).child("kinh/" + ai).remove();
    viec.catch(() => {});
  }
}

// ---------- Các việc trong ván ----------
function ghi(viec) {
  return viec.catch(e => { $("tin").textContent = loiRaChu(e); });
}
function nhomGoiSo(so) {
  if (!nhom.chu || dangGui || nhom.ngat) return;
  dangGui = true;
  ghi(duLieu(nhom.ma).child("goi").set([...daGoi, so].join())).finally(() => { dangGui = false; });
}
function nhomVanMoi() {
  if (!nhom.chu || !phong) return;
  ghi(duLieu(nhom.ma).update({van: phong.van + 1, hat: Math.floor(Math.random() * 1e9), goi: "", toiDa, soPhieu, thang: null, kinh: null}));
}
function nhomLuuDau() {
  sessionStorage.setItem("loto_dau", JSON.stringify({khoa: khoaVan, so: [...dau]}));
}
function nhomKinh(hang) {
  daKinh = true;
  $("tin").textContent = "Đã hô Kinh! Đang chờ kiểm tra…";
  ghi(duLieu(nhom.ma).child("kinh/" + uid).set({ten: nhom.ten, hang: hang.join(), van: phong.van}));
}

// ---------- Hiển thị ----------
function veNhom() {
  $("huongdan").hidden = !!nhom; $("thanhnhom").hidden = !nhom;
  if (!nhom) return;
  const nghia = nghiaCua(nhom.ma), nguoi = CHO.map(c => phong?.nguoi?.[c]).filter(Boolean);
  $("manhom").textContent = nhom.ma; $("nghia").textContent = nghia ? "(" + nghia + ")" : "";
  const ten = nguoi.map(n => n.ten + (n.uid === phong.chu ? " (gọi số)" : ""));
  $("nguoichoi").textContent = nhom.ngat ? "Mất kết nối, đang thử lại…" : nguoi.length + "/3 người: " + ten.join(", ");
  $("nguoichoi").title = ten.join(", ");
  const vang = phong && !phong.nguoi?.a && !nhom.ngat;
  $("vaitro").textContent = nhom.chu ? "" : vang ? "Chủ nhóm đang mất kết nối. Chờ một chút nhé." : "Chủ nhóm gọi số cho cả nhóm.";
}

// ---------- Hộp thoại ----------
function moHopNhom() {
  $("loinhom").textContent = "";
  $("nhom").showModal();
  $($("tennhom").value ? "manhap" : "tennhom").focus();
}
function lam(viec) {
  return async e => {
    e.preventDefault();
    if (dangVao) return;
    dangVao = true; $("loinhom").textContent = "Đang kết nối…";
    for (const b of $("nhom").querySelectorAll("button")) b.disabled = true;
    try { await viec(); $("loinhom").textContent = ""; }
    catch (loi) { $("loinhom").textContent = loiRaChu(loi); }
    finally { dangVao = false; for (const b of $("nhom").querySelectorAll("button")) b.disabled = false; }
  };
}
$("taonhom").onclick = lam(taoNhom);
$("formma").onsubmit = lam(vaoNhom);
$("dongnhom").onclick = () => $("nhom").close();
$("nhom").addEventListener("cancel", e => { if (dangVao) e.preventDefault(); });
$("roi").onclick = roiNhom;
// Tải lại trang thì tự quay về nhóm đang chơi
async function veLaiNhom() {
  const cu = JSON.parse(sessionStorage.getItem("loto_nhom") || "null");
  if (!cu) return;
  $("tennhom").value = cu.ten; $("manhap").value = cu.ma;
  $("tin").textContent = "Đang vào lại nhóm " + cu.ma + "…";
  try { await vaoNhom(); } catch (e) { sessionStorage.removeItem("loto_nhom"); $("tin").textContent = loiRaChu(e); }
}
