const { ALLOWED_USERS } = require("../config/config");
const { getSession } = require("../utils/session");
const { selectVideowallProcessor } = require("../utils/processor");

function registerMessageHandler(bot) {
  // handle input ukuran (setelah pitch dipilih untuk boq atau wallModel dipilih untuk wall)
  bot.on("message", (msg) => {
    const chatId = msg.chat.id;
    const text = (msg.text || "").trim();

    // abaikan kalau ini command /videotron atau /videowall (sudah ditangani di onText)
    if (text.startsWith("/videotron") || text.startsWith("/videowall")) return;

    if (!ALLOWED_USERS.has(chatId)) return;

    const session = getSession(chatId);

    // Cek apakah ini flow BOQ (videotron) atau flow WALL (videowall)
    const isBoqFlow = session.mode && session.pitch;
    const isWallFlow = session.wallSeries && session.wallSize && session.wallBezel;

    // kalau belum ada flow, abaikan
    if (!isBoqFlow && !isWallFlow) return;

    // kalau belum ada width/height, anggap ini input ukuran
    if (!session.width || !session.height) {
      if (isWallFlow) {
        // Parse videowall dimensions (panels): "3x3" or "5x4"
        const match = text.replace(/\s+/g, "").match(/^(\d+)[xX](\d+)$/);
        if (!match) {
          bot.sendMessage(
            chatId,
            "Format ukuran videowall tidak dikenali. Contoh: 3x3 (3 panel lebar x 3 panel tinggi)",
          );
          return;
        }

        const panelWidth = parseInt(match[1], 10);
        const panelHeight = parseInt(match[2], 10);

        if (isNaN(panelWidth) || isNaN(panelHeight) || panelWidth < 1 || panelHeight < 1) {
          bot.sendMessage(
            chatId,
            "Jumlah panel tidak valid. Contoh: 3x3 (minimal 1x1)",
          );
          return;
        }

        session.width = panelWidth; // jumlah panel lebar
        session.height = panelHeight; // jumlah panel tinggi

        // Untuk videowall, pilih videoprocessor berdasarkan total output
        const totalOutputs = panelWidth * panelHeight;

        const hdmiMatrix = selectVideowallProcessor("HDMI Matrix", totalOutputs);
        const softwareProcessor = selectVideowallProcessor("Video Processor Software Base", totalOutputs);
        const ksBaseProcessor = selectVideowallProcessor("Video Processor KS Base", totalOutputs);
        const ksLiteProcessor = selectVideowallProcessor("Video Processor KS Lite", totalOutputs);
        const ksProProcessor = selectVideowallProcessor("Video Processor KS Pro", totalOutputs);

        // Create videoprocessor options
        const videoprocessorOptions = [];

        if (hdmiMatrix) {
          videoprocessorOptions.push([{
            text: `HDMI Matrix: ${hdmiMatrix.item}`,
            callback_data: `wall|vipro|hdmi_matrix`
          }]);
        }

        if (softwareProcessor) {
          videoprocessorOptions.push([{
            text: `Software Base: ${softwareProcessor.item}`,
            callback_data: `wall|vipro|software_processor`
          }]);
        }

        if (ksBaseProcessor) {
          videoprocessorOptions.push([{
            text: `KS Base: ${ksBaseProcessor.item}`,
            callback_data: `wall|vipro|ks_base_processor`
          }]);
        }

        if (ksLiteProcessor) {
          videoprocessorOptions.push([{
            text: `KS Lite: ${ksLiteProcessor.item}`,
            callback_data: `wall|vipro|ks_lite_processor`
          }]);
        }

        if (ksProProcessor) {
          videoprocessorOptions.push([{
            text: `KS Pro: ${ksProProcessor.item}`,
            callback_data: `wall|vipro|ks_pro_processor`
          }]);
        }

        videoprocessorOptions.push([
          { text: "⬅️ Kembali", callback_data: "wall|cancel|toBezel" },
          { text: "Lewati Videoprocessor", callback_data: "wall|vipro|skip" },
          { text: "Batal", callback_data: "wall|cancel|root" },
        ]);

        bot.sendMessage(
          chatId,
          `Dimensi videowall: ${panelWidth}x${panelHeight} panel
Total output: ${totalOutputs}

Pilih Video Processor:
- HDMI Matrix (Kontrol input-output via hardware/remote)
- Software-Based (Multi aplikasi dalam 1 PC)
- KS Base (Basic)
- KS Lite (Web Control)
- KS Pro (Web Control + Monitoring)`, {
          reply_markup: {
            inline_keyboard: videoprocessorOptions,
          },
        });
      } else {
        // Parse videotron dimensions (mm): "2800x1600" or "14x6"
        const match = text.replace(/\s+/g, "").match(/^([\d.,]+)[xX]([\d.,]+)$/);
        if (!match) {
          bot.sendMessage(
            chatId,
            "Format ukuran tidak dikenali. Contoh: 2800x1600",
          );
          return;
        }

        const lebarMm = parseInt(match[1].replace(",", ""), 10);
        const tinggiMm = parseInt(match[2].replace(",", ""), 10);

        if (isNaN(lebarMm) || isNaN(tinggiMm)) {
          bot.sendMessage(
            chatId,
            "Angka ukuran tidak valid. Coba lagi, contoh: 2800x1600",
          );
          return;
        }

        session.width = lebarMm; // sudah dalam mm
        session.height = tinggiMm; // sudah dalam mm

        if (session.mode === "indoor" || session.mode === "indoor_cob") {
          bot.sendMessage(chatId, "Pilih jenis frame:", {
            reply_markup: {
              inline_keyboard: [
                [
                  { text: "Aluminium", callback_data: "boq|frame|allumunium" },
                  { text: "Tacosheet", callback_data: "boq|frame|tacosheet" },
                ],
                [
                  { text: "⬅️ Kembali", callback_data: "boq|cancel|toUkuran" },
                  { text: "Batal", callback_data: "boq|cancel|root" },
                ],
              ],
            },
          });
        } else {
          bot.sendMessage(chatId, "Pilih bracket:", {
            reply_markup: {
              inline_keyboard: [
                [
                  { text: "Floorstand", callback_data: "boq|bracket|floor" },
                  { text: "Wallmount", callback_data: "boq|bracket|wallmount" },
                ],
                [
                  { text: "⬅️ Kembali", callback_data: "boq|cancel|toUkuran" },
                  { text: "Batal", callback_data: "boq|cancel|root" },
                ],
              ],
            },
          });
        }
      }
    }
  });
}

module.exports = {
  registerMessageHandler,
};
