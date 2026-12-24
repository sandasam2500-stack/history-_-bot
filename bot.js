// بوت "مؤرخ" — نسخة Cloudflare Worker (webhook)
// نسخة 9 — مادة لكل صف + إرسال الملفات + بنك أسئلة نصي
// المطلوب: TELEGRAM_BOT_TOKEN , GEMINI_API_KEY
// اختياري: HISTORY (KV) , WEBHOOK_SECRET , ADMIN_ID , GEMINI_MODEL

const API_URL = "https://generativelanguage.googleapis.com/v1beta/interactions";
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
/مادة — إضافة أسئلة أو محتوى نصي (للمدرس)

ملاحظة: الإجابات تعليمية ومبسطة، ودايماً راجع كتاب المدرسة في التفاصيل اللي عليها امتحان.`;

const RESET_DONE = "تمام، مسحت سياق المحادثة ✅\nاسأل براحتك من جديد.";
const NOT_TEXT = "معلش، أنا بقرا الكلام المكتوب بس 🙏\nاكتب سؤالك في التاريخ نصاً، وأنا أجاوبك.";
const TOO_LONG = "سؤالك طويل شوية 😅 اختصره في كام سطر وأنا أجاوبك بالتفصيل.";
const ERROR_MESSAGE = "حصلت مشكلة مؤقتة وأنا بجهز الإجابة 😔\nجرّب تبعت سؤالك تاني بعد شوية.";
const CONFIG_ERROR = "في إعداد في البوت مش مظبوط (مفتاح جيميني أو اسم الموديل) 🔧\nالإجابة دي مش هتشتغل غير لما الإعداد يتصلح.";

function rateLimited(minutes) {
  return `وصلت للحد الأقصى من الأسئلة في الوقت الحالي ⏳\nجرّب تاني بعد حوالي ${minutes} دقيقة، وخلال الوقت ده راجع اللي شرحتهولك.`;
}

// لو حد الحفظ اليومي خلص، البوت يكمل يرد من غير ما يقف
async function kvPut(env, key, value, options) {
  try {
    await env.HISTORY.put(key, value, options);
    return true;
  } catch (e) {
    console.log("KV put failed: " + e.message);
    return false;
  }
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
  [{ text: "رابعة ابتدائي", callback_data: "grade:رابعة ابتدائي" }, { text: "خامسة ابتدائي", callback_data: "grade:خامسة ابتدائي" }],
  [{ text: "سادسة ابتدائي", callback_data: "grade:سادسة ابتدائي" }, { text: "أولى إعدادي", callback_data: "grade:أولى إعدادي" }],
  [{ text: "تانية إعدادي", callback_data: "grade:تانية إعدادي" }, { text: "تالتة إعدادي", callback_data: "grade:تالتة إعدادي" }],
  [{ text: "أولى ثانوي", callback_data: "grade:أولى ثانوي" }, { text: "تانية ثانوي", callback_data: "grade:تانية ثانوي" }],
  [{ text: "تالتة ثانوي", callback_data: "grade:تالتة ثانوي" }],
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

async function askGemini(env, systemInstruction, input, maxTokens) {
  const key = String(env.GEMINI_API_KEY || "").trim();
  const models = [];
  if (env.GEMINI_MODEL) models.push(String(env.GEMINI_MODEL).trim());
  for (const m of ["gemini-3.1-flash-lite", "gemini-3.5-flash", "gemini-3.8-flash"]) {
    if (!models.includes(m)) models.push(m);
  }
  let lastErr = null;
  for (const model of models) {
    const body = {
      model,
      input,
      system_instruction: systemInstruction,
      store: false,
      generation_config: { max_output_tokens: maxTokens || 2000, thinking_level: "low" },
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
  await kvPut(env, key, JSON.stringify(hits), { expirationTtl: Math.max(60, windowSec) });
  return { ok: true };
}

async function getHistory(env, chatId) {
  if (!env.HISTORY) return [];
  const raw = await env.HISTORY.get(`h:${chatId}`);
  return raw ? JSON.parse(raw) : [];
}

async function saveHistory(env, chatId, turns) {
  if (!env.HISTORY) return;
  await kvPut(env, `h:${chatId}`, JSON.stringify(turns.slice(-TURNS)), { expirationTtl: 604800 });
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
  await kvPut(env, `p:${chatId}`, JSON.stringify(prof));
}

function profileLine(prof) {
  if (!prof || !prof.role) return "";
  const who = prof.name ? `اسم السائل: ${prof.name}. ` : "";
  if (prof.role === "student") {
    return who + `السائل طالب في: ${prof.grade || "مرحلة غير محددة"}. جاوبه على قد المنهج، واذكر الدرس، واختم بـ"للطلبة:".`;
  }
  return who + "السائل مهتم بالتاريخ وليس طالب مدرسة. وسّع في المعلومات والسياق والروايات.";
}

function looksLikeQuestion(text) {
  if (/[؟?]/.test(text) || text.length > 40) return true;
  return /^(ايه|إيه|ليه|ازاي|إزاي|اشرح|مين|امتى|إمتى|فين|عايز|عاوز|ماذا|متى|كيف|لماذا|ما |من هو)/.test(text);
}

const EXTRACT_SYS = "أنت بتستخرج نص من مادة دراسية. رجّع النص كامل زي ما هو، من غير تعليق أو تلخيص أو إضافات، وحافظ على ترتيب العناوين والنقط والقوايم.";

function toBase64(buf) {
  const bytes = new Uint8Array(buf);
  let bin = "";
  const chunk = 0x8000;
  for (let i = 0; i < bytes.length; i += chunk) {
    bin += String.fromCharCode.apply(null, bytes.subarray(i, i + chunk));
  }
  return btoa(bin);
}

const MAT_LIMIT = 40000;
const FILES_MAX = 20;

async function getFiles(env) {
  if (!env.HISTORY) return [];
  const raw = await env.HISTORY.get("files");
  try { return raw ? JSON.parse(raw) : []; } catch { return []; }
}

async function addFile(env, entry) {
  const list = await getFiles(env);
  list.push(entry);
  await kvPut(env, "files", JSON.stringify(list.slice(-FILES_MAX)));
}

async function sendStoredFile(env, chatId, entry) {
  if (entry.kind === "photo") {
    return tg(env, "sendPhoto", { chat_id: chatId, photo: entry.fid, caption: entry.name });
  }
  return tg(env, "sendDocument", { chat_id: chatId, document: entry.fid, caption: entry.name });
}


function detectGrade(text) {
  const t = String(text || "").toLowerCase();
  if (!t) return "";
  const ord = /رابع|4/.test(t) ? 1
    : /خامس|5/.test(t) ? 2
    : /سادس|ستة|6/.test(t) ? 3
    : /اول|أول|1/.test(t) ? 1
    : /تاني|ثاني|2/.test(t) ? 2
    : /تالت|ثالث|3/.test(t) ? 3
    : 0;
  if (/ابتدائي|ابتدائى/.test(t) && ord) return ["رابعة ابتدائي", "خامسة ابتدائي", "سادسة ابتدائي"][ord - 1];
  if (/إعدادي|اعدادي/.test(t) && ord) return ["أولى إعدادي", "تانية إعدادي", "تالتة إعدادي"][ord - 1];
  if (/ثانوي/.test(t) && ord) return ["أولى ثانوي", "تانية ثانوي", "تالتة ثانوي"][ord - 1];
  return "";
}

async function getMaterial(env, grade) {
  if (!env.HISTORY) return "";
  if (grade) {
    const own = await env.HISTORY.get(`mat:${grade}`);
    if (own) return own.slice(0, MAT_LIMIT);
  }
  const shared = await env.HISTORY.get("mat");
  return shared ? shared.slice(0, MAT_LIMIT) : "";
}

async function handleMaterial(env, chatId, msg) {
  const adminId = String(env.ADMIN_ID || "").trim();
  if (adminId) {
    if (String(chatId) !== adminId) {
      await send(env, chatId, "رفع الملفات للمدرس بس 🙏 اكتب سؤالك وأنا أجاوبك.");
      return;
    }
  } else if (env.HISTORY) {
    const owner = await env.HISTORY.get("mat:owner");
    if (owner && String(owner) !== String(chatId)) {
      await send(env, chatId, "رفع الملفات للمدرس بس 🙏 اكتب سؤالك وأنا أجاوبك.");
      return;
    }
    if (!owner) await kvPut(env, "mat:owner", String(chatId));
  }
  if (!env.HISTORY) {
    await send(env, chatId, "الذاكرة مش متظبطة، فمش هقدر أحفظ الملف 🙏");
    return;
  }
  const doc = msg.document || (msg.photo && msg.photo[msg.photo.length - 1]);
  if (!doc || !doc.file_id) {
    await send(env, chatId, "معلش، مش لاقي الملف ده 🙏");
    return;
  }
  const mime = msg.document ? String(msg.document.mime_type || "") : "image/jpeg";
  const isPdf = /pdf/i.test(mime);
  const isImg = /^image\//i.test(mime);
  if (!isPdf && !isImg) {
    await send(env, chatId, "دلوقتي بقرا PDF أو صورة بس. حوّلي الملف PDF وابعته تاني 🙏");
    return;
  }
  await send(env, chatId, "استلمت الملف، بقراه دلوقتي… ⏳");
  const f = await tg(env, "getFile", { file_id: doc.file_id });
  const path = f && f.result && f.result.file_path;
  if (!path) {
    await send(env, chatId, "معلش، مش عارف أنزّل الملف. ابعته تاني.");
    return;
  }
  const bin = await fetch(`https://api.telegram.org/file/bot${env.TELEGRAM_BOT_TOKEN}/${path}`);
  if (!bin.ok) {
    await send(env, chatId, "معلش، التنزيل فشل. ابعته تاني.");
    return;
  }
  const b64 = toBase64(await bin.arrayBuffer());
  let text = "";
  try {
    text = await askGemini(
      env,
      EXTRACT_SYS,
      [
        { type: isPdf ? "document" : "image", data: b64, mime_type: isPdf ? "application/pdf" : mime },
        { type: "text", text: "استخرج كل النص الموجود في الملف." },
      ],
      8000
    );
  } catch (e) {
    await send(env, chatId, "معلش، مش قادر أقرا الملف ده. جرّب ملف تاني أو أصغر.");
    return;
  }
  text = String(text || "").trim();
  if (text.length < 20) {
    await send(env, chatId, "الملف طلع فاضي أو مش مقروء. جرّب ملف تاني.");
    return;
  }
  const gradeKey = detectGrade(msg.caption) || detectGrade(msg.document && msg.document.file_name) || "";
  if (gradeKey) {
    const prev = await env.HISTORY.get(`mat:${gradeKey}`);
    const merged = (prev ? prev + "\n\n---\n\n" : "") + text;
    await kvPut(env, `mat:${gradeKey}`, merged.slice(0, MAT_LIMIT * 2));
  }
  if (!(await kvPut(env, "mat", text))) {
    await send(env, chatId, "معلش، مقدرتش أحفظ الملف. ممكن يكون حد الحفظ اليومي خلص، جرّبي بكرة.");
    return;
  }
  const entryName = String(msg.caption || (msg.document && msg.document.file_name) || (isPdf ? "ملزمة" : "صورة")).slice(0, 60).trim();
  await addFile(env, {
    fid: doc.file_id,
    kind: isPdf ? "doc" : "photo",
    mime: isPdf ? "application/pdf" : mime,
    name: entryName,
    grade: gradeKey || "",
  });
  const cut = text.length > MAT_LIMIT ? `\n⚠️ الملف طويل، فهستخدم أول ${MAT_LIMIT} حرف بس.` : "";
  const gradeLine = gradeKey ? `\nمربوط بصف: ${gradeKey}` : "\nمش مربوط بصف — لو عايزاه لصف معين اكتبي اسم الصف في التعليق.";
  await send(env, chatId, `قريت الملف ✅ (${text.length} حرف)\nاسمه عندي: ${entryName}${gradeLine}\nهجاوب من المادة دي الأول، وأقدر أبعته للطالب لما يحتاجه.${cut}`);
}

// ===== مادة نصية (أسئلة/محتوى مكتوب) — منفصلة عن الملزمة =====
const MAT_TEXT_LIMIT = 40000;

function matQKey(grade) {
  const g = String(grade || "").replace(/[^\p{L}\p{N}]+/gu, "_").slice(0, 24) || "all";
  return "mat:q:" + g;
}

async function materialGate(env, chatId) {
  const adminId = String(env.ADMIN_ID || "").trim();
  if (adminId) {
    if (String(chatId) !== adminId) return { ok: false, msg: "رفع المواد للمدرس بس 🙏 اكتب سؤالك وأنا أجاوبك." };
    return { ok: true };
  }
  if (!env.HISTORY) return { ok: false, msg: "الذاكرة مش متظبطة، فمش هقدر أحفظ 🙏" };
  const owner = await env.HISTORY.get("mat:owner");
  if (owner && String(owner) !== String(chatId)) return { ok: false, msg: "رفع المواد للمدرس بس 🙏 اكتب سؤالك وأنا أجاوبك." };
  if (!owner) await kvPut(env, "mat:owner", String(chatId));
  return { ok: true };
}

async function getQuestionBank(env, prof) {
  if (!env.HISTORY) return "";
  const raw = await env.HISTORY.get(matQKey(prof && prof.grade));
  return raw ? raw.slice(0, MAT_TEXT_LIMIT) : "";
}

async function appendTextMaterial(env, chatId, prof, text) {
  const key = matQKey(prof && prof.grade);
  const add = String(text || "").trim();
  if (!add) return;
  if (add.length > 3500) { await send(env, chatId, "الرسالة طويلة أوي، قسّميها على جزئين."); return; }
  const prev = (await env.HISTORY.get(key)) || "";
  const next = (prev ? prev + "\n\n" : "") + add;
  if (next.length > MAT_TEXT_LIMIT) { await send(env, chatId, "بنك الأسئلة وصل الحد. اكتبي /خلص، أو امسحيه وابدأي من جديد."); return; }
  if (!(await kvPut(env, key, next))) { await send(env, chatId, "معلش، مقدرتش أحفظ. جرّبي تاني بعد شوية."); return; }
  await send(env, chatId, `اتضاف ✅ (${add.length} حرف، الإجمالي ${next.length})`);
}

async function handleUpdate(env, update) {
  const msg = update.message;
  if (!msg) return;
  const chatId = msg.chat && msg.chat.id;
  if (!chatId) return;

  if (msg.document || msg.photo) {
    await handleMaterial(env, chatId, msg);
    return;
  }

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
  if (cmd === "/مادة" || cmd === "/ماده" || cmd === "/questions") {
    const gate = await materialGate(env, chatId);
    if (!gate.ok) { await send(env, chatId, gate.msg); return; }
    await saveProfile(env, chatId, Object.assign({}, prof || {}, { matMode: "q" }));
    await send(env, chatId, "تمام ✅ ابعت الأسئلة نص عادي، وكل رسالة هتتضاف لبنك الأسئلة. اكتب /خلص لما تخلص.");
    return;
  }
  if (cmd === "/خلص" || cmd === "/done") {
    if (env.HISTORY && prof && prof.matMode) await saveProfile(env, chatId, Object.assign({}, prof, { matMode: null }));
    const n = (await getQuestionBank(env, prof)).length;
    await send(env, chatId, `تم ✅ بنك الأسئلة فيه ${n} حرف.`);
    return;
  }

  if (env.HISTORY && prof && prof.step === "name") {
    if (looksLikeQuestion(text)) {
      // سأل على طول من غير ما يقول اسمه: نجاوبه
      await saveProfile(env, chatId, {});
    } else {
      const name = text.replace(/^(انا|أنا|اسمي|اسمى|أنا اسمي|انا اسمي)\s*/i, "").slice(0, 40).trim() || "صديقي";
      await saveProfile(env, chatId, { name, step: "role" });
      await sendKeyboard(env, chatId, `تشرفنا يا ${name} 👋\n\nانت في صف كام؟ اختار من تحت:`, GRADE_KEYBOARD);
      return;
    }
  }

  if (env.HISTORY && prof && prof.step === "role") {
    if (looksLikeQuestion(text)) {
      await saveProfile(env, chatId, { name: prof.name });
    } else if (/مش طالب|مش طالبة|مش مدرسة|خريج|لست طالب/.test(text)) {
      await saveProfile(env, chatId, { name: prof.name, role: "enthusiast" });
      await send(env, chatId, `تمام يا ${prof.name} 👍\nهبقى أحكيلك الحكاية كاملة — السياق والأسباب والروايات، مش معلومات جافة.\n\nاسأل براحتك.`);
      return;
    } else if (/إعدادي|اعدادي|ثانوي|ابتدائي|جامعة/.test(text)) {
      const grade = text.slice(0, 60);
      await saveProfile(env, chatId, { name: prof.name, role: "student", grade });
      await send(env, chatId, `تمام يا ${prof.name} 👍\nهبقى أشرحلك على قد منهج ${grade} بالظبط، وأقولك الدرس، ومن غير حشو.\n\nاسأل براحتك.`);
      return;
    } else {
      await sendKeyboard(env, chatId, "اختار صفك من الأزرار دي 👇", GRADE_KEYBOARD);
      return;
    }
  }

  if (env.HISTORY && prof && prof.matMode === "q") {
    await appendTextMaterial(env, chatId, prof, text);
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
    const mat = await getMaterial(env, prof && prof.grade ? prof.grade : "");
    let system = pl ? SYSTEM_PROMPT + "\n\nمعلومات عن السائل:\n" + pl : SYSTEM_PROMPT;
    if (mat) {
      system += "\n\nالمادة الرسمية للمعلم (دي المرجع الأول، اعتمد عليها قبل أي معلومة تانية):\n" + mat;
      system += "\n\nلو السؤال مش موجود في المادة دي، جاوب من معرفتك العامة، ووضّح في سطر قصير في الآخر إن دي مش في الملزمة.";
    }
    const qb = await getQuestionBank(env, prof);
    if (qb) {
      system += "\n\nأسئلة المعلم المكتوبة (بنك أسئلة، استخدمها كمادة مرجعية زي الملزمة):\n" + qb;
      if (!mat) system += "\n\nلو السؤال مش موجود في الأسئلة دي، جاوب من معرفتك العامة، ووضّح في سطر قصير إن دي مش في ملزمة المعلم.";
    }
    const allFiles = await getFiles(env);
    const gradeOf = prof && prof.grade ? prof.grade : "";
    const storedFiles = allFiles.filter((f) => !f.grade || !gradeOf || f.grade === gradeOf);
    if (storedFiles.length) {
      system += "\n\nملفات عندك وتقدر تبعتها للطالب: " + storedFiles.map((f) => f.name).join(" | ");
      system += "\n\nقواعد الإرسال: لو جزء من إجابتك محتاج صورة أو ملف من دول، ضيف في آخر ردك سطر لوحده بالشكل: [[SEND:الاسم]] (الاسم زي ما هو مكتوب فوق بالظبط). لو الطالب طلب الملزمة صراحة ابعتها على طول. ولو مش متأكد إنه محتاجها، اسأله الأول: تحب أبعتهالك؟ ومتبعتهاش غير لما يقول أيوه.";
    }
    answer = await askGemini(env, system, buildInput(turns, text));
  } catch (e) {
    const m = String(e.message || "");
    const isConfig = /40[013]|API key|not found|PERMISSION/i.test(m);
    await send(env, chatId, isConfig ? CONFIG_ERROR : ERROR_MESSAGE);
    return;
  }

  const toSend = [];
  answer = String(answer).replace(/\[\[SEND:\s*([^\]]+)\]\]/g, (m, name) => {
    toSend.push(String(name).trim());
    return "";
  }).trim();

  turns.push({ q: text, a: answer });
  await saveHistory(env, chatId, turns);
  await send(env, chatId, answer);
  if (toSend.length) {
    const list = await getFiles(env);
    for (const name of toSend.slice(0, 2)) {
      const f = list.find((x) => x.name === name) || list.find((x) => x.name.includes(name) || name.includes(x.name));
      if (f) await sendStoredFile(env, chatId, f);
    }
  }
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
      console.log("update failed: " + e.message);
    }
    return new Response("ok");
  },
};
