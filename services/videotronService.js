const { exec } = require("child_process");
const fs = require("fs");
const { BASE_DIR } = require("../config/config");
const { sessions } = require("../utils/session");

// fungsi untuk eksekusi PowerShell dan kirim file
function createAndSendBOQVideotron(bot, chatId, session) {
  const mode = session.mode;
  const pitch = session.pitch;
  const Lebar = session.width;
  const Tinggi = session.height;
  const fb = session.frameOrBracket;
  const variant = session.variant; // bisa null kalau tidak dipilih
  const marketing = session.marketing; // { nama, email, nomor }
  const marketingArgs = marketing
    ? ` -MarketingNama \"${marketing.nama}\" -MarketingNomor \"${marketing.nomor}\" -MarketingEmail \"${marketing.email}\" -MarketingReff \"${marketing.reff || ''}\"`
    : "";

  if (!mode || !pitch || !Lebar || !Tinggi || !fb || !marketing) {
    bot.sendMessage(
      chatId,
      "Data belum lengkap, silakan mulai lagi dengan /videotron",
    );
    sessions[chatId] = {};
    return;
  }

  const variantLabel = variant ? `\nVariant: ${variant}` : "";

  bot.sendMessage(
    chatId,
    `Membuat BOQ...\nMode: ${mode}\nPitch: ${pitch}${variantLabel}\nUkuran: ${Lebar}x${Tinggi} mm\nOption: ${fb}`,
  );

  let psCommand = "";
  let outFile = "";

  if (mode === "indoor") {
    outFile = `${BASE_DIR}\\quotations\\indoor\\BOQ_Indoor_${pitch}_${Lebar}x${Tinggi}_${fb}.xlsx`;
    const variantArg = variant ? ` -Variant "${variant}"` : "";
    psCommand =
      `powershell -File "${BASE_DIR}\\New-BOQVideotron.ps1"` +
      ` -Model "${pitch}" -Lebar ${Lebar} -Tinggi ${Tinggi} -Frame "${fb}"${variantArg}${marketingArgs} -OutputFile "${outFile}"`;
  } else if (mode === "outdoor") {
    outFile = `${BASE_DIR}\\quotations\\outdoor\\BOQ_Outdoor_${pitch}_${Lebar}x${Tinggi}_${fb}.xlsx`;
    const variantArg = variant ? ` -Variant "${variant}"` : "";
    psCommand =
      `powershell -File "${BASE_DIR}\\New-BOQVideotronOutdoor.ps1"` +
      ` -Model "${pitch}" -Lebar ${Lebar} -Tinggi ${Tinggi} -Bracket "${fb}"${variantArg}${marketingArgs} -OutputFile "${outFile}"`;
  } else if (mode === "indoor_cob") {
    outFile = `${BASE_DIR}\\quotations\\indoor_cob\\BOQ_IndoorCOB_${pitch}_${Lebar}x${Tinggi}.xlsx`;
    psCommand =
      `powershell -File "${BASE_DIR}\\New-BOQVideotronCOB.ps1"` +
      ` -Model "${pitch}" -Lebar ${Lebar} -Tinggi ${Tinggi}${marketingArgs} -OutputFile "${outFile}"`;
  } else {
    bot.sendMessage(chatId, "Mode tidak valid. Mulai lagi dengan /videotron");
    sessions[chatId] = {};
    return;
  }

  exec(psCommand, (error, stdout, stderr) => {
    if (error) {
      console.error("Error exec:", error);
      console.error("stderr:", stderr);
      bot.sendMessage(chatId, "Gagal membuat BOQ. Cek log di server.");
      return;
    }

    console.log("stdout:", stdout);

    bot
      .sendDocument(chatId, fs.createReadStream(outFile), {
        caption: `BOQ ${mode.toUpperCase()} ${pitch}\nUkuran: ${Lebar}x${Tinggi} mm\nOption: ${fb}`,
      })
      .catch((err) => {
        console.error("Error kirim file:", err);
        bot.sendMessage(
          chatId,
          "BOQ sudah dibuat, tapi gagal kirim file. Cek file di folder quotations.",
        );
      });

    // reset session setelah selesai
    sessions[chatId] = {};
  });
}

module.exports = {
  createAndSendBOQVideotron,
};
