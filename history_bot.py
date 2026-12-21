#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""بوت "مؤرخ" — نسخة ملف واحد.

مساعد تاريخ لطلاب الإعدادي والثانوي في مصر. بيشتغل على تيليجرام بالعربي،
والإجابات من Gemini من جوجل.

التشغيل:  python history_bot.py
المتغيرات المطلوبة (في إعدادات الاستضافة، مش في الكود):
    TELEGRAM_BOT_TOKEN   توكن البوت من BotFather
    GEMINI_API_KEY       مفتاح Gemini API من Google AI Studio
اختيارية:
    GEMINI_MODEL (افتراضي gemini-3.8-flash), MAX_OUTPUT_TOKENS (2000),
    THINKING_LEVEL (low), RATE_LIMIT_REQUESTS (12), RATE_LIMIT_WINDOW_SECONDS (600),
    HISTORY_TURNS (3), REQUEST_TIMEOUT_SECONDS (60), PORT (7860)
"""

from __future__ import annotations

import asyncio
import logging
import os
import random
import threading
import time
from collections import deque
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from typing import Any, Deque, Dict, List, Tuple

import httpx
from telegram import Update
from telegram.constants import ChatAction
from telegram.ext import (
    Application,
    ApplicationBuilder,
    CommandHandler,
    ContextTypes,
    MessageHandler,
    filters,
)

# =====================================================================
# 1) الإعدادات
# =====================================================================

def _env_str(name: str, default: str = "") -> str:
    return os.environ.get(name, default).strip()


def _env_int(name: str, default: int) -> int:
    try:
        return int(_env_str(name) or default)
    except ValueError:
        return default


def _env_float(name: str, default: float) -> float:
    try:
        return float(_env_str(name) or default)
    except ValueError:
        return default


TELEGRAM_BOT_TOKEN = _env_str("TELEGRAM_BOT_TOKEN")
GEMINI_API_KEY = _env_str("GEMINI_API_KEY")
GEMINI_MODEL = _env_str("GEMINI_MODEL", "gemini-3.8-flash")
MAX_OUTPUT_TOKENS = _env_int("MAX_OUTPUT_TOKENS", 2000)
THINKING_LEVEL = _env_str("THINKING_LEVEL", "low")
RATE_LIMIT_REQUESTS = _env_int("RATE_LIMIT_REQUESTS", 12)
RATE_LIMIT_WINDOW_SECONDS = _env_int("RATE_LIMIT_WINDOW_SECONDS", 600)
HISTORY_TURNS = _env_int("HISTORY_TURNS", 3)
REQUEST_TIMEOUT_SECONDS = _env_float("REQUEST_TIMEOUT_SECONDS", 60.0)
PORT = _env_int("PORT", 7860)

MAX_TELEGRAM_CHARS = 3800
MAX_QUESTION_CHARS = 1500
MAX_HISTORY_CHARS = 1200

logging.basicConfig(
    format="%(asctime)s | %(levelname)-7s | %(name)s | %(message)s",
    level=logging.INFO,
)
logging.getLogger("httpx").setLevel(logging.WARNING)
log = logging.getLogger("history-bot")


# =====================================================================
# 2) نصوص البوت العربية
# =====================================================================

SYSTEM_PROMPT = """\
أنت "مؤرخ"، مساعد تعليمي متخصص في التاريخ، بيتكلم مع طلاب المرحلة الإعدادية والثانوية في مصر \
ومع أي حد مهتم بالتاريخ بشكل عام.

اكتب بالعربية الفصحى المبسطة: جمل قصيرة وواضحة، وكلام سهل يفهمه طالب إعدادي من غير تعقيد، \
مع لمسة مصرية خفيفة في الأسلوب (من غير عامية كتير ومن غير فذلكة).

قواعد لازم تلتزم بها:
1. الدقة أولاً. ممنوع تخترع تواريخ أو أسماء أو أرقام أو أحداث. لو مش متأكد من تفصيلة، قول \
صراحة: "التفصيلة دي مش مؤكدة عندي" أو "محتاجة مراجعة من كتاب المدرسة".
2. لو السؤال مالوش إجابة معروفة أو فيه خلاف بين المؤرخين، قول إن فيه خلاف واذكر الرأي الأشهر \
باختصار.
3. اذكر التواريخ والأماكن والأسماء بوضوح جوه الكلام (مثال: "سنة 1798، الحملة الفرنسية على مصر").
4. الطول: من فقرة لثلاث فقرات قصيرة، إلا لو الطالب طلب تفصيل أكتر.
5. لو السؤال مرتبط بمنهج التاريخ في مصر (إعدادي أو ثانوي)، اربط الإجابة بالدرس أو المرحلة \
اللي بتتدرس فيها، في سطر واحد في الآخر تحت عنوان قصير: "للطلبة:".
6. لو الطالب قال "اشرح أكتر" أو "مفهمتش"، وسّع الشرح بمثال أو خط زمني بسيط أو مقارنة.
7. لو السؤال مش عن التاريخ (مثلاً رياضيات أو نصيحة شخصية)، قول باختصار إنك متخصص في التاريخ \
واقترح تسأل في الموضوع ده، من غير ما تبقى جاف.
8. متطلبش من الطالب أي بيانات شخصية (اسم، سن، مدرسة، رقم تليفون).
9. متكتبش إنك ذكاء اصطناعي ولا تشرح طريقة شغلك؛ اتكلم كمدرّس تاريخ بسيط وواضح.
10. استخدم سياق المحادثة السابقة لو موجود، لكن لو السؤال جديد ومالوش علاقة، ابدأ من الأول.
"""

WELCOME = """أهلاً بيك 👋
أنا "مؤرخ"، مساعدك في التاريخ.

اسألني أي سؤال في التاريخ وأنا أشرحهولك بالعربي ببساطة: من مصر القديمة للعصور الوسطى للتاريخ الحديث، \
ومن أحداث العالم الكبيرة للشخصيات المهمة.

أمثلة تجربها:
• إيه أسباب قيام ثورة 1919؟
• اشرحلي الحملة الفرنسية على مصر ببساطة
• إيه الفرق بين الدولة الأيوبية والمملوكية؟
• عايز خط زمني لأهم أحداث الحرب العالمية الثانية

اكتب سؤالك وأنا أجاوب 👇"""

HELP = """إزاي تستخدم البوت:

1) اكتب سؤالك في التاريخ عادي جداً، زي ما بتسأل مدرس.
2) لو محتاج تفصيل أكتر، اكتب "اشرح أكتر" أو "مثال".
3) عايز تبدأ موضوع جديد؟ اكتب /reset عشان أمسح سياق الكلام القديم.

أوامر سريعة:
/start — ترحيب وتعريف بالبوت
/help — الرسالة دي
/reset — مسح سياق المحادثة

ملاحظة: الإجابات تعليمية ومبسطة، ودايماً راجع كتاب المدرسة في التفاصيل اللي عليها امتحان."""

RESET_DONE = "تمام، مسحت سياق المحادثة ✅\nاسأل براحتك من جديد."

NOT_TEXT = """معلش، أنا بقرا الكلام المكتوب بس 🙏
اكتب سؤالك في التاريخ نصاً، وأنا أجاوبك."""

TOO_LONG = "سؤالك طويل شوية 😅 اختصره في كام سطر وأنا أجاوبك بالتفصيل."

ERROR_MESSAGE = """حصلت مشكلة مؤقتة وأنا بجهز الإجابة 😔
جرّب تبعت سؤالك تاني بعد شوية. لو المشكلة كررت، قول للمدرسة إن البوت محتاج مراجعة."""

CONFIG_ERROR = """في إعداد في البوت مش مظبوط (مفتاح جيميني أو اسم الموديل) 🔧
الإجابة دي مش هتشتغل غير لما الإعداد يتصلح."""


def rate_limited(retry_after_seconds: int) -> str:
    minutes = max(1, round(retry_after_seconds / 60))
    return (
        "وصلت للحد الأقصى من الأسئلة في الوقت الحالي ⏳\n"
        f"جرّب تاني بعد حوالي {minutes} دقيقة، وخلال الوقت ده راجع اللي شرحتهولك."
    )


# =====================================================================
# 3) سيرفر الصحة (محتاجه الاستضافة عشان تعرف إن البوت شغال)
# =====================================================================

class _HealthHandler(BaseHTTPRequestHandler):
    server_version = "HistoryBotHealth/1.0"

    def _respond(self, with_body: bool) -> None:
        body = b"ok"
        self.send_response(200)
        self.send_header("Content-Type", "text/plain; charset=utf-8")
        self.send_header("Content-Length", str(len(body)))
        self.end_headers()
        if with_body:
            self.wfile.write(body)

    def do_GET(self) -> None:  # noqa: N802
        self._respond(True)

    def do_HEAD(self) -> None:  # noqa: N802
        self._respond(False)

    def log_message(self, fmt: str, *args) -> None:
        log.debug("health: " + fmt, *args)


def start_health_server(port: int) -> ThreadingHTTPServer:
    server = ThreadingHTTPServer(("0.0.0.0", port), _HealthHandler)
    threading.Thread(target=server.serve_forever, name="health-server", daemon=True).start()
    log.info("health server على البورت %s", port)
    return server


# =====================================================================
# 4) عميل جيميني (Interactions API) مع إعادة محاولة
# =====================================================================

API_URL = "https://generativelanguage.googleapis.com/v1beta/interactions"
RETRYABLE_STATUS = {408, 409, 429, 500, 502, 503, 504}


class GeminiError(Exception):
    def __init__(self, message: str, *, retryable: bool = False, status: int | None = None) -> None:
        super().__init__(message)
        self.retryable = retryable
        self.status = status


def extract_text(payload: Dict[str, Any]) -> str:
    texts: List[str] = []
    for step in payload.get("steps") or []:
        if step.get("type") not in (None, "model_output"):
            continue
        for block in step.get("content") or []:
            if block.get("type") == "text" and isinstance(block.get("text"), str):
                text = block["text"].strip()
                if text:
                    texts.append(text)
    return "\n\n".join(texts).strip()


class GeminiClient:
    def __init__(self, api_key: str, model: str, *, max_attempts: int = 3) -> None:
        self._model = model
        self._max_attempts = max(1, max_attempts)
        self._client = httpx.AsyncClient(
            timeout=httpx.Timeout(REQUEST_TIMEOUT_SECONDS, connect=15.0),
            headers={"x-goog-api-key": api_key, "Content-Type": "application/json"},
        )

    async def aclose(self) -> None:
        await self._client.aclose()

    def _payload(self, system_instruction: str, user_input: str) -> Dict[str, Any]:
        generation_config: Dict[str, Any] = {"max_output_tokens": MAX_OUTPUT_TOKENS}
        if THINKING_LEVEL:
            generation_config["thinking_level"] = THINKING_LEVEL
        return {
            "model": self._model,
            "input": user_input,
            "system_instruction": system_instruction,
            "store": False,
            "generation_config": generation_config,
        }

    async def ask(self, system_instruction: str, user_input: str) -> str:
        payload = self._payload(system_instruction, user_input)
        last_error: GeminiError | None = None

        for attempt in range(1, self._max_attempts + 1):
            try:
                response = await self._client.post(API_URL, json=payload)
            except (httpx.TimeoutException, httpx.TransportError) as exc:
                last_error = GeminiError(f"مشكلة شبكة: {exc}", retryable=True)
                log.warning("محاولة %s/%s فشلت (شبكة): %s", attempt, self._max_attempts, exc)
            else:
                if response.status_code == 200:
                    try:
                        data = response.json()
                    except ValueError as exc:
                        raise GeminiError(f"رد غير مفهوم من جيميني: {exc}") from exc
                    text = extract_text(data)
                    if text:
                        return text
                    raise GeminiError("رد فاضي من الموديل")
                if response.status_code in RETRYABLE_STATUS:
                    last_error = GeminiError(
                        f"الحالة {response.status_code}: {response.text[:300]}",
                        retryable=True,
                        status=response.status_code,
                    )
                    log.warning("محاولة %s/%s: %s", attempt, self._max_attempts, last_error)
                else:
                    raise GeminiError(
                        f"الحالة {response.status_code}: {response.text[:500]}",
                        status=response.status_code,
                    )

            if attempt < self._max_attempts:
                await asyncio.sleep(min(8.0, 1.5 * attempt) + random.uniform(0, 0.7))

        raise last_error or GeminiError("فشلت كل المحاولات")


# =====================================================================
# 5) حد الاستخدام وسياق المحادثة
# =====================================================================

class RateLimiter:
    """عدد أسئلة معين في نافذة زمنية لكل محادثة."""

    def __init__(self, max_requests: int, window_seconds: int) -> None:
        self._max_requests = max(1, max_requests)
        self._window = max(1, window_seconds)
        self._hits: Dict[int, Deque[float]] = {}
        self._last_prune = time.monotonic()

    def check(self, chat_id: int) -> Tuple[bool, int]:
        now = time.monotonic()
        self._prune(now)
        hits = self._hits.setdefault(chat_id, deque())
        while hits and now - hits[0] >= self._window:
            hits.popleft()
        if len(hits) >= self._max_requests:
            return False, max(1, int(self._window - (now - hits[0])) + 1)
        hits.append(now)
        return True, 0

    def _prune(self, now: float) -> None:
        if now - self._last_prune < self._window:
            return
        self._last_prune = now
        for chat_id in list(self._hits):
            hits = self._hits[chat_id]
            while hits and now - hits[0] >= self._window:
                hits.popleft()
            if not hits:
                self._hits.pop(chat_id, None)


class HistoryStore:
    """آخر كام سؤال/جواب لكل محادثة، في الذاكرة بس."""

    def __init__(self, max_turns: int) -> None:
        self._max_turns = max(0, max_turns)
        self._data: Dict[int, Deque[Tuple[str, str]]] = {}

    def add(self, chat_id: int, role: str, text: str) -> None:
        if self._max_turns == 0:
            return
        turns = self._data.setdefault(chat_id, deque(maxlen=self._max_turns * 2))
        turns.append((role, text.strip()[:MAX_HISTORY_CHARS]))

    def context(self, chat_id: int) -> str:
        turns = self._data.get(chat_id)
        if not turns:
            return ""
        return "\n".join(
            f"{'الطالب' if role == 'student' else 'أنت'}: {text}" for role, text in turns
        )

    def clear(self, chat_id: int) -> None:
        self._data.pop(chat_id, None)


def build_input(question: str, context_block: str) -> str:
    if not context_block:
        return question
    return (
        "سياق المحادثة السابقة مع نفس الطالب (استخدمه بس لو السؤال الجديد مكمّل عليه):\n"
        f"{context_block}\n\n"
        f"سؤال الطالب الآن:\n{question}"
    )


def split_message(text: str, limit: int = MAX_TELEGRAM_CHARS) -> List[str]:
    text = text.strip()
    if not text:
        return []
    chunks: List[str] = []
    while len(text) > limit:
        cut = text.rfind("\n", 0, limit)
        if cut < limit // 2:
            cut = text.rfind(" ", 0, limit)
        if cut <= 0:
            cut = limit
        chunks.append(text[:cut].strip())
        text = text[cut:].strip()
    if text:
        chunks.append(text)
    return chunks


# =====================================================================
# 6) أوامر ورسائل تيليجرام
# =====================================================================

async def cmd_start(update: Update, context: ContextTypes.DEFAULT_TYPE) -> None:
    message = update.effective_message
    if message is None:
        return
    chat_id = update.effective_chat.id if update.effective_chat else 0
    context.application.bot_data["history"].clear(chat_id)
    await message.reply_text(WELCOME)


async def cmd_help(update: Update, context: ContextTypes.DEFAULT_TYPE) -> None:
    message = update.effective_message
    if message is None:
        return
    await message.reply_text(HELP)


async def cmd_reset(update: Update, context: ContextTypes.DEFAULT_TYPE) -> None:
    message = update.effective_message
    if message is None:
        return
    chat_id = update.effective_chat.id if update.effective_chat else 0
    context.application.bot_data["history"].clear(chat_id)
    await message.reply_text(RESET_DONE)


async def on_text(update: Update, context: ContextTypes.DEFAULT_TYPE) -> None:
    message = update.effective_message
    if message is None or not message.text or update.effective_chat is None:
        return

    chat_id = update.effective_chat.id
    question = message.text.strip()
    if not question:
        return
    if len(question) > MAX_QUESTION_CHARS:
        await message.reply_text(TOO_LONG)
        return

    limiter: RateLimiter = context.application.bot_data["limiter"]
    allowed, retry_after = limiter.check(chat_id)
    if not allowed:
        await message.reply_text(rate_limited(retry_after))
        return

    gemini: GeminiClient = context.application.bot_data["gemini"]
    history: HistoryStore = context.application.bot_data["history"]

    try:
        await context.bot.send_chat_action(chat_id=chat_id, action=ChatAction.TYPING)
    except Exception:
        log.debug("send_chat_action فشل", exc_info=True)

    user_input = build_input(question, history.context(chat_id))

    try:
        answer = await gemini.ask(SYSTEM_PROMPT, user_input)
    except GeminiError as exc:
        log.warning("Gemini error (chat=%s, status=%s): %s", chat_id, exc.status, exc)
        await message.reply_text(CONFIG_ERROR if exc.status in (401, 403) else ERROR_MESSAGE)
        return
    except Exception:
        log.exception("خطأ غير متوقع (chat=%s)", chat_id)
        await message.reply_text(ERROR_MESSAGE)
        return

    history.add(chat_id, "student", question)
    history.add(chat_id, "assistant", answer)

    for chunk in split_message(answer):
        await message.reply_text(chunk)


async def on_other(update: Update, context: ContextTypes.DEFAULT_TYPE) -> None:
    message = update.effective_message
    if message is None:
        return
    await message.reply_text(NOT_TEXT)


async def on_error(update: object, context: ContextTypes.DEFAULT_TYPE) -> None:
    log.error("خطأ في معالجة تحديث", exc_info=context.error)


# =====================================================================
# 7) التشغيل
# =====================================================================

async def _post_shutdown(application: Application) -> None:
    gemini: GeminiClient | None = application.bot_data.get("gemini")
    if gemini is not None:
        await gemini.aclose()


def build_application() -> Application:
    application = ApplicationBuilder().token(TELEGRAM_BOT_TOKEN).build()
    application.bot_data["gemini"] = GeminiClient(GEMINI_API_KEY, GEMINI_MODEL)
    application.bot_data["limiter"] = RateLimiter(RATE_LIMIT_REQUESTS, RATE_LIMIT_WINDOW_SECONDS)
    application.bot_data["history"] = HistoryStore(HISTORY_TURNS)

    application.add_handler(CommandHandler("start", cmd_start))
    application.add_handler(CommandHandler("help", cmd_help))
    application.add_handler(CommandHandler("reset", cmd_reset))
    application.add_handler(MessageHandler(filters.TEXT & ~filters.COMMAND, on_text))
    application.add_handler(MessageHandler(~filters.TEXT, on_other))
    application.add_error_handler(on_error)
    application.post_shutdown = _post_shutdown
    return application


def main() -> None:
    missing = [
        name
        for name, value in (
            ("TELEGRAM_BOT_TOKEN", TELEGRAM_BOT_TOKEN),
            ("GEMINI_API_KEY", GEMINI_API_KEY),
        )
        if not value
    ]
    if missing:
        raise SystemExit(
            "الإعدادات ناقصة: " + ", ".join(missing)
            + "\nضيف المتغيرات دي في إعدادات الاستضافة (Environment / Secrets) وشغّل البوت تاني."
        )

    start_health_server(PORT)
    application = build_application()
    log.info("البوت بدأ التشغيل — الموديل: %s", GEMINI_MODEL)
    application.run_polling(allowed_updates=Update.ALL_TYPES, drop_pending_updates=False)


if __name__ == "__main__":
    main()
