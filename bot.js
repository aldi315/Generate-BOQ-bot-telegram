const TelegramBot = require("node-telegram-bot-api");
const { TOKEN } = require("./config/config");
const { registerVideotronCommand } = require("./handlers/videotronCommand");
const { registerVideowallCommand } = require("./handlers/videowallCommand");
const { registerMessageHandler } = require("./handlers/messageHandler");

// Inisialisasi bot
const bot = new TelegramBot(TOKEN, { polling: true });

// Register semua command & handler
registerVideotronCommand(bot);
registerVideowallCommand(bot);
registerMessageHandler(bot);

console.log("BOQ Bot is running...");
