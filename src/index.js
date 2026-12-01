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

async function sendMessage(env, chatId, text) {
  return telegram(env, "sendMessage", { chat_id: chatId, text });
}

function commandOf(text = "") {
  const first = text.trim().split(/\s+/, 1)[0];
  return first.split("@", 1)[0].toLowerCase();
}

async function handleUpdate(update, env) {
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
      "🌌 Команды NOSTROMO:\n/start — приветствие\n/help — помощь\n/rules — правила сообщества");
  } else if (command === "/rules") {
    await sendMessage(env, message.chat.id, RULES);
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
          allowed_updates: ["message"],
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
