const RULES = `🌌 ПРАВИЛА «ГОРИЗОНТ СОБЫТИЙ»

1. Уважайте друг друга и чужое мнение.
2. Спорьте аргументами, без оскорблений.
3. Отличайте факты от гипотез.
4. Свобода мысли и обсуждения приветствуется.
5. Без спама, рекламы и провокаций.
6. Не переходите на личности.

Думай свободно. Сомневайся. Исследуй.`;

const SETUP_PAGE = `<!doctype html>
<html lang="ru">
<head>
<meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>NOSTROMO — настройка</title>
<style>
body{font:16px system-ui;max-width:560px;margin:40px auto;padding:0 18px;color:#eee;background:#111}
input,button{box-sizing:border-box;width:100%;padding:14px;margin:10px 0;border-radius:10px;font-size:16px}
input{background:#222;color:#fff;border:1px solid #555}button{background:#16a36a;color:#fff;border:0;font-weight:700}
#result{white-space:pre-wrap;line-height:1.5}
</style></head><body>
<h2>🚀 NOSTROMO — подключение Telegram</h2>
<p>Вставь секрет SETUP_KEY, который ты сохранил в Cloudflare → Settings → Variables and Secrets.</p>
<input id="key" type="password" autocomplete="off" placeholder="SETUP_KEY">
<button id="go">Подключить Telegram webhook</button><p id="result"></p>
<script>
document.getElementById('go').onclick=async()=>{
 const key=document.getElementById('key').value;
 const out=document.getElementById('result');
 out.textContent='Подключаю…';
 try{
  const r=await fetch('/setup',{method:'POST',headers:{'X-Setup-Key':key}});
  const t=await r.text(); out.textContent=t;
 }catch(e){out.textContent='Ошибка соединения: '+e;}
};
</script></body></html>`;

const DRAFT_PREFIX = "📝 ЧЕРНОВИК ДЛЯ КАНАЛА\n\n";

async function telegram(env, method, payload) {
  const response = await fetch(`https://api.telegram.org/bot${env.BOT_TOKEN}/${method}`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(payload),
  });
  const data = await response.json();
  if (!data.ok) throw new Error(data.description || "Telegram API error");
  return data.result;
}

async function sendMessage(env, chatId, text, extra = {}) {
  return telegram(env, "sendMessage", { chat_id: chatId, text, ...extra });
}

function commandOf(text = "") {
  const first = text.trim().split(/\s+/, 1)[0];
  return first.split("@", 1)[0].toLowerCase();
}

function isEditor(user, env) {
  return Boolean(env.ADMIN_ID) && String(user?.id) === String(env.ADMIN_ID);
}

async function answerCallback(env, callbackId, text, showAlert = false) {
  return telegram(env, "answerCallbackQuery", {
    callback_query_id: callbackId,
    text,
    show_alert: showAlert,
  });
}

async function editCallbackMessage(env, chatId, messageId, text) {
  return telegram(env, "editMessageText", {
    chat_id: chatId,
    message_id: messageId,
    text,
    reply_markup: { inline_keyboard: [] },
  });
}

async function handleCallback(update, env) {
  const query = update.callback_query;
  const message = query?.message;
  if (!query || !message) return;

  if (!isEditor(query.from, env) || String(message.chat.id) !== String(env.ADMIN_ID) || message.chat.type !== "private") {
    await answerCallback(env, query.id, "Нет доступа к редакторским кнопкам.", true);
    return;
  }

  if (typeof message.text !== "string" || !message.text.startsWith(DRAFT_PREFIX)) {
    await answerCallback(env, query.id, "Этот черновик уже обработан или недействителен.", true);
    return;
  }

  const draft = message.text.slice(DRAFT_PREFIX.length).trim();
  if (!draft) {
    await answerCallback(env, query.id, "Текст черновика пуст.", true);
    return;
  }

  if (query.data === "draft_reject") {
    await editCallbackMessage(env, message.chat.id, message.message_id, "❌ Черновик отклонён. В канал ничего не опубликовано.");
    await answerCallback(env, query.id, "Черновик отклонён.");
    return;
  }

  if (query.data !== "draft_approve") {
    await answerCallback(env, query.id, "Неизвестное действие.", true);
    return;
  }

  if (!env.CHANNEL_ID) {
    await answerCallback(env, query.id, "Не настроен CHANNEL_ID в Cloudflare.", true);
    return;
  }

  // Remove the buttons before publishing to prevent accidental double publication.
  await editCallbackMessage(env, message.chat.id, message.message_id, "⏳ Одобрено. Выполняю публикацию в канал…");
  try {
    await sendMessage(env, env.CHANNEL_ID, draft);
    await editCallbackMessage(env, message.chat.id, message.message_id, "✅ Опубликовано в канале «Горизонт событий».");
    await answerCallback(env, query.id, "Опубликовано!");
  } catch (error) {
    const safeError = String(error?.message || "неизвестная ошибка").slice(0, 250);
    await editCallbackMessage(env, message.chat.id, message.message_id, `⚠️ Не удалось опубликовать: ${safeError}\n\nОтправь черновик повторно командой /draft.`);
    await answerCallback(env, query.id, "Публикация не выполнена.", true);
  }
}

async function handleUpdate(update, env) {
  if (update.callback_query) {
    await handleCallback(update, env);
    return;
  }

  const message = update.message;
  if (!message) return;

  if (Array.isArray(message.new_chat_members) && message.new_chat_members.length) {
    for (const member of message.new_chat_members) {
      if (!member.is_bot) {
        await sendMessage(
          env,
          message.chat.id,
          `🌌 Добро пожаловать, ${member.first_name || "друг"}!\n\nТы на борту «Горизонта событий».\nОзнакомься с правилами командой /rules.`
        );
      }
    }
  }

  const text = message.text || "";
  const command = commandOf(text);

  if (command === "/start") {
    await sendMessage(env, message.chat.id,
      "🚀 Я NOSTROMO — хранитель Горизонта событий.\n\nРад видеть тебя! Используй /help для списка команд.");
  } else if (command === "/help") {
    await sendMessage(env, message.chat.id,
      "🌌 Команды NOSTROMO:\n/start — приветствие\n/help — помощь\n/rules — правила сообщества\n/id — показать твой Telegram ID\n/draft — отправить черновик редактору на согласование (только для редактора).");
  } else if (command === "/rules") {
    await sendMessage(env, message.chat.id, RULES);
  } else if (command === "/id") {
    await sendMessage(env, message.chat.id, `Твой Telegram ID: ${message.from.id}`);
  } else if (command === "/draft") {
    if (!isEditor(message.from, env)) {
      await sendMessage(env, message.chat.id, "⛔ Команда /draft доступна только редактору канала.");
      return;
    }
    const draft = text.replace(/^\/draft(?:@\w+)?\s*/i, "").trim();
    if (!draft) {
      await sendMessage(env, message.chat.id,
        "Отправь команду /draft, а после неё — текст публикации.\n\nПример:\n/draft\nЗаголовок и текст будущего поста");
      return;
    }
    if (draft.length > 3900) {
      await sendMessage(env, message.chat.id, "⚠️ Черновик слишком длинный. Максимум — 3900 символов за один пост.");
      return;
    }
    await sendMessage(env, message.chat.id, DRAFT_PREFIX + draft, {
      reply_markup: {
        inline_keyboard: [[
          { text: "✅ Одобрить и опубликовать", callback_data: "draft_approve" },
          { text: "❌ Отклонить", callback_data: "draft_reject" },
        ]],
      },
    });
  }
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);

    if (request.method === "GET" && url.pathname === "/") {
      return new Response("NOSTROMO is online.", { headers: { "content-type": "text/plain; charset=utf-8" } });
    }

    if (request.method === "GET" && url.pathname === "/setup") {
      return new Response(SETUP_PAGE, { headers: { "content-type": "text/html; charset=utf-8" } });
    }

    if (request.method === "POST" && url.pathname === "/setup") {
      if (!env.SETUP_KEY || request.headers.get("X-Setup-Key") !== env.SETUP_KEY) {
        return new Response("Неверный SETUP_KEY.", { status: 403 });
      }
      if (!env.BOT_TOKEN || !env.WEBHOOK_SECRET) {
        return new Response("Добавь BOT_TOKEN и WEBHOOK_SECRET в Cloudflare Secrets.", { status: 500 });
      }
      try {
        const webhookUrl = new URL("/", request.url).toString();
        await telegram(env, "setWebhook", {
          url: webhookUrl,
          secret_token: env.WEBHOOK_SECRET,
          allowed_updates: ["message", "callback_query"],
          drop_pending_updates: false,
        });
        return new Response("Готово! Telegram webhook подключён. Теперь отправь боту /start.", {
          headers: { "content-type": "text/plain; charset=utf-8" },
        });
      } catch (error) {
        return new Response(`Не удалось подключить webhook: ${error.message}`, { status: 502 });
      }
    }

    if (request.method === "POST" && url.pathname === "/") {
      if (!env.WEBHOOK_SECRET ||
          request.headers.get("X-Telegram-Bot-Api-Secret-Token") !== env.WEBHOOK_SECRET) {
        return new Response("Forbidden", { status: 403 });
      }
      try {
        const update = await request.json();
        await handleUpdate(update, env);
        return new Response("ok");
      } catch (error) {
        return new Response(`Webhook error: ${error.message}`, { status: 500 });
      }
    }

    return new Response("Not found", { status: 404 });
  },
};
