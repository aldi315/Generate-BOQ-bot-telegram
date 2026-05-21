// state per chatId
const sessions = {};

// helper: pastikan ada state
function getSession(chatId) {
  if (!sessions[chatId]) {
    sessions[chatId] = {
      mode: null, // 'indoor' | 'outdoor' (videotron)
      pitch: null, // 'P2.5', 'P1.86', dll (videotron)
      width: null, // mm (videotron) atau jumlah panel (videowall)
      height: null, // mm (videotron) atau jumlah panel (videowall)
      frameOrBracket: null, // 'allumunium' | 'tacosheet' | 'floor' | 'wallmount' (videotron)
      variant: null, // contoh: 'Hongsheng', 'Nationstar', 'GOB', 'Flexibel' (videotron)
      wallSeries: null, // 'high_brightness' | 'normal_brightness' (videowall)
      wallSize: null, // '46inch', '49inch', '55inch', '65inch' (videowall)
      wallBezel: null, // '3.5', '1.8', '0.88', '1.7' (videowall)
      wallModel: null, // auto-derived dari series+size+bezel (videowall)
      wallType: null, // legacy support for old videowall flow
      videoprocessor: null, // selected videoprocessor for videowall
      bracket: null, // selected bracket for videowall
      marketing: null, // { nama, email, nomor }
    };
  }
  return sessions[chatId];
}

module.exports = {
  sessions,
  getSession,
};
