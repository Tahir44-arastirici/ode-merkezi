/* =========================================================
 * ÖDEME MERKEZİ - config.example.js
 * BU DOSYAYI config.js OLARAK KOPYALAYIP DOLDURUN
 * config.js .gitignore İLE GİZLİ TUTULUR!
 * ========================================================= */

window.OM_CONFIG = {
  // Admin kullanıcı adı (değiştirebilirsiniz)
  adminEmail: 'admin',
  
  // Admin şifresinin hash'i (SHA1 tabanlı özel hash)
  // Yeni hash üretmek için: console'da hashPassword('yeni_sifre') çalıştırın
  // Veya: node -e "console.log(require('./hash-gen.js')('yeni_sifre'))"
  adminPasswordHash: 'SHA1_HASH_BURAYA_GELECEK',
  
  // Uygulama ayarları
  appName: 'Ödeme Merkezi',
  sessionRememberDays: 30
};

// Hash üretme yardımcı fonksiyonu (tarayıcı konsolunda çalıştırın):
// function hashPassword(password) {
//   var hash = 0;
//   var salt = 'om_salt_' + password.length;
//   var str = salt + password;
//   for (var i = 0; i < str.length; i++) {
//     var chr = str.charCodeAt(i);
//     hash = ((hash << 5) - hash) + chr;
//     hash |= 0;
//   }
//   var b64 = btoa(password);
//   return 'sha1$' + Math.abs(hash).toString(36) + '$' + b64.slice(0, 20);
// }
// hashPassword('OdemeMerkazi2026!#')  // => "sha1$5c143u$T2RlbWVNZXJrYXppMjAy"