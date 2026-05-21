const { exec } = require("child_process");
const fs = require("fs");
const { BASE_DIR } = require("../config/config");
const { sessions } = require("../utils/session");

// Mapping bezel display value ke code untuk PowerShell (model name construction)
const BEZEL_DISPLAY_TO_CODE = {
  "3.5": "35",
  "1.8": "18",
  "1.7": "17",
  "0.88": "08",
};

// fungsi untuk videowall
function createAndSendVideowall(bot, chatId, session) {
  const wallSeries = session.wallSeries; // high_brightness or normal_brightness
  const wallSize = session.wallSize; // 46inch, 49inch, 55inch, 65inch
  const wallModel = session.wallModel; // auto-derived: VW.{size}-{bezel}.{LH/BL}
  const wallBezel = session.wallBezel; // '3.5', '1.8', '0.88', '1.7'
  const panelWidth = session.width; // jumlah panel lebar
  const panelHeight = session.height; // jumlah panel tinggi
  const marketing = session.marketing; // { nama, email, nomor }

  if (!wallSeries || !wallSize || !wallBezel || !panelWidth || !panelHeight || !marketing) {
    bot.sendMessage(
      chatId,
      "Data belum lengkap, silakan mulai lagi dengan /videowall",
    );
    sessions[chatId] = {};
    return;
  }

  // Size dari wallSize (e.g. "55inch" → "55")
  const sizePart = wallSize.replace("inch", "");
  const bezelPart = wallBezel; // display value: "3.5", "1.8", dll
  const bezelCode = BEZEL_DISPLAY_TO_CODE[bezelPart] || bezelPart; // code untuk PS1: "35", "18", dll
  const seriesShort = wallSeries === 'high_brightness' ? 'high' : 'normal';

  const marketingArgs = marketing
    ? ` -MarketingNama \"${marketing.nama}\" -MarketingNomor \"${marketing.nomor}\" -MarketingEmail \"${marketing.email}\" -MarketingReff \"${marketing.reff || ''}\"`
    : "";

  const videoprocessorArgs = session.videoprocessor
    ? ` -VideoprocessorName \"${session.videoprocessor.name}\" -VideoprocessorPrice ${session.videoprocessor.price}`
    : "";

  const bracketArgs = session.bracket
    ? ` -BracketName \"${session.bracket.name}\" -BracketPrice ${session.bracket.price}`
    : "";

  bot.sendMessage(
    chatId,
    `Membuat Videowall BOQ...\nSeri: ${wallSeries.replace(/_/g, " ").toUpperCase()}\nUkuran Panel: ${wallSize}\nBezel: ${bezelPart}mm\nDimensi: ${panelWidth}x${panelHeight} panel\nVideoprocessor: ${session.videoprocessor ? session.videoprocessor.name : 'Tidak ada'}\nBracket: ${session.bracket ? session.bracket.name : 'Tidak ada'}\nMarketing: ${marketing.nama}`,
  );

  const outFile = `${BASE_DIR}\\quotations\\videowall\\BOQ_Videowall_${sizePart}inch_${bezelPart}mm_${panelWidth}x${panelHeight}.xlsx`;
  const psCommand =
    `powershell -File "${BASE_DIR}\\New-BOQVideowall.ps1"` +
    ` -Size "${sizePart}" -Bezel "${bezelCode}" -Series "${seriesShort}" -colVidwall ${panelWidth} -rowVidwall ${panelHeight}${marketingArgs}${videoprocessorArgs}${bracketArgs} -OutputFile "${outFile}"`;

  exec(psCommand, (error, stdout, stderr) => {
    if (error) {
      console.error("Error exec:", error);
      console.error("stderr:", stderr);
      bot.sendMessage(chatId, "Gagal membuat BOQ Videowall. Cek log di server.");
      return;
    }

    console.log("stdout:", stdout);

    bot
      .sendDocument(chatId, fs.createReadStream(outFile), {
        caption: `BOQ Videowall ${wallModel}\nDimensi: ${panelWidth}x${panelHeight} panel\nUkuran Panel: ${wallSize}`,
      })
      .catch((err) => {
        console.error("Error kirim file:", err);
        bot.sendMessage(
          chatId,
          "BOQ Videowall sudah dibuat, tapi gagal kirim file. Cek file di folder quotations/videowall.",
        );
      });

    // reset session setelah selesai
    sessions[chatId] = {};
  });
}

module.exports = {
  createAndSendVideowall,
};
