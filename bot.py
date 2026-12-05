import asyncio
import logging
import os
import re

from aiogram import Bot, Dispatcher
from aiogram.client.default import DefaultBotProperties
from aiogram.filters import Command, CommandStart
from aiogram.types import (
    InlineKeyboardButton,
    InlineKeyboardMarkup,
    MenuButtonWebApp,
    Message,
    WebAppInfo,
)
from dotenv import load_dotenv

load_dotenv()

logging.basicConfig(level=logging.INFO)
logger = logging.getLogger(__name__)


def read_settings() -> tuple[str, str, str, int]:
    token = os.getenv("BOT_TOKEN", "").strip()
    webapp_url = os.getenv("WEBAPP_URL", "").strip()
    admin_username = os.getenv("ADMIN_USERNAME", "").strip().lstrip("@")
    admin_telegram_id = int(os.getenv("ADMIN_TELEGRAM_ID", "0").strip() or "0")

    if not token:
        raise ValueError("Укажите токен бота в BOT_TOKEN в файле .env.")
    if not webapp_url.startswith("https://"):
        raise ValueError("WEBAPP_URL должен быть публичным HTTPS-адресом мини-приложения.")
    if not re.fullmatch(r"[A-Za-z0-9_]{5,32}", admin_username):
        raise ValueError("Проверьте ADMIN_USERNAME в файле .env.")
    if admin_telegram_id <= 0:
        raise ValueError("Укажите числовой ADMIN_TELEGRAM_ID в файле .env.")

    return token, webapp_url, admin_username, admin_telegram_id


async def main() -> None:
    token, webapp_url, _, admin_telegram_id = read_settings()
    dispatcher = Dispatcher()

    def is_admin(message: Message) -> bool:
        return message.from_user is not None and message.from_user.id == admin_telegram_id

    @dispatcher.message(Command("admin"))
    async def admin(message: Message) -> None:
        if not is_admin(message):
            await message.answer("У вас нет прав администратора.")
            return
        await message.answer("Администраторский доступ активирован.")

    @dispatcher.message(CommandStart())
    async def start(message: Message) -> None:
        keyboard = InlineKeyboardMarkup(
            inline_keyboard=[
                [
                    InlineKeyboardButton(
                        text="Открыть каталог",
                        web_app=WebAppInfo(url=webapp_url),
                    )
                ]
            ]
        )
        await message.answer(
            "<b>Poster Lab</b>\nПостеры с автомобилями — выберите свой в каталоге.",
            reply_markup=keyboard,
        )

    async with Bot(
        token=token,
        default=DefaultBotProperties(parse_mode="HTML"),
    ) as bot:
        await bot.set_chat_menu_button(
            menu_button=MenuButtonWebApp(
                text="Открыть каталог",
                web_app=WebAppInfo(url=webapp_url),
            )
        )
        logger.info("Poster Lab запущен. Каталог: %s", webapp_url)
        await dispatcher.start_polling(bot)


if __name__ == "__main__":
    try:
        asyncio.run(main())
    except (ValueError, KeyboardInterrupt) as error:
        if isinstance(error, ValueError):
            raise SystemExit(str(error)) from error
