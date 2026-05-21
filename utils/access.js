const { ALLOWED_USERS, ADMIN_CHAT_ID } = require("../config/config");

// Track pending approvals
const pendingApprovals = {};

function ensureAllowed(bot, msg) {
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
        `Untuk mengizinkan, tambahkan chatId ini ke ALLOWED_USERS di config/config.js.`,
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

module.exports = {
  ensureAllowed,
  pendingApprovals,
};
