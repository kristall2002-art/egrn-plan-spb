// Кабинет админа в мини-приложении выписок: переключатель «Клиент | Кабинет | Сообщения бота», «Ждут вас», вкладки
// «Заказы | Неделя | Клиенты», карточки с действиями бота. Данные и права — на сервере (/api/cab*, cabinet.py).
(function () {
  "use strict";
  var E = window.__egrn;
  if (!E) return;
  var st = { tab: "orders", data: null, conv: null, mode: null, busy: false, open: {} };
  var PF = { tg: "Telegram", max: "MAX" };
  var BOT = E.TG ? "https://t.me/egrn_plan_spb_bot" : "https://max.ru/id780453702801_2_bot";
  function $(id) { return document.getElementById(id); }
  var esc = E.esc;

  E.onHello = function (d) {
    if (!d.admin || st.mode) return;
    $("adm").classList.remove("hidden");
    mode("cab");
  };

  function mode(m) {
    st.mode = m;
    Array.prototype.forEach.call($("adm").querySelectorAll("button"), function (b) {
      b.classList.toggle("on", b.getAttribute("data-adm") === m);
    });
    E.stopPoll();
    if (m === "client") { E.show("home"); return; }
    if (m === "msgs") { E.show("msgs"); notes(); return; }
    E.show("cab"); load();
  }

  // ── подтверждение (в мини-приложениях confirm() есть не везде) ──
  function ask(text, yes) {
    $("sheet-text").textContent = text;
    $("sheet").classList.remove("hidden");
    $("sheet-yes").onclick = function () { $("sheet").classList.add("hidden"); yes(); };
    $("sheet-no").onclick = function () { $("sheet").classList.add("hidden"); };
  }

  function load() {
    E.api("cab", {}).then(function (d) {
      if (d.status !== "ok") { $("cab-list").innerHTML = '<p class="muted">Кабинет доступен только админам бота.</p>'; return; }
      st.data = d; draw();
    }).catch(function (e) { if (e.message !== "auth") $("cab-list").innerHTML = '<p class="muted">Нет связи. Нажмите 🔄.</p>'; });
  }

  function cnt(id, n) { var el = $(id); el.textContent = n || ""; el.classList.toggle("hidden", !n); }

  function draw() {
    var d = st.data, c = d.counts;
    var waitN = c.clients + c.checks + c.paid + c.takes;
    cnt("cnt-orders", waitN); cnt("cnt-clients", c.clients);
    Array.prototype.forEach.call($("cab-tabs").children, function (b) { b.classList.toggle("on", b.getAttribute("data-tab") === st.tab); });
    var parts = [];
    if (c.clients) parts.push(c.clients + " " + plural(c.clients, "клиент ждёт", "клиента ждут", "клиентов ждут") + " ответа");
    if (c.checks) parts.push(c.checks + " " + plural(c.checks, "адрес", "адреса", "адресов") + " на проверке");
    // первым — то, что ждёт нажатия: выписка пришла, отправьте заказчику (KATE 183f607f, 26.12.2026)
    if (c.takes) parts.unshift(c.takes + " " + plural(c.takes, "выписка пришла", "выписки пришли", "выписок пришло") + " — " + (c.takes === 1 ? "отправьте её" : "отправьте их") + " заказчику");
    if (c.paid) parts.push(c.paid + " " + plural(c.paid, "заказ оплачен", "заказа оплачены", "заказов оплачены") + " и " + (c.paid === 1 ? "ждёт" : "ждут") + " выписку");
    var stuck = d.paid.filter(function (o) { return !o.send && tone(o) === "red"; }).length;
    if (stuck) parts.push("из них " + stuck + " " + plural(stuck, "застрял", "застряли", "застряли"));
    var w = $("cab-wait");
    w.innerHTML = parts.length ? "⚠️ <b>Ждут вас:</b> " + esc(parts.join(", ")) : "✅ Сейчас никто не ждёт";
    w.className = "wait" + (parts.length ? "" : " ok");
    $("cab-list").innerHTML = st.tab === "week" ? week(d.week) : st.tab === "clients" ? clients(d.clients) : orders(d);
  }

  function plural(n, a, b, c) {
    var m = n % 10, h = n % 100;
    return m === 1 && h !== 11 ? a : m >= 2 && m <= 4 && (h < 12 || h > 14) ? b : c;
  }

  function btn(label, attrs, cls) {
    var a = Object.keys(attrs).map(function (k) { return " data-" + k + '="' + esc(attrs[k]) + '"'; }).join("");
    return '<button class="act ' + (cls || "") + '"' + a + ">" + label + "</button>";
  }

  function cardLines(lines) {
    return lines.filter(Boolean).map(function (l) { return l.indexOf("<details") === 0 ? l : '<p class="cline">' + l + "</p>"; }).join("");
  }
  function card(title, badge, badgeCls, lines, buttons) {
    return '<div class="ccard"><div class="ctop"><b>' + esc(title) + "</b>" +
      (badge ? '<span class="badge ' + (badgeCls || "") + '">' + esc(badge) + "</span>" : "") + "</div>" + cardLines(lines) +
      (buttons.length ? '<div class="cbtns">' + buttons.join("") + "</div>" : "") + "</div>";
  }
  // Заказ узкой полоской цвета его состояния: имя, статус и что происходит; адрес, номер, «Как было» и кнопки — по нажатию
  // (Сергей через KATE 20.12.2026: «чтобы я больше видел заказов… не крутить эту карусель долго»)
  function fold(key, tone, title, badge, lead, lines, buttons) {
    return '<div class="ccard fold t-' + tone + (st.open[key] ? " open" : "") + '" data-k="' + esc(key) + '">' +
      '<div class="ctop"><b>' + esc(title) + '</b><span class="badge ' + tone + '">' + esc(badge) + '</span><i class="chev">›</i></div>' +
      cardLines(lead.map(function (l) { return l && '<span class="lead">' + l + "</span>"; })) +
      '<div class="cmore">' + cardLines(lines) + (buttons.length ? '<div class="cbtns">' + buttons.join("") + "</div>" : "") + "</div></div>";
  }
  // Цвет заказа: оплачен и в работе — жёлтый, застрял (дольше обычного или выписка не дошла) — красный, ждёт оплаты —
  // янтарный, выдан — зелёный, отменён или в архиве — серый (Сергей через KATE 20.12.2026)
  function tone(o) {
    if (o.paid) return o.stuck || (o.card && o.card.code === "failed") ? "red" : "yel";
    return o.status === "delivered" ? "grn" : o.status === "awaiting_payment" && !o.archived ? "amb" : "gry";
  }

  // Адрес коротко — в свёрнутой карточке: заказы одного клиента различаются (KATE 22.12.2026, шесть «Артём Токарев»)
  function place(o) { return o.place ? "🏠 " + esc(o.place) : ""; }

  // Новый или повторный — по человеку, как на карточке в чате (Сергей через KATE и Проектирование 24.12.2026): в свёрнутой —
  // коротко, «🆕 Новый клиент» или «🔁 Повторный, заказ №3»; прошлые заказы, брошенные и другие аккаунты — по нажатию
  function who(o) { return o.client ? '<span class="muted">' + esc(o.client.split("\n")[0].split(" · ")[0].split(" — ")[0]) + "</span>" : ""; }
  function whoAll(o) { return o.client ? o.client.split("\n").map(function (l) { return '<span class="muted">' + esc(l) + "</span>"; }).join("<br>") : ""; }
  function whoShort(x) { return x.client ? " · " + esc(x.client) : ""; }

  // Итог первой строкой и ход заказа по порядку — как на карточке заказа в чате (order_card.py; Сергей 13.12.2026)
  function verdict(o) {
    if (!o.card) return "";
    var c = { ok: "ok", yes: "ok", done: "ok", sent: "info", came: "info", "new": "info" }[o.card.code] || "need";
    var v = o.stuck ? o.card.verdict.replace(/\s*Делать ничего не нужно\.?/, "") : o.card.verdict;  // застрял — нужно
    return '<b class="vd ' + c + '">' + esc(v) + "</b>";
  }
  function story(o) {
    var s = (o.card && o.card.story) || [];
    if (!s.length) return "";
    return '<details class="story"><summary>Как было (время МСК)</summary><ol>' +
      s.map(function (x) { return "<li>" + esc(x) + "</li>"; }).join("") + "</ol></details>";
  }

  // Выписка пришла и ждёт нажатия — одна карточка на заказ: кому уйдёт, оплачен ли, что в выписке и кнопка здесь же
  // (KATE 183f607f, 26.12.2026: «Кнопка — на карточке выписки» на другой карточке, и непонятно, что нажать и кому уйдёт)
  function toLine(name, pf, to) { return esc(name || "клиент") + " · " + (PF[pf] || "") + " · " + esc(to || ""); }
  function ready(o) {
    var s = o.send, to = toLine(o.name, o.pf, o.to);
    return card(o.name || (o.kgiop ? "Корзина справок КГИОП" : "Клиент"), s.sending ? "отправляется" : "отправить заказчику", s.sending ? "grey" : "teal",
      ['<b class="vd need">📥 Выписка пришла ' + esc(s.when) + (s.sending ? ", отправляется заказчику" : ", заказчику ещё не отправлена") + "</b>",
       "Кому уйдёт: <b>" + to + "</b>",
       "💳 Оплачен " + esc(o.paid_at) + " · " + esc(o.amount) + " ₽ · заказ №" + esc(o.short) + (o.kgiop ? " · корзина КГИОП" : ""),
       "📄 В выписке: " + esc(s.what) + (s.address ? ", " + esc(s.address) : ""),
       '<span class="muted">Заказывал: ' + esc(o.address) + "</span>", who(o)],
      s.sending ? [btn("💬", { a: "conv", pf: o.pf, cid: o.uid, name: o.name }, "sq")] :
        [btn("📨 Отправить заказчику", { a: "deliver", tid: s.tid, to: (o.name || "клиент") + ", " + (PF[o.pf] || "") + ", " + o.to }, "go"),
         btn("✏️ Текст", { a: "deliver_text", tid: s.tid })].concat(o.uid ? [btn("💬", { a: "conv", pf: o.pf, cid: o.uid, name: o.name }, "sq")] : []));
  }

  function orders(d) {
    var h = [];
    d.paid.filter(function (o) { return o.send; }).forEach(function (o) { h.push(ready(o)); });
    d.checks.forEach(function (x) {
      h.push(card(x.name || ("Клиент " + x.cid), "проверить адрес", "amber",
        [esc(x.address), '<span class="muted">' + PF[x.pf] + whoShort(x) + " · ждёт с " + esc(x.since) + "</span>"],
        [btn("✅ Адрес верный", { a: "addr_ok", pf: x.pf, cid: x.cid }, "go"), btn("❌ Нет в Росреестре", { a: "addr_none", pf: x.pf, cid: x.cid }),
         btn("💬", { a: "conv", pf: x.pf, cid: x.cid, name: x.name }, "sq")]));
    });
    d.clients_waiting.forEach(function (x) {
      h.push(card(x.name || ("Клиент " + x.cid), "ждёт ответа", "amber",
        [x.question ? "«" + esc(x.question) + "»" : "", '<span class="muted">' + PF[x.pf] + whoShort(x) + " · с " + esc(x.wait_since) + "</span>"],
        [btn("💬 Ответить", { a: "conv", pf: x.pf, cid: x.cid, name: x.name }, "go")]));
    });
    d.paid.filter(function (o) { return !o.send; }).sort(function (a, b) { return (tone(a) === "red" ? 0 : 1) - (tone(b) === "red" ? 0 : 1); }).forEach(function (o) {
      var sent = Object.keys(o.dina || {});
      var b = [];
      if (!o.take) {
        if (!sent.length) b.push(btn("📤 Дине · MAX", { a: "dina_send", oid: o.oid }, "go"));
        b.push(btn("✏️ Поправить", { a: "dina_edit", oid: o.oid }));
      }
      if (o.uid) b.push(btn("💬", { a: "conv", pf: o.pf, cid: o.uid, name: o.name }, "sq"));
      h.push(fold(o.oid, tone(o), o.name || (o.kgiop ? "Корзина справок КГИОП" : "Клиент"), o.stuck ? "не выдан " + o.waited_h + " ч" : "оплачен",
        [place(o), who(o), o.stuck ? '<b class="vd need">⏰ Оплачен ' + o.waited_h + " ч назад — дольше обычного</b>" : "",
         verdict(o) || (sent.length ? "📤 Отправлено " + sent.map(function (k) { return (k === "dina" ? "Дине" : "Стасу") + " в " + esc(o.dina[k]); }).join(", ") : "Исполнителю ещё не отправлено")],
        [esc(o.address), "№" + esc(o.short) + " · " + esc(o.amount) + " ₽ · " + PF[o.pf] + (o.kgiop ? " · корзина КГИОП" : "") + " · " + esc(o.created), whoAll(o), story(o)],
        b));
    });
    d.takes.forEach(function (x) {
      var to = x.order ? toLine(x.order_name, x.pf, x.to) + " · заказ " + esc(x.order_status) : "";
      h.push(card(x.name + (x.cad ? " " + x.cad : ""), x.sending ? "отправляется" : "выписка забрана", "teal",
        [esc(x.address || ""), x.order ? "Заказ №" + esc(x.order) + ": " + esc(x.order_address) : "Заказ не найден — отнесите к заказу в чате с ботом",
         to ? "Кому уйдёт: <b>" + to + "</b>" : "", '<span class="muted">' + esc(x.when) + "</span>"],
        x.order && !x.sending ? [btn("📨 Отправить заказчику", { a: "deliver", tid: x.tid, to: (x.order_name || "клиент") + ", " + (PF[x.pf] || "") + ", " + x.to }, "go"), btn("✏️ Текст", { a: "deliver_text", tid: x.tid })] : []));
    });
    (d.no_order || []).forEach(function (x) {  // клиент без заказа — сразу здесь, с перепиской (22.12.2026)
      h.push(card(x.name || ("Клиент " + x.cid), "без заказа", "grey",
        [x.last_in ? "«" + esc(x.last_in) + "»" : '<span class="muted">только кнопки</span>',
         '<span class="muted">' + PF[x.pf] + whoShort(x) + " · " + esc(x.last_text) + " · шагов: " + x.count + "</span>"],
        [btn("💬 Переписка", { a: "conv", pf: x.pf, cid: x.cid, name: x.name })]));
    });
    if (!h.length) h.push('<p class="muted">Ничего не ждёт.</p>');
    h.push('<h2 class="sub">Все заказы за две недели</h2>');
    var rest = d.orders.filter(function (o) { return !o.paid; });
    if (!rest.length) h.push('<p class="muted">Других заказов нет.</p>');
    rest.forEach(function (o) {
      var t = tone(o);
      h.push(fold(o.oid, t, o.name || "Клиент", o.sent_at ? "отправлено " + o.sent_at : o.status_text, [place(o), who(o), t === "grn" || t === "amb" ? verdict(o) : ""],
        [esc(o.address), "№" + esc(o.short) + " · " + esc(o.amount) + " ₽ · " + PF[o.pf] + " · " + esc(o.created), whoAll(o), story(o)],
        o.uid ? [btn("💬 Переписка", { a: "conv", pf: o.pf, cid: o.uid, name: o.name })] : []));
    });
    return h.join("");
  }

  function week(w) {
    var t = w.total;
    var h = ['<div class="tiles">',
      tile(t.orders, "заказов"), tile(t.paid, "оплачено"), tile(t.money + " ₽", "выручка"), tile(t.clients, "новых разговоров"),
      "</div>", '<table class="wk"><tr><th>День</th><th>Заказы</th><th>Оплачено</th><th>₽</th><th>Разговоры</th></tr>'];
    w.days.forEach(function (x) {
      h.push("<tr><td>" + esc(x.wd + " " + x.day) + "</td><td>" + x.orders + "</td><td>" + x.paid + "</td><td>" + x.money + "</td><td>" + x.clients + "</td></tr>");
    });
    h.push("</table>");
    return h.join("");
  }
  function tile(v, l) { return '<div class="tile"><b>' + esc(v) + "</b><span>" + esc(l) + "</span></div>"; }

  function clients(list) {
    if (!list.length) return '<p class="muted">За месяц никто не писал.</p>';
    return list.map(function (x) {
      return card(x.name || ("Клиент " + x.cid), x.waiting ? "ждёт ответа" : PF[x.pf], x.waiting ? "amber" : "grey",
        [x.last_in ? "«" + esc(x.last_in) + "»" : '<span class="muted">только кнопки</span>',
         '<span class="muted">' + PF[x.pf] + whoShort(x) + " · " + esc(x.last_text) + " · шагов: " + x.count + "</span>"],
        [btn(x.waiting ? "💬 Ответить" : "💬 Переписка", { a: "conv", pf: x.pf, cid: x.cid, name: x.name }, x.waiting ? "go" : "")]);
    }).join("");
  }

  // ── переписка и ответ ──
  var ICON = { "in": "👤", btn: "🔘", out: "🤖", admin: "🧑", start: "🚪", paid: "💰", step: "•" };
  function openConv(pf, cid, name) {
    st.conv = { pf: pf, cid: +cid };
    $("conv-name").textContent = name || ("Клиент " + cid);
    $("conv-pf").textContent = PF[pf];
    $("conv-list").innerHTML = '<p class="muted">Загружаю…</p>';
    $("conv-text").value = "";
    E.show("conv");
    E.api("cab/conv", { pf: pf, cid: +cid }).then(function (d) {
      var s = d.steps || [];
      $("conv-list").innerHTML = s.length ? s.map(function (x) {
        return '<div class="msg ' + esc(x.kind) + '"><span class="mt">' + (ICON[x.kind] || "•") + " " + esc(x.t) + "</span>" + esc(x.text) +
          (x.links || []).map(function (f) {  // файл переписки приложения — скачать, как у клиента (11.12.2026)
            return '<br><button class="link f" data-cf="' + esc(f.path) + '" data-cn="' + esc(f.save || f.name) + '">📎 ' + esc(f.name) + "</button>";
          }).join("") + "</div>";
      }).join("") : '<p class="muted">Переписки за две недели нет.</p>';
      var l = $("conv-list"); window.scrollTo(0, document.body.scrollHeight);
    }).catch(function () {});
  }

  function sendReply() {
    var text = $("conv-text").value.trim();
    if (!text || !st.conv) { E.toast("Напишите ответ."); return; }
    ask("Отправить клиенту от бота?\n\n«" + text + "»", function () {
      act({ act: "reply", pf: st.conv.pf, cid: st.conv.cid, text: text }, function (ok) {
        if (ok) { $("conv-text").value = ""; openConv(st.conv.pf, st.conv.cid, $("conv-name").textContent); }
      });
    });
  }

  // «Нашли объект» — клиенту штатная карточка «Нашли в Росреестре» с «Да, заказать», а не текст с инструкцией
  // (KATE 1caba799, 26.12.2026: 18.12 Екатерине написали «вернитесь, выберите «Квартира» и впишите номер»)
  function sendFound() {
    var cad = $("conv-cad").value.trim();
    if (!cad || !st.conv) { E.toast("Впишите кадастровый номер."); return; }
    ask("Клиенту уйдёт карточка «Нашли в Росреестре»: адрес, площадь, номер " + cad + " и кнопки «Да, заказать» / «Нет, не мой». Отправить?", function () {
      act({ act: "found", pf: st.conv.pf, cid: st.conv.cid, cad: cad }, function (ok) {
        if (ok) { $("conv-cad").value = ""; openConv(st.conv.pf, st.conv.cid, $("conv-name").textContent); }
      });
    });
  }

  // ── действия ──
  function act(body, then) {
    if (st.busy) { E.toast("Подождите — бот ещё отвечает на прошлое нажатие."); return; }
    st.busy = true;
    E.toast("⏳ Выполняю…", 60000);
    E.api("cab/act", body).then(function (d) {
      st.busy = false;
      E.toast(d.text || (d.status === "ok" ? "Готово" : "Не получилось"), 6000);
      if (then) then(d.status === "ok");
      if (st.mode === "cab") load();
    }).catch(function () { st.busy = false; E.toast("Нет связи. Попробуйте ещё раз."); });
  }

  var ASK = {
    addr_ok: "Клиенту уйдёт «Адрес верный?» с оплатой. Отправить?",
    addr_none: "Клиенту уйдёт стандартный ответ «Нет в Росреестре» — выписку не получить. Отправить?",
    dina_send: "Отправить заказ Дине в MAX с аккаунта Сергея?",
    deliver: "Отправить выписку заказчику? Заказ станет «выдан».",
    take: "Забрать у Дины последний архив из её чата в MAX? До пары минут.",
    take_stas: "Забрать у Стаса последнюю выписку из его чата в Telegram? До пары минут."
  };

  function onCard(t) {
    var a = t.getAttribute("data-a"), pf = t.getAttribute("data-pf"), cid = t.getAttribute("data-cid");
    var oid = t.getAttribute("data-oid"), tid = t.getAttribute("data-tid");
    if (a === "conv") { openConv(pf, cid, t.getAttribute("data-name")); return; }
    var body = { act: a, pf: pf, cid: cid ? +cid : null, oid: oid, tid: tid };
    var to = t.getAttribute("data-to");  // «Отправить заказчику» — в вопросе, кому уйдёт (KATE 183f607f)
    if (a === "deliver" && to) { ask("Отправить выписку заказчику?\n\nКому: " + to + "\n\nЗаказ станет «выдан».", function () { act(body); }); return; }
    if (ASK[a]) ask(ASK[a], function () { act(body); }); else act(body);
  }

  function upload(file) {
    if (!file) return;
    var fd = new FormData(); fd.append("file", file, file.name);
    E.toast("⏳ Загружаю и разбираю выписку…", 120000);
    fetch(E.API + "cab/upload", { method: "POST", headers: E.headers(), body: fd }).then(function (r) { return r.json(); })
      .then(function (d) { E.toast(d.text || "Готово", 8000); load(); })
      .catch(function () { E.toast("Не загрузилось. Перешлите выписку боту в чат."); });
    $("cab-file").value = "";
  }

  function notes() {
    $("msgs-list").innerHTML = '<p class="muted">Загружаю…</p>';
    E.api("cab/notes", {}).then(function (d) {
      var n = d.notes || [];
      $("msgs-list").innerHTML = n.length ? n.map(function (x) {
        return '<div class="ccard"><div class="ctop"><b>' + esc(x.what) + '</b><span class="muted">' + esc(x.t) + "</span></div>" +
          '<p class="cline pre">' + esc(x.result) + "</p></div>";
      }).join("") : '<p class="muted">Пока пусто: здесь появятся ответы бота на нажатия в кабинете.</p>';
    }).catch(function () {});
  }

  function openBot() {
    try { if (E.TG && E.W && E.W.openTelegramLink) { E.W.openTelegramLink(BOT); return; } } catch (e) {}
    try { if (E.W && E.W.openMaxLink) { E.W.openMaxLink(BOT); return; } } catch (e) {}
    E.openLink(BOT);
  }

  document.addEventListener("click", function (e) {
    var t = e.target.closest("button");
    if (!t) {  // нажатие на свёрнутый заказ — раскрыть или свернуть; «Как было» и ссылки внутри живут сами
      var f = e.target.closest(".ccard.fold");
      if (f && !e.target.closest("details, a, input, textarea")) {
        var k = f.getAttribute("data-k");
        st.open[k] = !st.open[k];
        f.classList.toggle("open", st.open[k]);
      }
      return;
    }
    var v;
    if ((v = t.getAttribute("data-adm"))) { mode(v); return; }
    if ((v = t.getAttribute("data-tab"))) { st.tab = v; if (st.data) draw(); return; }
    if ((v = t.getAttribute("data-cab"))) {
      if (v === "refresh") { load(); E.toast("Обновил"); }
      if (v === "take") ask(ASK.take, function () { act({ act: "dina_take" }); });
      if (v === "take_stas") ask(ASK.take_stas, function () { act({ act: "stas_take" }); });
      if (v === "upload") $("cab-file").click();
      return;
    }
    if (t.getAttribute("data-a")) { onCard(t); return; }
    if (t.getAttribute("data-cf")) { E.saveFile(new URL(t.getAttribute("data-cf"), new URL(E.API, location.href)).href, t.getAttribute("data-cn") || "file"); return; }
  });
  $("cab-file").onchange = function () { upload(this.files && this.files[0]); };
  $("conv-send").onclick = sendReply;
  $("conv-found").onclick = sendFound;
  $("msgs-chat").onclick = openBot;
  window.__egrnCab = { st: st, mode: mode, load: load, openConv: openConv };  // для проверки
})();
