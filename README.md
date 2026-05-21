# BOQ Generator Telegram Bot

This is a Telegram Bot designed to generate Bill of Quantities (BOQ) for various LED display types, including Videotron (Indoor, Outdoor, COB) and Videowall.

## Features

- **Automated BOQ Generation:** Uses PowerShell scripts to calculate and generate BOQs.
- **Multiple Display Types:** Supports Videotron (Indoor, Outdoor, COB) and Videowall configurations.
- **Telegram Interface:** Easy-to-use interface via Telegram Bot using `node-telegram-bot-api`.
- **Data-Driven:** Pricing and marketing information are configurable via `pricelist.json` and `marketing.json`.

## Prerequisites

- [Node.js](https://nodejs.org/) installed
- [PowerShell](https://docs.microsoft.com/en-us/powershell/) (required for executing the `.ps1` generator scripts)
- A Telegram Bot Token from [@BotFather](https://t.me/botfather)

## Installation

1. Clone the repository:
   ```bash
   git clone https://github.com/aldi315/Generate-BOQ-bot-telegram.git
   cd Generate-BOQ-bot-telegram
   ```

2. Install dependencies:
   ```bash
   npm install
   ```

3. Set up your Bot Token (usually as an environment variable or in `bot.js`).

## Usage

You can run the bot by executing the batch file:
```bash
run-bot.bat
```
Or manually using Node.js:
```bash
node bot.js
```

## Structure

- `bot.js` - Main Telegram Bot application.
- `New-BOQVideotron.ps1` - BOQ Generator for standard Videotron.
- `New-BOQVideotronCOB.ps1` - BOQ Generator for COB Videotron.
- `New-BOQVideotronOutdoor.ps1` - BOQ Generator for Outdoor Videotron.
- `New-BOQVideowall.ps1` - BOQ Generator for Videowall.
- `pricelist.json` / `marketing.json` - Configuration files for pricing and marketing info.
- `template/` - Contains Excel/Word templates used by the PS scripts.
- `quotations/` - Directory where generated BOQs are saved.

## License
ISC
