const {
  ALLOWED_USERS,
  marketingList,
  pricelistData,
} = require("../config/config");
const { sessions, getSession } = require("../utils/session");
const { ensureAllowed } = require("../utils/access");
const { createAndSendBOQVideotron } = require("../services/videotronService");

function registerVideotronCommand(bot) {
  // /videotron command
  bot.onText(/\/videotron/i, (msg) => {
    const chatId = msg.chat.id;

    if (!ensureAllowed(bot, msg)) return;

    sessions[chatId] = {}; // reset state

    bot.sendMessage(chatId, "Pilih jenis Videotron:", {
      reply_markup: {
        inline_keyboard: [
          [
            { text: "Indoor", callback_data: "boq|jenis|indoor" },
            { text: "Outdoor", callback_data: "boq|jenis|outdoor" },
          ],
          [{ text: "Indoor COB", callback_data: "boq|jenis|indoor_cob" }],
          [{ text: "Batal", callback_data: "boq|cancel|root" }],
        ],
      },
    });
  });

  // handle callback query untuk prefix boq|*
  bot.on("callback_query", (query) => {
    const chatId = query.message.chat.id;
    const data = query.data || "";

    // hanya handle prefix boq|
    if (!data.startsWith("boq|")) return;

    if (!ALLOWED_USERS.has(chatId)) {
      bot.answerCallbackQuery(query.id, { text: "Akses belum diizinkan." });
      return;
    }

    const session = getSession(chatId);
    const parts = data.split("|");
    const action = parts[1];
    const value = parts[2];

    if (action === "jenis") {
      // Handle videotron jenis (existing logic)
      session.mode = value; // indoor / outdoor

      // pilih pitch: beda list untuk indoor & outdoor sesuai pricelist
      let keyboard = [];
      if (value === "indoor") {
        // model dari videotron_indoor
        keyboard = [
          [
            { text: "P1.25", callback_data: "boq|pitch|P1.25" },
            { text: "P1.538", callback_data: "boq|pitch|P1.538" },
            { text: "P1.86", callback_data: "boq|pitch|P1.86" },
          ],
          [
            { text: "P2", callback_data: "boq|pitch|P2" },
            { text: "P2.5", callback_data: "boq|pitch|P2.5" },
            { text: "P2.6", callback_data: "boq|pitch|P2.6" },
          ],
          [
            { text: "P3.3", callback_data: "boq|pitch|P3.3" },
            { text: "P2.97", callback_data: "boq|pitch|P2.97" },
            { text: "P3.076", callback_data: "boq|pitch|P3.076" },
          ],
          [
            { text: "P3.9", callback_data: "boq|pitch|P3.9" },
            { text: "P4", callback_data: "boq|pitch|P4" },
          ],
        ];
      } else if (value === "outdoor") {
        // model dari videotron_outdoor
        keyboard = [
          [
            { text: "P2.5", callback_data: "boq|pitch|P2.5" },
            { text: "P2.6", callback_data: "boq|pitch|P2.6" },
            { text: "P2.97", callback_data: "boq|pitch|P2.97" },
          ],
          [
            { text: "P3.9", callback_data: "boq|pitch|P3.9" },
            { text: "P4", callback_data: "boq|pitch|P4" },
            { text: "P5", callback_data: "boq|pitch|P5" },
          ],
          [
            { text: "P6.67", callback_data: "boq|pitch|P6.67" },
            { text: "P8", callback_data: "boq|pitch|P8" },
            { text: "P10", callback_data: "boq|pitch|P10" },
          ],
        ];
      } else if (value === "indoor_cob") {
        // model indoor COB (hanya P0.93)
        keyboard = [
          [
            { text: "P0.93", callback_data: "boq|pitch|P0.93" },
            { text: "P1.25", callback_data: "boq|pitch|P1.25" },
            { text: "P1.56", callback_data: "boq|pitch|P1.56" },
          ],
        ];
      } else {
        bot.answerCallbackQuery(query.id, { text: "Jenis tidak valid." });
        return;
      }

      // tambahkan baris navigasi umum
      keyboard.push([
        { text: "⬅️ Kembali", callback_data: "boq|cancel|toJenis" },
        { text: "Batal", callback_data: "boq|cancel|root" },
      ]);

      bot.editMessageText(`Mode: ${value.toUpperCase()}\n\nPilih pitch:`, {
        chat_id: chatId,
        message_id: query.message.message_id,
        reply_markup: {
          inline_keyboard: keyboard,
        },
      });
    } else if (action === "pitch") {
      session.pitch = value;

      // Untuk indoor dengan varian Hongsheng, Nationstar, Flexibel, GOB
      if (
        session.mode === "indoor" &&
        ["P1.25", "P1.538", "P1.86", "P2"].includes(value)
      ) {
        bot.editMessageText(
          `Mode: ${session.mode.toUpperCase()}\nPitch: ${value}\n\nPilih tipe ${value}:`,
          {
            chat_id: chatId,
            message_id: query.message.message_id,
            reply_markup: {
              inline_keyboard: [
                [
                  {
                    text: `${value} Hongsheng`,
                    callback_data: "boq|variant|Hongsheng",
                  },
                ],
                [
                  {
                    text: `${value} Flexibel`,
                    callback_data: "boq|variant|Flexibel",
                  },
                  { text: `${value} GOB`, callback_data: "boq|variant|GOB" },
                ],
                [
                  { text: "⬅️ Kembali", callback_data: "boq|cancel|toJenis" },
                  { text: "Batal", callback_data: "boq|cancel|root" },
                ],
              ],
            },
          },
        );
      } else if (session.mode === "indoor" && ["P2.5"].includes(value)) {
        bot.editMessageText(
          `Mode: ${session.mode.toUpperCase()}\nPitch: ${value}\n\nPilih tipe ${value}:`,
          {
            chat_id: chatId,
            message_id: query.message.message_id,
            reply_markup: {
              inline_keyboard: [
                [
                  {
                    text: `${value} Hongsheng`,
                    callback_data: "boq|variant|Hongsheng",
                  },
                ],
                [
                  {
                    text: `${value} Flexibel`,
                    callback_data: "boq|variant|Flexibel",
                  },
                  { text: `${value} GOB`, callback_data: "boq|variant|GOB" },
                ],
                [
                  {
                    text: `${value} Kabinet 720x400`,
                    callback_data: "boq|variant|Kabinet 720x400",
                  },
                  {
                    text: `${value} Modul 360x200`,
                    callback_data: "boq|variant|Modul 360x200",
                  },
                ],
                [
                  { text: "⬅️ Kembali", callback_data: "boq|cancel|toJenis" },
                  { text: "Batal", callback_data: "boq|cancel|root" },
                ],
              ],
            },
          },
        );
      } else if (
        session.mode === "indoor" &&
        ["P2.6", "P2.97", "P3.9"].includes(value)
      ) {
        bot.editMessageText(
          `Mode: ${session.mode.toUpperCase()}\nPitch: ${value}\n\nPilih tipe ${value}:`,
          {
            chat_id: chatId,
            message_id: query.message.message_id,
            reply_markup: {
              inline_keyboard: [
                [
                  {
                    text: `${value} Modul 250x250`,
                    callback_data: "boq|variant|Modul 250x250",
                  },
                ],
                [
                  {
                    text: `${value} Die Cast 500x500`,
                    callback_data: `boq|variant|Die Cast 500x500`,
                  },
                  {
                    text: `${value} Die Cast 500x1000`,
                    callback_data: `boq|variant|Die Cast 500x1000`,
                  },
                ],
                [
                  { text: "⬅️ Kembali", callback_data: "boq|cancel|toJenis" },
                  { text: "Batal", callback_data: "boq|cancel|root" },
                ],
              ],
            },
          },
        );
      } else if (session.mode === "indoor" && ["P3.3"].includes(value)) {
        bot.editMessageText(
          `Mode: ${session.mode.toUpperCase()}\nPitch: ${value}\n\nPilih tipe ${value}:`,
          {
            chat_id: chatId,
            message_id: query.message.message_id,
            reply_markup: {
              inline_keyboard: [
                [
                  {
                    text: `${value} Kabinet 720x400`,
                    callback_data: `boq|variant|Kabinet 720x400`,
                  },
                  {
                    text: `${value} Modul 360x200`,
                    callback_data: `boq|variant|Modul 360x200`,
                  },
                ],
                [
                  { text: "⬅️ Kembali", callback_data: "boq|cancel|toJenis" },
                  { text: "Batal", callback_data: "boq|cancel|root" },
                ],
              ],
            },
          },
        );
      } else if (session.mode === "indoor" && ["P4"].includes(value)) {
        bot.editMessageText(
          `Mode: ${session.mode.toUpperCase()}\nPitch: ${value}\n\nPilih tipe ${value}:`,
          {
            chat_id: chatId,
            message_id: query.message.message_id,
            reply_markup: {
              inline_keyboard: [
                [
                  {
                    text: `${value} Modul 432x192`,
                    callback_data: `boq|variant|Modul 432x192`,
                  },
                  {
                    text: `${value} Modul 320x160`,
                    callback_data: `boq|variant|Modul 320x160`,
                  },
                ],
                [
                  { text: "⬅️ Kembali", callback_data: "boq|cancel|toJenis" },
                  { text: "Batal", callback_data: "boq|cancel|root" },
                ],
              ],
            },
          },
        );
      } else if (
        session.mode === "outdoor" &&
        ["P2.5", "P4", "P5", "P6.67", "P8", "P10"].includes(value)
      ) {
        bot.editMessageText(
          `Mode: ${session.mode.toUpperCase()}\nPitch: ${value}\n\nPilih tipe ${value}:`,
          {
            chat_id: chatId,
            message_id: query.message.message_id,
            reply_markup: {
              inline_keyboard: [
                [
                  {
                    text: `${value} Hongsheng`,
                    callback_data: `boq|variant|Hongsheng`,
                  },
                ],
                [
                  { text: "⬅️ Kembali", callback_data: "boq|cancel|toJenis" },
                  { text: "Batal", callback_data: "boq|cancel|root" },
                ],
              ],
            },
          },
        );
      } else if (
        session.mode === "outdoor" &&
        ["P2.6", "P2.97", "P3.9"].includes(value)
      ) {
        bot.editMessageText(
          `Mode: ${session.mode.toUpperCase()}\nPitch: ${value}\n\nPilih tipe ${value}:`,
          {
            chat_id: chatId,
            message_id: query.message.message_id,
            reply_markup: {
              inline_keyboard: [
                [
                  {
                    text: `${value} Die Cast 500x500`,
                    callback_data: `boq|variant|Die Cast 500x500`,
                  },
                  {
                    text: `${value} Die Cast 500x1000`,
                    callback_data: `boq|variant|Die Cast 500x1000`,
                  },
                ],
                [
                  { text: "⬅️ Kembali", callback_data: "boq|cancel|toJenis" },
                  { text: "Batal", callback_data: "boq|cancel|root" },
                ],
              ],
            },
          },
        );
      } else {
        // selain itu langsung minta ukuran
        bot.editMessageText(
          `Mode: ${session.mode.toUpperCase()}\nPitch: ${value}\n\nSilakan masukkan ukuran (milimeter), contoh: 2800x1600 atau 14000x6000`,
          {
            chat_id: chatId,
            message_id: query.message.message_id,
          },
        );
      }
    } else if (action === "variant") {
      session.variant = value; // Hongsheng / Nationstar / Flexibel / GOB

      bot.editMessageText(
        `Mode: ${session.mode.toUpperCase()}\nPitch: ${session.pitch}\nVariant: ${value}\n\nSilakan masukkan ukuran (milimeter), contoh: 2800x1600 atau 14000x6000`,
        {
          chat_id: chatId,
          message_id: query.message.message_id,
        },
      );
    } else if (action === "frame") {
      session.frameOrBracket = value; // allumunium / tacosheet

      const marketingKeyboard = marketingList.map((m, idx) => [
        {
          text: `${idx + 1}. ${m.nama}`,
          callback_data: `boq|mkt|${idx}`,
        },
      ]);
      marketingKeyboard.push([
        { text: "⬅️ Kembali", callback_data: "boq|cancel|toUkuran" },
        { text: "Batal", callback_data: "boq|cancel|root" },
      ]);

      bot.sendMessage(chatId, "Pilih Marketing:", {
        reply_markup: {
          inline_keyboard: marketingKeyboard,
        },
      });
    } else if (action === "bracket") {
      // Videotron outdoor bracket selection
      session.frameOrBracket = value; // floor / wallmount

      const marketingKeyboard = marketingList.map((m, idx) => [
        {
          text: `${idx + 1}. ${m.nama}`,
          callback_data: `boq|mkt|${idx}`,
        },
      ]);
      marketingKeyboard.push([
        { text: "⬅️ Kembali", callback_data: "boq|cancel|toUkuran" },
        { text: "Batal", callback_data: "boq|cancel|root" },
      ]);

      bot.sendMessage(chatId, "Pilih Marketing:", {
        reply_markup: {
          inline_keyboard: marketingKeyboard,
        },
      });
      // tunggu pilihan marketing, createAndSendBOQVideotron dipanggil di aksi mkt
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

      createAndSendBOQVideotron(bot, chatId, session);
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
          .editMessageText("Pilih jenis Videotron:", {
            chat_id: chatId,
            message_id: query.message.message_id,
            reply_markup: {
              inline_keyboard: [
                [
                  { text: "Indoor", callback_data: "boq|jenis|indoor" },
                  { text: "Outdoor", callback_data: "boq|jenis|outdoor" },
                ],
                [{ text: "Indoor COB", callback_data: "boq|jenis|indoor_cob" }],
                [{ text: "Batal", callback_data: "boq|cancel|root" }],
              ],
            },
          })
          .catch(() => { });
      } else if (value === "toUkuran") {
        // kembali ke input ukuran (tinggal kirim instruksi lagi)
        bot
          .editMessageText(
            `Mode: ${session.mode.toUpperCase()}\nPitch: ${session.pitch}\n\nSilakan masukkan ukuran (milimeter), contoh: 2800x1600 atau 14000x6000`,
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
  registerVideotronCommand,
};
