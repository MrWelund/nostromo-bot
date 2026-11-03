
import os
import logging
from telegram import Update
from telegram.ext import (
    Application,
    CommandHandler,
    MessageHandler,
    ChatMemberHandler,
    ContextTypes,
    filters,
)

logging.basicConfig(level=logging.INFO)
log = logging.getLogger("NOSTROMO")

RULES = """🌌 ПРАВИЛА «ГОРИЗОНТ СОБЫТИЙ»

1. Уважайте друг друга и чужое мнение.
2. Спорьте аргументами, без оскорблений.
3. Отличайте факты от гипотез.
4. Свобода мысли и обсуждения приветствуется.
5. Без спама, рекламы и провокаций.
6. Не переходите на личности.

Думай свободно. Сомневайся. Исследуй."""

async def start(update: Update, context: ContextTypes.DEFAULT_TYPE):
    await update.message.reply_text(
        "🚀 Я NOSTROMO — хранитель Горизонта событий.\n\n"
        "Рад видеть тебя! Используй /help для списка команд."
    )

async def help_command(update: Update, context: ContextTypes.DEFAULT_TYPE):
    await update.message.reply_text(
        "🌌 Команды NOSTROMO:\n"
        "/start — приветствие\n"
        "/help — помощь\n"
        "/rules — правила сообщества"
    )

async def rules(update: Update, context: ContextTypes.DEFAULT_TYPE):
    await update.message.reply_text(RULES)

async def welcome(update: Update, context: ContextTypes.DEFAULT_TYPE):
    for member in update.message.new_chat_members:
        if member.is_bot:
            continue
        await update.message.reply_text(
            f"🌌 Добро пожаловать, {member.full_name}!\n\n"
            "Ты на борту «Горизонта событий».\n"
            "Ознакомься с правилами командой /rules."
        )

def main():
    token = os.environ.get("BOT_TOKEN")
    if not token:
        raise RuntimeError("Не задан BOT_TOKEN")

    app = Application.builder().token(token).build()

    app.add_handler(CommandHandler("start", start))
    app.add_handler(CommandHandler("help", help_command))
    app.add_handler(CommandHandler("rules", rules))
    app.add_handler(
        MessageHandler(filters.StatusUpdate.NEW_CHAT_MEMBERS, welcome)
    )

    log.info("NOSTROMO запускается...")
    app.run_polling()

if __name__ == "__main__":
    main()
