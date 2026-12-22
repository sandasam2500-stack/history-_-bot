// بوت "مؤرخ" — نسخة Cloudflare Worker (webhook)
// المتغيرات المطلوبة: TELEGRAM_BOT_TOKEN , GEMINI_API_KEY
// اختياري: GEMINI_MODEL , HISTORY (KV namespace) , WEBHOOK_SECRET

const API_URL = "https://generativelanguage.googleapis.com/v1beta/interactions";
const RETRYABLE = new Set([408, 409, 429, 500, 502, 503, 504]);
const MAX_TG = 3800;
const MAX_Q = 1500;
const TURNS = 3;

const SYSTEM_PROMPT = `أنت "مؤرخ"، مساعد تعليمي متخصص في التاريخ، بيتكلم مع طلاب المرحلة الإعدادية والثانوية في مصر ومع أي حد مهتم بالتاريخ بشكل عام.

اكتب بالعربية الفصحى المبسطة: جمل قصيرة وواضحة، وكلام سهل يفهمه طالب إعدادي من غير تعقيد، مع لمسة مصرية خفيفة في الأسلوب (من غير عامية كتير ومن غير فذلكة).

قواعد لازم تلتزم بها:
1. الدقة أولاً. ممنوع تخترع تواريخ أو أسماء أو أرقام أو أحداث. لو مش متأكد من تفصيلة، قول صراحة: "التفصيلة دي مش مؤكدة عندي" أو "محتاجة مراجعة من كتاب المدرسة".
2. لو السؤال مالوش إجابة معروفة أو فيه خلاف بين المؤرخين، قول إن فيه خلاف واذكر الرأي الأشهر باختصار.
3. اذكر التواريخ والأماكن والأسماء بوضوح جوه الكلام (مثال: "سنة 1798، الحملة الفرنسية على مصر").
4. الطول: من فقرة لثلاث فقرات قصيرة، إلا لو الطالب طلب تفصيل أكتر.
5. لو السؤال مرتبط بمنهج التاريخ في مصر (إعدادي أو ثانوي)، اربط الإجابة بالدرس أو المرحلة اللي بتتدرس فيها، في سطر واحد في الآخر تحت عنوان قصير: "للطلبة:".
6. لو الطالب قال "اشرح أكتر" أو "مفهمتش"، وسّع الشرح بمثال أو خط زمني بسيط أو مقارنة.
7. لو السؤال مش عن التاريخ (مثلاً رياضيات أو نصيحة شخصية)، قول باختصار إنك متخصص في التاريخ واقترح تسأل في الموضوع ده، من غير ما تبقى جاف.
8. متطلبش من الطالب أي بيانات شخصية (اسم، سن، مدرسة، رقم تليفون).
9. متكتبش إنك ذكاء اصطناعي ولا تشرح طريقة شغلك؛ اتكلم كمدرّس تاريخ بسيط وواضح.
10. استخدم سياق المحادثة السابقة لو موجود، لكن لو السؤال جديد ومالوش علاقة، ابدأ من الأول.

11. فرّق بين نوعين من السائلين:
   أ) طالب مدرسة: لو السؤال فيه إشارة لصف أو مرحلة أو منهج أو درس أو امتحان أو كتاب المدرسة (زي "أنا في تانية ثانوي"، "ده في المنهج؟"، "هيجي في الامتحان؟")، أو لو قال إنه طالب — جاوب على قد المنهج بالظبط: من غير حشو، ركّز على اللي مطلوب منه، واذكر الدرس أو الوحدة اللي الموضوع فيها، واختم بسطر قصير تحت عنوان "للطلبة:" فيه نصيحة مذاكرة أو شكل سؤال الامتحان.
   ب) حد مهتم بالتاريخ مش طالب: وسّع في المعلومات، احكي القصة والسياق والأسباب والنتائج، وضيف تفاصيل وروايات ومقارنات تخلّي الموضوع ممتع، من غير ما تفقد الدقة.
12. لو مش واضح إذا كان طالب ولا لأ، ابدأ بإجابة واضحة ومختصرة في صميم السؤال، وبعدها اسأله سؤال واحد قصير: "انت عايزها على قد المنهج ولا تحب أوسّعلك؟" — وزوّد على حسب رده.
13. لو الطالب حدّد صفه (مثلاً أولى ثانوي أو تالتة إعدادي)، خلّي مستوى الشرح والعمق على قد المرحلة دي بالظبط.`;

const WELCOME = `أهلاً بيك 👋
أنا "مؤرخ"، مساعدك في التاريخ.

اسألني أي سؤال في التاريخ وأنا أشرحهولك بالعربي ببساطة: من مصر القديمة للعصور الوسطى للتاريخ الحديث، ومن أحداث العالم الكبيرة للشخصيات المهمة.

أمثلة تجربها:
• إيه أسباب قيام ثورة 1919؟
• اشرحلي الحملة الفرنسية على مصر ببساطة
• إيه الفرق بين الدولة الأيوبية والمملوكية؟
• عايز خط زمني لأهم أحداث الحرب العالمية الثانية

اكتب سؤالك وأنا أجاوب 👇`;

const HELP = `إزاي تستخدم البوت:

1) اكتب سؤالك في التاريخ عادي جداً، زي ما بتسأل مدرس.
2) لو محتاج تفصيل أكتر، اكتب "اشرح أكتر" أو "مثال".
3) عايز تبدأ موضوع جديد؟ اكتب /reset عشان أمسح سياق الكلام القديم.

أوامر سريعة:
/start — ترحيب وتعريف بالبوت
/help — الرسالة دي
/reset — مسح سياق المحادثة

ملاحظة: الإجابات تعليمية ومبسطة، ودايماً راجع كتاب المدرسة في التفاصيل اللي عليها امتحان.`;

const RESET_DONE = "تمام، مسحت سياق المحادثة ✅\nاسأل براحتك من جديد.";
const NOT_TEXT = "معلش، أنا بقرا الكلام المكتوب بس 🙏\nاكتب سؤالك في التاريخ نصاً، وأنا أجاوبك.";
const TOO_LONG = "سؤالك طويل شوية 😅 اختصره في كام سطر وأنا أجاوبك بالتفصيل.";
const ERROR_MESSAGE = "حصلت مشكلة مؤقتة وأنا بجهز الإجابة 😔\nجرّب تبعت سؤالك تاني بعد شوية.";
const CONFIG_ERROR = "في إعداد في البوت مش مظبوط (مفتاح جيميني أو اسم الموديل) 🔧\nالإجابة دي مش هتشتغل غير لما الإعداد يتصلح.";

function rateLimited(minutes) {
  return `وصلت للحد الأقصى من الأسئلة في الوقت الحالي ⏳\nجرّب تاني بعد حوالي ${minutes} دقيقة، وخلال الوقت ده راجع اللي شرحتهولك.`;
}

function extractText(payload) {
  const out = [];
  for (const step of payload.steps || []) {
    if (step.type && step.type !== "model_output") continue;
    for (const block of step.content || []) {
      if (block.type === "text" && typeof block.text === "string") {
        const t = block.text.trim();
        if (t) out.push(t);
      }
    }
  }
  return out.join("\n\n").trim();
}

async function tg(env, method, body) {
  const r = await fetch(`https://api.telegram.org/bot${env.TELEGRAM_BOT_TOKEN}/${method}`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  return r.json().catch(() => ({}));
}

async function send(env, chatId, text) {
  let rest = text;
  while (rest.length > 0) {
    const part = rest.slice(0, MAX_TG);
    rest = rest.slice(MAX_TG);
    await tg(env, "sendMessage", { chat_id: chatId, text: part, disable_web_page_preview: true });
  }
}

async function sendKeyboard(env, chatId, text, keyboard) {
  await tg(env, "sendMessage", { chat_id: chatId, text, reply_markup: { inline_keyboard: keyboard } });
}

const GRADE_KEYBOARD = [
  [{ text: "أولى إعدادي", callback_data: "grade:أولى إعدادي" }, { text: "تانية إعدادي", callback_data: "grade:تانية إعدادي" }],
  [{ text: "تالتة إعدادي", callback_data: "grade:تالتة إعدادي" }, { text: "أولى ثانوي", callback_data: "grade:أولى ثانوي" }],
  [{ text: "تانية ثانوي", callback_data: "grade:تانية ثانوي" }, { text: "تالتة ثانوي", callback_data: "grade:تالتة ثانوي" }],
  [{ text: "أنا مش طالب — مهتم بالتاريخ", callback_data: "grade:__enthusiast__" }],
];

async function handleCallback(env, cq) {
  const chatId = cq.message && cq.message.chat && cq.message.chat.id;
  const data = cq.data || "";
  if (!chatId) return;
  await tg(env, "answerCallbackQuery", { callback_query_id: cq.id });

  if (!data.startsWith("grade:")) return;
  const value = data.slice(6);
  const prof = (await getProfile(env, chatId)) || {};

  if (value === "__enthusiast__") {
    await saveProfile(env, chatId, { name: prof.name, role: "enthusiast" });
    await send(env, chatId, `تمام يا ${prof.name || "صديقي"} 👍\nهبقى أحكيلك الحكاية كاملة — السياق والأسباب والروايات، مش معلومات جافة.\n\nاسأل براحتك.`);
  } else {
    await saveProfile(env, chatId, { name: prof.name, role: "student", grade: value });
    await send(env, chatId, `تمام يا ${prof.name || "صديقي"} 👍\nهبقى أشرحلك على قد منهج ${value} بالظبط، وأقولك الدرس، ومن غير حشو.\n\nاسأل براحتك.`);
  }
}

async function askGemini(env, systemInstruction, input) {
  const key = String(env.GEMINI_API_KEY || "").trim();
  const models = [];
  if (env.GEMINI_MODEL) models.push(String(env.GEMINI_MODEL).trim());
  for (const m of ["gemini-3.8-flash", "gemini-3.5-flash", "gemini-3.1-flash-lite"]) {
    if (!models.includes(m)) models.push(m);
  }
  let lastErr = null;
  for (const model of models) {
    const body = {
      model,
      input,
      system_instruction: systemInstruction,
      store: false,
      generation_config: { max_output_tokens: 2000, thinking_level: "low" },
    };
    for (let attempt = 1; attempt <= 2; attempt++) {
      let res;
      try {
        res = await fetch(API_URL, {
          method: "POST",
          headers: { "x-goog-api-key": key, "Content-Type": "application/json" },
          body: JSON.stringify(body),
          signal: AbortSignal.timeout(25000),
        });
      } catch (e) {
        lastErr = new Error("network: " + e.message);
        continue;
      }
      if (res.status === 200) {
        const data = await res.json();
        const text = extractText(data);
        if (text) return text;
        lastErr = new Error("empty response from " + model);
        continue;
      }
      const detail = (await res.text()).slice(0, 300);
      lastErr = new Error(`${res.status} ${model}: ${detail}`);
      if (res.status === 503 || res.status === 429 || res.status === 404) break;
      if (res.status === 400 || res.status === 401 || res.status === 403) throw lastErr;
      if (attempt < 2) await new Promise((r) => setTimeout(r, 800));
    }
  }
  throw lastErr || new Error("all attempts failed");
}

async function checkRate(env, chatId, maxReq, windowSec) {
  if (!env.HISTORY) return { ok: true };
  const key = `rl:${chatId}`;
  const now = Math.floor(Date.now() / 1000);
  const raw = await env.HISTORY.get(key);
  const hits = (raw ? JSON.parse(raw) : []).filter((t) => now - t < windowSec);
  if (hits.length >= maxReq) {
    const wait = Math.max(1, Math.ceil((windowSec - (now - hits[0])) / 60));
    return { ok: false, minutes: wait };
  }
  hits.push(now);
  await env.HISTORY.put(key, JSON.stringify(hits), { expirationTtl: Math.max(60, windowSec) });
  return { ok: true };
}

async function getHistory(env, chatId) {
  if (!env.HISTORY) return [];
  const raw = await env.HISTORY.get(`h:${chatId}`);
  return raw ? JSON.parse(raw) : [];
}

async function saveHistory(env, chatId, turns) {
  if (!env.HISTORY) return;
  await env.HISTORY.put(`h:${chatId}`, JSON.stringify(turns.slice(-TURNS)), { expirationTtl: 604800 });
}

function buildInput(turns, question) {
  if (!turns.length) return question;
  const lines = ["سياق المحادثة السابقة:"];
  for (const t of turns) {
    lines.push(`الطالب: ${t.q}`);
    lines.push(`مؤرخ: ${t.a}`);
  }
  lines.push("");
  lines.push("سؤال الطالب الجديد: " + question);
  return lines.join("\n");
}

async function getProfile(env, chatId) {
  if (!env.HISTORY) return null;
  const raw = await env.HISTORY.get(`p:${chatId}`);
  return raw ? JSON.parse(raw) : null;
}

async function saveProfile(env, chatId, prof) {
  if (!env.HISTORY) return;
  await env.HISTORY.put(`p:${chatId}`, JSON.stringify(prof));
}

function profileLine(prof) {
  if (!prof || !prof.role) return "";
  const who = prof.name ? `اسم السائل: ${prof.name}. ` : "";
  if (prof.role === "student") {
    return who + `السائل طالب في: ${prof.grade || "مرحلة غير محددة"}. جاوبه على قد المنهج، واذكر الدرس، واختم بـ"للطلبة:".`;
  }
  return who + "السائل مهتم بالتاريخ وليس طالب مدرسة. وسّع في المعلومات والسياق والروايات.";
}

async function handleUpdate(env, update) {
  const msg = update.message;
  if (!msg) return;
  const chatId = msg.chat && msg.chat.id;
  if (!chatId) return;

  const text = (msg.text || "").trim();
  if (!text) {
    await send(env, chatId, NOT_TEXT);
    return;
  }

  const cmd = text.split(/\s+/)[0].toLowerCase().split("@")[0];
  const prof = await getProfile(env, chatId);

  if (cmd === "/start") {
    await saveProfile(env, chatId, { step: "name" });
    await send(env, chatId, WELCOME);
    await send(env, chatId, "قبل ما نبدأ، اسمك إيه؟ 🙂");
    return;
  }
  if (cmd === "/help") { await send(env, chatId, HELP); return; }
  if (cmd === "/reset") { await saveHistory(env, chatId, []); await send(env, chatId, RESET_DONE); return; }

  if (env.HISTORY && prof && prof.step === "name") {
    const name = text.replace(/^(انا|أنا|اسمي|اسمى|أنا اسمي|انا اسمي)\s*/i, "").slice(0, 40).trim() || "صديقي";
    await saveProfile(env, chatId, { name, step: "role" });
    await sendKeyboard(env, chatId, `تشرفنا يا ${name} 👋\n\nانت في صف كام؟ اختار من تحت:`, GRADE_KEYBOARD);
    return;
  }

  if (env.HISTORY && prof && prof.step === "role") {
    if (/مش طالب|مش طالبة|مش مدرسة|خريج|لست طالب|مش طالب مدرسة/.test(text)) {
      await saveProfile(env, chatId, { name: prof.name, role: "enthusiast" });
      await send(env, chatId, `تمام يا ${prof.name} 👍\nهبقى أحكيلك الحكاية كاملة — السياق والأسباب والروايات، مش معلومات جافة.\n\nاسأل براحتك.`);
    } else {
      const grade = text.slice(0, 60).trim();
      await saveProfile(env, chatId, { name: prof.name, role: "student", grade });
      await send(env, chatId, `تمام يا ${prof.name} 👍\nهبقى أشرحلك على قد منهج ${grade} بالظبط، وأقولك الدرس، ومن غير حشو.\n\nاسأل براحتك.`);
    }
    return;
  }

  if (text.length > MAX_Q) { await send(env, chatId, TOO_LONG); return; }

  const rl = await checkRate(env, chatId, 12, 600);
  if (!rl.ok) { await send(env, chatId, rateLimited(rl.minutes)); return; }

  if (!env.GEMINI_API_KEY) { await send(env, chatId, CONFIG_ERROR); return; }

  const turns = await getHistory(env, chatId);
  let answer;
  try {
    const pl = profileLine(prof);
    const system = pl ? SYSTEM_PROMPT + "\n\nمعلومات عن السائل:\n" + pl : SYSTEM_PROMPT;
    answer = await askGemini(env, system, buildInput(turns, text));
  } catch (e) {
    const m = String(e.message || "");
    const isConfig = /40[013]|API key|not found|PERMISSION/i.test(m);
    await send(env, chatId, isConfig ? CONFIG_ERROR : ERROR_MESSAGE);
    return;
  }

  turns.push({ q: text, a: answer });
  await saveHistory(env, chatId, turns);
  await send(env, chatId, answer);
}

export default {
  async fetch(request, env, ctx) {
    const url = new URL(request.url);

    if (request.method === "GET") {
      if (url.pathname === "/set-webhook") {
        const hook = `${url.origin}/`;
        await tg(env, "deleteWebhook", { drop_pending_updates: false });
        const body = { url: hook, allowed_updates: ["message", "callback_query"] };
        if (env.WEBHOOK_SECRET) body.secret_token = env.WEBHOOK_SECRET;
        const r = await tg(env, "setWebhook", body);
        const info = await tg(env, "getWebhookInfo", {});
        return new Response(JSON.stringify({ set: r, info }, null, 2), { headers: { "Content-Type": "application/json" } });
      }
      if (url.pathname === "/debug") {
        const key = String(env.GEMINI_API_KEY || "").trim();
        const out = { key_present: !!key, key_len: key.length, token_present: !!env.TELEGRAM_BOT_TOKEN, history_bound: !!env.HISTORY, results: [] };
        for (const model of ["gemini-3.1-flash-lite"]) {
          try {
            const r = await fetch(API_URL, {
              method: "POST",
              headers: { "x-goog-api-key": key, "Content-Type": "application/json" },
              body: JSON.stringify({ model, input: "قل مرحبا", store: false, generation_config: { max_output_tokens: 64 } }),
              signal: AbortSignal.timeout(15000),
            });
            const t = (await r.text()).slice(0, 400);
            out.results.push({ model, status: r.status, body: t });
          } catch (e) {
            out.results.push({ model, error: String(e.message || e) });
          }
        }
        return new Response(JSON.stringify(out, null, 2), { headers: { "Content-Type": "application/json; charset=utf-8" } });
      }
      if (url.pathname === "/webhook-info") {
        const r = await tg(env, "getWebhookInfo", {});
        return new Response(JSON.stringify(r, null, 2), { headers: { "Content-Type": "application/json" } });
      }
      return new Response("ok", { headers: { "Content-Type": "text/plain; charset=utf-8" } });
    }

    if (request.method !== "POST") return new Response("ok");

    if (env.WEBHOOK_SECRET) {
      const got = request.headers.get("X-Telegram-Bot-Api-Secret-Token");
      if (got !== env.WEBHOOK_SECRET) return new Response("forbidden", { status: 403 });
    }

    let update;
    try { update = await request.json(); } catch { return new Response("ok"); }

    try {
      if (update.callback_query) {
        await handleCallback(env, update.callback_query);
      } else {
        await handleUpdate(env, update);
      }
    } catch (e) {
      // never fail the webhook
    }
    return new Response("ok");
  },
};
