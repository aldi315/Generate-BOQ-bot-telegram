const TelegramBot = require("node-telegram-bot-api");
const { exec } = require("child_process");
const path = require("path");
const fs = require("fs");

// load pricelist
const pricelistData = JSON.parse(
  fs.readFileSync(path.join(__dirname, "pricelist.json"), "utf8"),
);

// load marketing list
const marketingList = JSON.parse(
  fs.readFileSync(path.join(__dirname, "marketing.json"), "utf8"),
).marketing;

// Function to select videoprocessor based on total outputs
function selectVideowallProcessor(category, totalOutputs) {
  const processors = pricelistData.accessories_videowall.filter(item => item.category === category);

  // Find the first processor that has enough outputs
  return processors.find(p => p.output !== undefined && p.output >= totalOutputs) || null;
}

// Allowlist & admin config
const ALLOWED_USERS = new Set([
  816280766, // Aldi
  930290848,
]);

const ADMIN_CHAT_ID = 816280766; // admin utama

// Track pending approvals
const pendingApprovals = {};

// const TOKEN = "8743489264:AAEV0WNbAtYlsL4BzUlsyGD8ZEPJGgriOE4"; // ganti ini dengan token bot Bos
const bot = new TelegramBot(TOKEN, { polling: true });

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
      wallModel: null, // 'VW.55-35.LH', dll (videowall)
      wallType: null, // legacy support for old videowall flow
      videoprocessor: null, // selected videoprocessor for videowall
      bracket: null, // selected bracket for videowall
      marketing: null, // { nama, email, nomor }
    };
  }
  return sessions[chatId];
}

function ensureAllowed(msg) {
  const chatId = msg.chat.id;

  if (ALLOWED_USERS.has(chatId)) {
    return true;
  }

  if (!pendingApprovals[chatId]) {
    pendingApprovals[chatId] = true;

    const name = msg.from?.first_name || msg.chat.title || "Unknown";
    const username = msg.from?.username ? `@${msg.from.username}` : "-";

    if (ADMIN_CHAT_ID) {
      bot.sendMessage(
        ADMIN_CHAT_ID,
        `🚫 Permintaan akses baru ke BOQ bot.\n` +
        `Chat ID : ${chatId}\n` +
        `Nama    : ${name}\n` +
        `Username: ${username}\n\n` +
        `Untuk mengizinkan, tambahkan chatId ini ke ALLOWED_USERS di bot.js.`,
      );
    }
  }

  bot.sendMessage(
    chatId,
    "Maaf, kamu belum diizinkan menggunakan bot ini.\n" +
    "Admin perlu approve dulu sebelum kamu bisa akses.",
  );

  return false;
}

// /videotron command
bot.onText(/\/videotron/i, (msg) => {
  const chatId = msg.chat.id;

  if (!ensureAllowed(msg)) return;

  sessions[chatId] = {}; // reset state

  bot.sendMessage(chatId, "Pilih jenis Videotron:", {
    reply_markup: {
      inline_keyboard: [
        [
          { text: "Indoor", callback_data: "boq|jenis|indoor" },
          { text: "Outdoor", callback_data: "boq|jenis|outdoor" },
        ],
        [
          { text: "Indoor COB", callback_data: "boq|jenis|indoor_cob" },
        ],
        [{ text: "Batal", callback_data: "boq|cancel|root" }],
      ],
    },
  });
});

// /videowall command
bot.onText(/\/videowall/i, (msg) => {
  const chatId = msg.chat.id;

  if (!ensureAllowed(msg)) return;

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

// handle inline button
bot.on("callback_query", (query) => {
  const chatId = query.message.chat.id;

  if (!ALLOWED_USERS.has(chatId)) {
    bot.answerCallbackQuery(query.id, { text: "Akses belum diizinkan." });
    return;
  }

  const data = query.data || "";
  const session = getSession(chatId);

  if (!data.startsWith("boq|") && !data.startsWith("wall|")) return;

  const parts = data.split("|"); // [ 'boq'/'wall', 'jenis', 'indoor' ] atau [ 'wall', 'jenis', 'rigid_indoor' ]
  const prefix = parts[0]; // 'boq' atau 'wall'
  const action = parts[1];
  const value = parts[2];

  if (action === "jenis") {
    if (prefix === "wall") {
      // Handle videowall jenis (old implementation - keeping for compatibility)
      session.wallType = value; // rigid_indoor, flex_indoor, rigid_outdoor, flex_outdoor

      bot.editMessageText(
        `Jenis Videowall: ${value.replace(/_/g, " ").toUpperCase()}\n\nSilakan masukkan ukuran (milimeter), contoh: 2800x1600 atau 14000x6000`,
        {
          chat_id: chatId,
          message_id: query.message.message_id,
        },
      );
    } else {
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
        ]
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
    }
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
    // Handle videowall size selection
    session.wallSize = value; // 46inch, 49inch, 55inch, 65inch

    let modelOptions = [];
    if (session.wallSeries === "high_brightness") {
      if (value === "55inch") {
        modelOptions = [
          [{ text: "VW.55-35.LH (3.5mm bezel)", callback_data: "wall|model|VW.55-35.LH" }],
          [{ text: "VW.55-18.LH (1.8mm bezel)", callback_data: "wall|model|VW.55-18.LH" }],
          [{ text: "VW.55-08.LH (0.88mm bezel)", callback_data: "wall|model|VW.55-08.LH" }]
        ];
      }
    } else if (session.wallSeries === "normal_brightness") {
      if (value === "46inch") {
        modelOptions = [
          [{ text: "VW.46-35.BL (3.5mm bezel)", callback_data: "wall|model|VW.46-35.BL" }],
          [{ text: "VW.46-17.BL (1.7mm bezel)", callback_data: "wall|model|VW.46-17.BL" }],
          [{ text: "VW.46-08.BL (0.88mm bezel)", callback_data: "wall|model|VW.46-08.BL" }]
        ];
      } else if (value === "49inch") {
        modelOptions = [
          [{ text: "VW.49-35.BL (3.5mm bezel)", callback_data: "wall|model|VW.49-35.BL" }]
        ];
      } else if (value === "55inch") {
        modelOptions = [
          [{ text: "VW.55-35.BL (3.5mm bezel)", callback_data: "wall|model|VW.55-35.BL" }],
          [{ text: "VW.55-17.BL (1.7mm bezel)", callback_data: "wall|model|VW.55-17.BL" }],
          [{ text: "VW.55-08.BL (0.88mm bezel)", callback_data: "wall|model|VW.55-08.BL" }]
        ];
      } else if (value === "65inch") {
        modelOptions = [
          [{ text: "VW.65-35.BL (3.5mm bezel)", callback_data: "wall|model|VW.65-35.BL" }]
        ];
      }
    }

    modelOptions.push([
      { text: "⬅️ Kembali", callback_data: "wall|cancel|toSize" },
      { text: "Batal", callback_data: "wall|cancel|root" }
    ]);

    bot.editMessageText(
      `Seri: ${session.wallSeries.replace(/_/g, " ").toUpperCase()}\nUkuran: ${value}\n\nPilih model panel:`,
      {
        chat_id: chatId,
        message_id: query.message.message_id,
        reply_markup: {
          inline_keyboard: modelOptions,
        },
      },
    );
  } else if (action === "model") {
    // Handle videowall model selection
    session.wallModel = value; // VW.{size}-{bezel}.{LH/BL}

    bot.editMessageText(
      `Seri: ${session.wallSeries.replace(/_/g, " ").toUpperCase()}\nUkuran: ${session.wallSize}\nModel: ${value}\n\nSilakan masukkan ukuran videowall (dalam panel), contoh: 3x3 atau 5x4`,
      {
        chat_id: chatId,
        message_id: query.message.message_id,
      },
    );
  } else if (action === "pitch") {
    session.pitch = value;

    // Untuk indoor dengan varian Hongsheng, Nationstar, Flexibel, GOB
    if (
      session.mode === "indoor" &&
      ["P1.25", "P1.538", "P1.86", "P2", "P2.5"].includes(value)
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
                {
                  text: `${value} Nationstar`,
                  callback_data: "boq|variant|Nationstar",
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
                { text: "⬅️ Kembali", callback_data: "boq|cancel|toPitch" },
                { text: "Batal", callback_data: "boq|cancel|root" },
              ],
            ],
          },
        },
      );
    } else if (
      session.mode === "outdoor" &&
      [
        "P2.5",
        "P2.6",
        "P2.97",
        "P3.9",
        "P4",
        "P5",
        "P6.67",
        "P8",
        "P10",
      ].includes(value)
    ) {
      // Outdoor dengan 2 varian umum: Hongsheng / Nationstar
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
                {
                  text: `${value} Nationstar`,
                  callback_data: `boq|variant|Nationstar`,
                },
              ],
              [
                { text: "⬅️ Kembali", callback_data: "boq|cancel|toPitch" },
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
  } else if (action === "vipro") {
    if (prefix === "wall") {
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
    }
  } else if (action === "bracket") {
    if (prefix === "wall") {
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
    } else {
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
    }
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
    };

    if (prefix === "wall") {
      createAndSendVideowall(chatId, session);
    } else {
      createAndSendBOQVideotron(chatId, session);
    }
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
      if (prefix === "wall") {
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
      } else {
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
                [
                  { text: "Indoor COB", callback_data: "boq|jenis|indoor_cob" },
                ],
                [{ text: "Batal", callback_data: "boq|cancel|root" }],
              ],
            },
          })
          .catch(() => { });
      }
    } else if (value === "toPitch") {
      // kembali ke pilih pitch dengan mode yang sudah dipilih
      const modeLabel = session.mode ? session.mode.toUpperCase() : "BOQ";
      bot
        .editMessageText(`Mode: ${modeLabel}\n\nPilih pitch:`, {
          chat_id: chatId,
          message_id: query.message.message_id,
          reply_markup: {
            inline_keyboard: [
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
                { text: "P2.97", callback_data: "boq|pitch|P2.97" },
                { text: "P3.076", callback_data: "boq|pitch|P3.076" },
                { text: "P3.3", callback_data: "boq|pitch|P3.3" },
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
              [
                { text: "PP4", callback_data: "boq|pitch|PP4" },
                { text: "PP5", callback_data: "boq|pitch|PP5" },
                { text: "PP5.2", callback_data: "boq|pitch|PP5.2" },
              ],
              [
                { text: "PP6.25", callback_data: "boq|pitch|PP6.25" },
                { text: "PP6.67", callback_data: "boq|pitch|PP6.67" },
              ],
              [
                { text: "⬅️ Kembali", callback_data: "boq|cancel|toJenis" },
                { text: "Batal", callback_data: "boq|cancel|root" },
              ],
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
    } else if (value === "toModel") {
      // kembali ke pilih model dengan size yang sudah dipilih
      let modelOptions = [];
      if (session.wallSeries === "high_brightness") {
        if (session.wallSize === "55inch") {
          modelOptions = [
            [{ text: "VW.55-35.LH (3.5mm bezel)", callback_data: "wall|model|VW.55-35.LH" }],
            [{ text: "VW.55-18.LH (1.8mm bezel)", callback_data: "wall|model|VW.55-18.LH" }],
            [{ text: "VW.55-08.LH (0.88mm bezel)", callback_data: "wall|model|VW.55-08.LH" }]
          ];
        }
      } else if (session.wallSeries === "normal_brightness") {
        if (session.wallSize === "46inch") {
          modelOptions = [
            [{ text: "VW.46-35.BL (3.5mm bezel)", callback_data: "wall|model|VW.46-35.BL" }],
            [{ text: "VW.46-17.BL (1.7mm bezel)", callback_data: "wall|model|VW.46-17.BL" }],
            [{ text: "VW.46-08.BL (0.88mm bezel)", callback_data: "wall|model|VW.46-08.BL" }]
          ];
        } else if (session.wallSize === "49inch") {
          modelOptions = [
            [{ text: "VW.49-35.BL (3.5mm bezel)", callback_data: "wall|model|VW.49-35.BL" }]
          ];
        } else if (session.wallSize === "55inch") {
          modelOptions = [
            [{ text: "VW.55-35.BL (3.5mm bezel)", callback_data: "wall|model|VW.55-35.BL" }],
            [{ text: "VW.55-17.BL (1.7mm bezel)", callback_data: "wall|model|VW.55-17.BL" }],
            [{ text: "VW.55-08.BL (0.88mm bezel)", callback_data: "wall|model|VW.55-08.BL" }]
          ];
        } else if (session.wallSize === "65inch") {
          modelOptions = [
            [{ text: "VW.65-35.BL (3.5mm bezel)", callback_data: "wall|model|VW.65-35.BL" }]
          ];
        }
      }

      modelOptions.push([
        { text: "⬅️ Kembali", callback_data: "wall|cancel|toSize" },
        { text: "Batal", callback_data: "wall|cancel|root" }
      ]);

      bot
        .editMessageText(
          `Seri: ${session.wallSeries.replace(/_/g, " ").toUpperCase()}\nUkuran: ${session.wallSize}\n\nPilih model panel:`,
          {
            chat_id: chatId,
            message_id: query.message.message_id,
            reply_markup: {
              inline_keyboard: modelOptions,
            },
          },
        )
        .catch(() => { });
    } else if (value === "toVipro") {
      // kembali ke pilih videoprocessor
      const totalOutputs = session.width * session.height;

      // Recreate videoprocessor options (same logic as in message handler)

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
        { text: "⬅️ Kembali", callback_data: "wall|cancel|toModel" },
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
      if (prefix === "wall") {
        bot
          .editMessageText(
            `Jenis Videowall: ${session.wallType.replace(/_/g, " ").toUpperCase()}\n\nSilakan masukkan ukuran (milimeter), contoh: 2800x1600 atau 14000x6000`,
            {
              chat_id: chatId,
              message_id: query.message.message_id,
            },
          )
          .catch(() => { });
      } else {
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
  }

  bot.answerCallbackQuery(query.id);
});

// handle input ukuran (setelah pitch dipilih untuk boq atau wallType dipilih untuk wall)
bot.on("message", (msg) => {
  const chatId = msg.chat.id;
  const text = (msg.text || "").trim();

  // abaikan kalau ini command /videotron atau /videowall (sudah ditangani di onText)
  if (text.startsWith("/videotron") || text.startsWith("/videowall")) return;

  if (!ALLOWED_USERS.has(chatId)) return;

  const session = getSession(chatId);

  // Cek apakah ini flow BOQ (videotron) atau flow WALL (videowall)
  const isBoqFlow = session.mode && session.pitch;
  const isWallFlow = session.wallSeries && session.wallSize && session.wallModel;

  // kalau belum ada flow, abaikan
  if (!isBoqFlow && !isWallFlow) return;

  // Function to select videoprocessor (moved to global scope)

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
        { text: "⬅️ Kembali", callback_data: "wall|cancel|toModel" },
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

      if (session.mode === "indoor") {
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

// fungsi untuk eksekusi PowerShell dan kirim file
function createAndSendBOQVideotron(chatId, session) {
  const mode = session.mode;
  const pitch = session.pitch;
  const Lebar = session.width;
  const Tinggi = session.height;
  const fb = session.frameOrBracket;
  const variant = session.variant; // bisa null kalau tidak dipilih
  const marketing = session.marketing; // { nama, email, nomor }
  const marketingArgs = marketing
    ? ` -MarketingNama \"${marketing.nama}\" -MarketingNomor \"${marketing.nomor}\" -MarketingEmail \"${marketing.email}\"`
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


  if (mode === "indoor") {
    outFile = `C:\\Users\\Matahari LED\\.openclaw\\boq-bot\\quotations\\indoor\\BOQ_Indoor_${pitch}_${Lebar}x${Tinggi}_${fb}.xlsx`;
    const variantArg = variant ? ` -Variant "${variant}"` : "";
    psCommand =
      `powershell -File "C:\\Users\\Matahari LED\\.openclaw\\boq-bot\\New-BOQVideotron.ps1"` +
      ` -Model "${pitch}" -Lebar ${Lebar} -Tinggi ${Tinggi} -Frame "${fb}"${variantArg}${marketingArgs} -OutputFile "${outFile}"`;
  } else if (mode === "outdoor") {
    outFile = `C:\\Users\\Matahari LED\\.openclaw\\boq-bot\\quotations\\outdoor\\BOQ_Outdoor_${pitch}_${Lebar}x${Tinggi}_${fb}.xlsx`;
    const variantArg = variant ? ` -Variant "${variant}"` : "";
    psCommand =
      `powershell -File "C:\\Users\\Matahari LED\\.openclaw\\boq-bot\\New-BOQVideotronOutdoor.ps1"` +
      ` -Model "${pitch}" -Lebar ${Lebar} -Tinggi ${Tinggi} -Bracket "${fb}"${variantArg}${marketingArgs} -OutputFile "${outFile}"`;
  } else if (mode === "indoor_cob") {
    outFile = `C:\\Users\\Matahari LED\\.openclaw\\boq-bot\\quotations\\indoor_cob\\BOQ_IndoorCOB_${pitch}_${Lebar}x${Tinggi}.xlsx`;
    psCommand =
      `powershell -File "C:\\Users\\Matahari LED\\.openclaw\\boq-bot\\New-BOQVideotronCOB.ps1"` +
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

// fungsi untuk videowall
function createAndSendVideowall(chatId, session) {
  const wallSeries = session.wallSeries; // high_brightness or normal_brightness
  const wallSize = session.wallSize; // 46inch, 49inch, 55inch, 65inch
  const wallModel = session.wallModel; // VW.{size}-{bezel}.{LH/BL}
  const panelWidth = session.width; // jumlah panel lebar
  const panelHeight = session.height; // jumlah panel tinggi
  const marketing = session.marketing; // { nama, email, nomor }

  if (!wallSeries || !wallSize || !wallModel || !panelWidth || !panelHeight || !marketing) {
    bot.sendMessage(
      chatId,
      "Data belum lengkap, silakan mulai lagi dengan /videowall",
    );
    sessions[chatId] = {};
    return;
  }

  // Extract size and bezel from wallModel (VW.55-35.LH)
  const cleanModelParts = wallModel.replace('VW.', '').split('.'); // ["55-35", "LH"]
  const sizeAndBezel = cleanModelParts[0].split('-'); // ["55", "35"]
  const sizePart = sizeAndBezel[0]; // 55
  const bezelPart = sizeAndBezel[1]; // 35
  const seriesShort = wallSeries === 'high_brightness' ? 'high' : 'normal';

  const marketingArgs = marketing
    ? ` -MarketingNama \"${marketing.nama}\" -MarketingNomor \"${marketing.nomor}\" -MarketingEmail \"${marketing.email}\"`
    : "";

  const videoprocessorArgs = session.videoprocessor
    ? ` -VideoprocessorName \"${session.videoprocessor.name}\" -VideoprocessorPrice ${session.videoprocessor.price}`
    : "";

  const bracketArgs = session.bracket
    ? ` -BracketName \"${session.bracket.name}\" -BracketPrice ${session.bracket.price}`
    : "";

  bot.sendMessage(
    chatId,
    `Membuat Videowall BOQ...\nSeri: ${wallSeries.replace(/_/g, " ").toUpperCase()}\nUkuran Panel: ${wallSize}\nModel: ${wallModel}\nDimensi: ${panelWidth}x${panelHeight} panel\nVideoprocessor: ${session.videoprocessor ? session.videoprocessor.name : 'Tidak ada'}\nBracket: ${session.bracket ? session.bracket.name : 'Tidak ada'}\nMarketing: ${marketing.nama}`,
  );

  const outFile = `C:\\Users\\Matahari LED\\.openclaw\\boq-bot\\quotations\\videowall\\BOQ_Videowall_${wallModel}_${panelWidth}x${panelHeight}.xlsx`;
  const psCommand =
    `powershell -File "C:\\Users\\Matahari LED\\.openclaw\\boq-bot\\New-BOQVideowall.ps1"` +
    ` -Size "${sizePart}" -Bezel "${bezelPart}" -Series "${seriesShort}" -colVidwall ${panelWidth} -rowVidwall ${panelHeight}${marketingArgs}${videoprocessorArgs}${bracketArgs} -OutputFile "${outFile}"`;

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

