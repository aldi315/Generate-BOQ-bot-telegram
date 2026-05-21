const { ALLOWED_USERS, marketingList, pricelistData } = require("../config/config");
const { sessions, getSession } = require("../utils/session");
const { ensureAllowed } = require("../utils/access");
const { selectVideowallProcessor } = require("../utils/processor");
const { createAndSendVideowall } = require("../services/videowallService");

// Helper: get bezel options dari pricelist berdasarkan series dan size
function getBezelKeyboard(wallSeries, wallSize) {
  const seriesName = wallSeries === "high_brightness" ? "High Brightness" : "Normal Brightness";
  const models = pricelistData.videowall.filter(v => v.series === seriesName && v.size === wallSize);

  // Mapping bezel code dari model name ke label
  const BEZEL_MAP = { "35": "3.5", "18": "1.8", "17": "1.7", "08": "0.88" };

  return models.map(v => {
    // Ambil bezel dari data, fallback ke parsing model name
    let bezelLabel;
    if (v.bezel) {
      bezelLabel = v.bezel; // "3.5mm"
    } else {
      const bezelCode = v.model.replace("VW.", "").split(".")[0].split("-")[1];
      bezelLabel = (BEZEL_MAP[bezelCode] || bezelCode) + "mm";
    }
    return [{ text: `Bezel ${bezelLabel}`, callback_data: `wall|bezel|${v.model}` }];
  });
}

function registerVideowallCommand(bot) {
  // /videowall command
  bot.onText(/\/videowall/i, (msg) => {
    const chatId = msg.chat.id;

    if (!ensureAllowed(bot, msg)) return;

    sessions[chatId] = {}; // reset state

    bot.sendMessage(chatId, "Pilih seri Videowall:\n- High 700nits\n- Normal 500nits", {
      reply_markup: {
        inline_keyboard: [
          [
            { text: "High Brightness", callback_data: "wall|series|high_brightness" },
            { text: "Normal Brightness", callback_data: "wall|series|normal_brightness" },
          ],
          [{ text: "Batal", callback_data: "wall|cancel|root" }],
        ],
      },
    });
  });

  // handle callback query untuk prefix wall|*
  bot.on("callback_query", (query) => {
    const chatId = query.message.chat.id;
    const data = query.data || "";

    // hanya handle prefix wall|
    if (!data.startsWith("wall|")) return;

    if (!ALLOWED_USERS.has(chatId)) {
      bot.answerCallbackQuery(query.id, { text: "Akses belum diizinkan." });
      return;
    }

    const session = getSession(chatId);
    const parts = data.split("|");
    const action = parts[1];
    const value = parts[2];

    if (action === "jenis") {
      // Handle videowall jenis (old implementation - keeping for compatibility)
      session.wallType = value; // rigid_indoor, flex_indoor, rigid_outdoor, flex_outdoor

      bot.editMessageText(
        `Jenis Videowall: ${value.replace(/_/g, " ").toUpperCase()}\n\nSilakan masukkan ukuran (milimeter), contoh: 2800x1600 atau 14000x6000`,
        {
          chat_id: chatId,
          message_id: query.message.message_id,
        },
      );
    } else if (action === "series") {
      // Handle videowall series selection
      session.wallSeries = value; // high_brightness or normal_brightness

      let sizeOptions = [];
      if (value === "high_brightness") {
        sizeOptions = [
          [{ text: "55 inch", callback_data: "wall|size|55inch" }]
        ];
      } else if (value === "normal_brightness") {
        sizeOptions = [
          [{ text: "46 inch", callback_data: "wall|size|46inch" }],
          [{ text: "49 inch", callback_data: "wall|size|49inch" }],
          [{ text: "55 inch", callback_data: "wall|size|55inch" }],
          [{ text: "65 inch", callback_data: "wall|size|65inch" }]
        ];
      }

      sizeOptions.push([
        { text: "⬅️ Kembali", callback_data: "wall|cancel|toSeries" },
        { text: "Batal", callback_data: "wall|cancel|root" }
      ]);

      bot.editMessageText(
        `Seri: ${value.replace(/_/g, " ").toUpperCase()}\n\nPilih ukuran panel:`,
        {
          chat_id: chatId,
          message_id: query.message.message_id,
          reply_markup: {
            inline_keyboard: sizeOptions,
          },
        },
      );
    } else if (action === "size") {
      // Handle videowall size selection → tampilkan pilihan bezel
      session.wallSize = value; // 46inch, 49inch, 55inch, 65inch

      const bezelOptions = getBezelKeyboard(session.wallSeries, value);

      bezelOptions.push([
        { text: "⬅️ Kembali", callback_data: "wall|cancel|toSize" },
        { text: "Batal", callback_data: "wall|cancel|root" }
      ]);

      bot.editMessageText(
        `Seri: ${session.wallSeries.replace(/_/g, " ").toUpperCase()}\nUkuran: ${value}\n\nPilih bezel:`,
        {
          chat_id: chatId,
          message_id: query.message.message_id,
          reply_markup: {
            inline_keyboard: bezelOptions,
          },
        },
      );
    } else if (action === "bezel") {
      // Handle bezel selection — value berisi model code (VW.55-35.BL)
      const modelCode = value;
      session.wallModel = modelCode;

      // Lookup bezel dari pricelist
      const BEZEL_MAP = { "35": "3.5", "18": "1.8", "17": "1.7", "08": "0.88" };
      const entry = pricelistData.videowall.find(v => v.model === modelCode);
      if (entry && entry.bezel) {
        session.wallBezel = entry.bezel.replace("mm", ""); // "3.5mm" → "3.5"
      } else {
        const bezelCode = modelCode.replace("VW.", "").split(".")[0].split("-")[1];
        session.wallBezel = BEZEL_MAP[bezelCode] || bezelCode;
      }

      bot.editMessageText(
        `Seri: ${session.wallSeries.replace(/_/g, " ").toUpperCase()}\nUkuran: ${session.wallSize}\nBezel: ${session.wallBezel}mm\n\nSilakan masukkan ukuran videowall (dalam panel), contoh: 3x3 atau 5x4`,
        {
          chat_id: chatId,
          message_id: query.message.message_id,
        },
      );
    } else if (action === "vipro") {
      if (value === "skip") {
        session.videoprocessor = null;
      } else {
        const viproType = value;
        const totalOutputs = session.width * session.height;
        let processor = null;

        if (viproType === "hdmi_matrix") processor = selectVideowallProcessor("HDMI Matrix", totalOutputs);
        else if (viproType === "software_processor") processor = selectVideowallProcessor("Video Processor Software Base", totalOutputs);
        else if (viproType === "ks_base_processor") processor = selectVideowallProcessor("Video Processor KS Base", totalOutputs);
        else if (viproType === "ks_lite_processor") processor = selectVideowallProcessor("Video Processor KS Lite", totalOutputs);
        else if (viproType === "ks_pro_processor") processor = selectVideowallProcessor("Video Processor KS Pro", totalOutputs);

        if (processor) {
          session.videoprocessor = {
            type: viproType,
            name: processor.item,
            price: processor.price
          };
        } else {
          session.videoprocessor = null;
        }
      }

      // Setelah pilih videoprocessor, minta Bracket
      const bracketOptions = pricelistData.accessories_videowall.filter(item => item.category === "Bracket");
      const bracketKeyboard = bracketOptions.map((b, idx) => [
        {
          text: b.item,
          callback_data: `wall|bracket|${idx}`,
        },
      ]);
      bracketKeyboard.push([
        { text: "⬅️ Kembali", callback_data: "wall|cancel|toVipro" },
        { text: "Batal", callback_data: "wall|cancel|root" },
      ]);

      bot.editMessageText(`Videoprocessor terpilih: ${session.videoprocessor ? session.videoprocessor.name : "Lewati"}\n\nPilih Bracket:`, {
        chat_id: chatId,
        message_id: query.message.message_id,
        reply_markup: {
          inline_keyboard: bracketKeyboard,
        },
      });
    } else if (action === "bracket") {
      // Videowall bracket selection
      const idx = parseInt(value, 10);
      const bracketOptions = pricelistData.accessories_videowall.filter(item => item.category === "Bracket");
      const b = bracketOptions[idx];

      if (b) {
        session.bracket = {
          name: b.item,
          price: b.price
        };
      } else {
        session.bracket = null;
      }

      // Setelah pilih Bracket, minta marketing
      const marketingKeyboard = marketingList.map((m, idx) => [
        {
          text: `${idx + 1}. ${m.nama}`,
          callback_data: `wall|mkt|${idx}`,
        },
      ]);
      marketingKeyboard.push([
        { text: "⬅️ Kembali", callback_data: "wall|cancel|toBracket" },
        { text: "Batal", callback_data: "wall|cancel|root" },
      ]);

      bot.editMessageText("Pilih Marketing:", {
        chat_id: chatId,
        message_id: query.message.message_id,
        reply_markup: {
          inline_keyboard: marketingKeyboard,
        },
      });
    } else if (action === "mkt") {
      const idx = parseInt(value, 10);
      const m = marketingList[idx];
      if (!m) {
        bot.answerCallbackQuery(query.id, { text: "Marketing tidak valid" });
        return;
      }
      session.marketing = {
        nama: m.nama,
        email: m.email,
        nomor: m.nomor,
        reff: m.reff,
      };

      createAndSendVideowall(bot, chatId, session);
    } else if (action === "cancel") {
      // handle tombol kembali / batal
      if (value === "root") {
        // batalkan flow
        sessions[chatId] = {};
        bot
          .editMessageText("Dibatalkan.", {
            chat_id: chatId,
            message_id: query.message.message_id,
          })
          .catch(() => { });
      } else if (value === "toJenis") {
        // kembali ke pilih jenis
        sessions[chatId] = {};
        bot
          .editMessageText("Pilih jenis Videowall:", {
            chat_id: chatId,
            message_id: query.message.message_id,
            reply_markup: {
              inline_keyboard: [
                [
                  { text: "Rigid Indoor", callback_data: "wall|jenis|rigid_indoor" },
                  { text: "Flexible Indoor", callback_data: "wall|jenis|flex_indoor" },
                ],
                [
                  { text: "Rigid Outdoor", callback_data: "wall|jenis|rigid_outdoor" },
                  { text: "Flexible Outdoor", callback_data: "wall|jenis|flex_outdoor" },
                ],
                [{ text: "Batal", callback_data: "wall|cancel|root" }],
              ],
            },
          })
          .catch(() => { });
      } else if (value === "toSeries") {
        // kembali ke pilih seri videowall
        sessions[chatId] = {};
        bot
          .editMessageText("Pilih seri Videowall:\n High 700nits, Normal 500nits", {
            chat_id: chatId,
            message_id: query.message.message_id,
            reply_markup: {
              inline_keyboard: [
                [
                  { text: "High Brightness", callback_data: "wall|series|high_brightness" },
                  { text: "Normal Brightness", callback_data: "wall|series|normal_brightness" },
                ],
                [{ text: "Batal", callback_data: "wall|cancel|root" }],
              ],
            },
          })
          .catch(() => { });
      } else if (value === "toSize") {
        // kembali ke pilih size dengan seri yang sudah dipilih
        const seriesLabel = session.wallSeries ? session.wallSeries.replace(/_/g, " ").toUpperCase() : "VIDEOWALL";
        let sizeOptions = [];
        if (session.wallSeries === "high_brightness") {
          sizeOptions = [
            [{ text: "55 inch", callback_data: "wall|size|55inch" }]
          ];
        } else if (session.wallSeries === "normal_brightness") {
          sizeOptions = [
            [{ text: "46 inch", callback_data: "wall|size|46inch" }],
            [{ text: "49 inch", callback_data: "wall|size|49inch" }],
            [{ text: "55 inch", callback_data: "wall|size|55inch" }],
            [{ text: "65 inch", callback_data: "wall|size|65inch" }]
          ];
        }

        sizeOptions.push([
          { text: "⬅️ Kembali", callback_data: "wall|cancel|toSeries" },
          { text: "Batal", callback_data: "wall|cancel|root" }
        ]);

        bot
          .editMessageText(`${seriesLabel}\n\nPilih ukuran panel:`, {
            chat_id: chatId,
            message_id: query.message.message_id,
            reply_markup: {
              inline_keyboard: sizeOptions,
            },
          })
          .catch(() => { });
      } else if (value === "toBezel") {
        // kembali ke pilih bezel
        const bezelOptions = getBezelKeyboard(session.wallSeries, session.wallSize);

        bezelOptions.push([
          { text: "⬅️ Kembali", callback_data: "wall|cancel|toSize" },
          { text: "Batal", callback_data: "wall|cancel|root" }
        ]);

        bot
          .editMessageText(
            `Seri: ${session.wallSeries.replace(/_/g, " ").toUpperCase()}\nUkuran: ${session.wallSize}\n\nPilih bezel:`,
            {
              chat_id: chatId,
              message_id: query.message.message_id,
              reply_markup: {
                inline_keyboard: bezelOptions,
              },
            },
          )
          .catch(() => { });
      } else if (value === "toVipro") {
        // kembali ke pilih videoprocessor
        const totalOutputs = session.width * session.height;

        const hdmiMatrix = selectVideowallProcessor("HDMI Matrix", totalOutputs);
        const softwareProcessor = selectVideowallProcessor("Video Processor Software Base", totalOutputs);
        const ksBaseProcessor = selectVideowallProcessor("Video Processor KS Base", totalOutputs);
        const ksLiteProcessor = selectVideowallProcessor("Video Processor KS Lite", totalOutputs);
        const ksProProcessor = selectVideowallProcessor("Video Processor KS Pro", totalOutputs);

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

        bot.editMessageText(`Dimensi videowall: ${session.width}x${session.height} panel\nTotal output: ${totalOutputs}\n\nPilih Videoprocessor:`, {
          chat_id: chatId,
          message_id: query.message.message_id,
          reply_markup: {
            inline_keyboard: videoprocessorOptions,
          },
        });
      } else if (value === "toBracket") {
        const bracketOptions = pricelistData.accessories_videowall.filter(item => item.category === "Bracket");
        const bracketKeyboard = bracketOptions.map((b, idx) => [
          {
            text: b.item,
            callback_data: `wall|bracket|${idx}`,
          },
        ]);
        bracketKeyboard.push([
          { text: "⬅️ Kembali", callback_data: "wall|cancel|toVipro" },
          { text: "Batal", callback_data: "wall|cancel|root" },
        ]);

        bot.editMessageText(`Videoprocessor terpilih: ${session.videoprocessor ? session.videoprocessor.name : "Lewati"}\n\nPilih Bracket:`, {
          chat_id: chatId,
          message_id: query.message.message_id,
          reply_markup: {
            inline_keyboard: bracketKeyboard,
          },
        });
      } else if (value === "toUkuran") {
        // kembali ke input ukuran (tinggal kirim instruksi lagi)
        bot
          .editMessageText(
            `Jenis Videowall: ${session.wallType.replace(/_/g, " ").toUpperCase()}\n\nSilakan masukkan ukuran (milimeter), contoh: 2800x1600 atau 14000x6000`,
            {
              chat_id: chatId,
              message_id: query.message.message_id,
            },
          )
          .catch(() => { });
      }
    }

    bot.answerCallbackQuery(query.id);
  });
}

module.exports = {
  registerVideowallCommand,
};
