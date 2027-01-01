// Мини-приложение «Выписки ЕГРН» в MAX и Telegram. Логика заказа — на сервере (/api/*), здесь только экраны.
(function () {
  "use strict";
  var TGW = (window.Telegram && window.Telegram.WebApp) || null;
  var TG = !!(TGW && TGW.initData) || /[?&]p=tg(&|$)/.test(location.search);
  var W = TG ? TGW : (window.WebApp || null);
  var INIT = (W && W.initData) || "";
  if (TG && !INIT) {  // скрипт Telegram не загрузился — данные входа есть и в адресе
    var mh = location.hash.match(/[#&]tgWebAppData=([^&]*)/);
    if (mh) INIT = decodeURIComponent(mh[1]);
  }
  var PREVIEW = INIT ? "" : (new URLSearchParams(location.search).get("preview") || "");
  var KINDS = [
    ["flat", "🏠", "Квартира", "квартиры", "Санкт-Петербург, ул. Ленина, д. 20, кв. 15"],
    ["room", "🏢", "Нежилое помещение", "помещения, с его номером", "Санкт-Петербург, ул. Ленина, д. 20, пом. 3-Н"],
    ["parking", "🚗", "Машино-место", "машино-места, с его номером", "Санкт-Петербург, ул. Ленина, д. 20, машино-место 15"],
    ["land", "🌳", "Земельный участок", "участка", "Ленинградская обл., Всеволожский р-н, СНТ «Ромашка», уч. 15"],
    ["house", "🏡", "Дом, здание", "дома или здания", "Санкт-Петербург, ул. Ленина, д. 20"],
    ["other", "📦", "Другой объект", "объекта", "Санкт-Петербург, ул. Ленина, д. 20, гараж 5"]
  ];
  var CAD_EXAMPLE = "78:00:0000000:0000";
  // API — служба на нашем сервере. Адрес сервера из России не открывается (проверка «Пн» 02.12.2026), поэтому
  // страница с GitHub Pages ходит через посредника на reg.ru (~/egrn-plan-bot/miniapp/regru-proxy), он — на сервер по IPv6
  // копия на vypiski.vseti-site.ru (GitHub Pages, IP 108 и 109) — тот же посредник (Проектирование 76549dde, 31.12.2026)
  var API = /github\.io$|^vypiski\.vseti-site\.ru$/.test(location.hostname) ? "https://rinazolotareva.ru/egrn-app/" : "/api/";
  var STEPS = ["Объект", "Адрес", "Оплата", "Выписка"];
  // Инструкции Госуслуг — прямо в приложении: шаги на экране и PDF со снимками — страницами там же; в чат — только копия,
  // если он открыт (Сергей через Проектирование 09.12.2026: из закрытого чата инструкция не доходила, клиентка Ирина).
  // Шаги — по тем же PDF (~/egrn-plan-bot/guides_gosuslugi), файлы на сайте — instrukcii/ (запас для «Скачать»,
  // если сервер не ответил). Адрес сайта клиенту не показываем (Сергей 30.09.2026, KATE 14.12.2026).
  var PDF_BASE = new URL("../instrukcii/", location.href).href;
  var GUIDES = {
    simple: {
      title: "Простая выписка на свою квартиру — бесплатно",
      lead: "Собственнику — бесплатно, на Госуслугах, приходит за минуту. Нужна подтверждённая учётная запись Госуслуг. Плана квартиры в этой выписке нет.",
      steps: ["Откройте Госуслуги — в приложении или на сайте — и начните чат с роботом Максом. Напишите: «Заказать выписку ЕГРН». Робот спросит, что нужно, — нажмите «Онлайн-выписка об объекте недвижимости».",
        "Робот покажет ваши объекты карточками. Найдите свою квартиру — можно вписать адрес или кадастровый номер — и нажмите «Выбрать».",
        "Робот ответит, что выписка придёт в личный кабинет за минуту. Нажмите «К заявлению».",
        "Пролистайте заявление до блока «Документы» и нажмите на файл «Онлайн-выписка». Там же есть «Отправить на эл. почту».",
        "Откроется PDF с подписями Росреестра и Минцифры. Сохраните его кнопкой «скачать» или отправьте кнопкой «поделиться»."],
      note: "Квартиры нет в списке? Объекты видны, только если ФИО, паспорт и СНИЛС на Госуслугах совпадают с записью в ЕГРН. Обновите данные в профиле Госуслуг или подайте в МФЦ бесплатное заявление о внесении в ЕГРН паспорта и СНИЛС.",
      pdf: "instrukciya_prostaya_vypiska_gosuslugi.pdf"
    },
    ext: {
      title: "Расширенная выписка с планом своей квартиры",
      lead: "Плата Росреестру — 700 ₽ на Госуслугах, готовится до 3 рабочих дней после оплаты. В выписке — план квартиры на этаже, если он внесён в реестр.",
      steps: ["В чате с роботом Максом на Госуслугах напишите «Заказать выписку ЕГРН» и нажмите «Онлайн-выписка об объекте недвижимости». Робот ответит, что в ней не будет планов, — нажмите в его ответе ссылку «подайте другое заявление».",
        "Откроется услуга «Предоставление сведений из ЕГРН». Нажмите «Понятно, перейти к услуге», затем «Начать» и выберите «Запросить сведения из ЕГРН».",
        "На вопрос «Вы знаете точное название документа?» нажмите «Да» и выберите «Выписка из ЕГРН об объекте недвижимости» — самая полная, с планом квартиры.",
        "Нажмите по очереди «Правообладателем», «Продолжить», «Перейти к заявлению». Проверьте свои данные, нажмите «Верно», выберите квартиру и нажмите «Отправить запрос».",
        "Счёт придёт в раздел «Платежи» — оплатите его в течение 14 дней. Выписка придёт в раздел «Заявления» архивом с файлом подписи .sig: храните файлы вместе и не переименовывайте."],
      note: "",
      pdf: "instrukciya_rasshirennaya_vypiska_gosuslugi.pdf"
    }
  };
  var st = { kind: "flat", mode: "address", asked: 0, job: null, delivery: "max", order: null, price: 900,
             history: [], poll: null, payUrl: null, payOid: null, payAt: 0, payUsed: false, guide: "simple" };

  // состояние заказа словами — на баннере главного экрана и в «Моих заказах»
  var ORDER_STATE = { awaiting_payment: "ждёт оплату", paid: "оплачен, выписка в работе", delivered: "выписка готова" };

  function $(id) { return document.getElementById(id); }
  function kindOf(k) { for (var i = 0; i < KINDS.length; i++) if (KINDS[i][0] === k) return KINDS[i]; return KINDS[0]; }
  function rub(n) { return n + " ₽"; }

  function api(path, body) {
    return fetch(API + path, {
      method: "POST", headers: TG ? { "Content-Type": "application/json", "X-Tg-Init-Data": INIT, "X-Preview": PREVIEW, "X-Platform": "tg" }
                                  : { "Content-Type": "application/json", "X-Max-Init-Data": INIT, "X-Preview": PREVIEW },
      body: JSON.stringify(body || {})
    }).then(function (r) {
      return r.json().catch(function () { return { status: "error" }; }).then(function (d) {
        if (r.status === 401) { show("auth"); throw new Error("auth"); }
        return d;
      });
    });
  }

  function toast(text, ms) {
    var t = $("toast"); t.textContent = text; t.classList.remove("hidden");
    clearTimeout(toast.h); toast.h = setTimeout(function () { t.classList.add("hidden"); }, ms || 2600);
  }

  function stopPoll() { if (st.poll) { clearTimeout(st.poll); st.poll = null; } }

  function show(name, noHistory) {
    if (name === "address" && st.homeForm) name = "home";  // повторный клиент: поле адреса — на главном
    var cur = document.querySelector(".screen:not(.hidden)");
    var curName = cur ? cur.id.slice(2) : null;
    if (!noHistory && curName && curName !== name && ["checking", "auth"].indexOf(curName) < 0) st.history.push(curName);
    Array.prototype.forEach.call(document.querySelectorAll(".screen"), function (s) { s.classList.add("hidden"); });
    $("s-" + name).classList.remove("hidden");
    window.scrollTo(0, 0);
    if (name !== "chat" && st.chatPoll) { clearTimeout(st.chatPoll); st.chatPoll = null; }
    if (W && W.BackButton) { try { ["home", "auth", "cab", "msgs"].indexOf(name) >= 0 ? W.BackButton.hide() : W.BackButton.show(); } catch (e) {} }
  }

  function back() {
    stopPoll();
    var prev = st.history.pop() || "home";
    if (prev === "checking") prev = "address";
    show(prev, true);
    if (prev === "pay" && st.order) pollOrder(true);  // вернулись из переписки к заказу — статус снова следим
  }

  function drawSteps() {
    Array.prototype.forEach.call(document.querySelectorAll(".steps"), function (el) {
      var a = +el.getAttribute("data-active");
      el.innerHTML = STEPS.map(function (n, i) {
        var c = i < a ? "done" : i === a ? "cur" : "";
        return '<div class="st ' + c + '"><i>' + (i < a ? "✓" : "") + "</i><span>" + n + "</span></div>";
      }).join("");
    });
  }

  function drawKinds() {
    $("kinds").innerHTML = KINDS.map(function (k) {
      return '<button class="kind' + (k[0] === st.kind ? " on" : "") + '" data-kind="' + k[0] + '"><em>' + k[1] +
        "</em><span>" + k[2] + "</span></button>";
    }).join("");
  }

  function drawAddress() {
    var k = kindOf(st.kind);
    $("picked-kind").textContent = k[1] + " " + k[2];
    var cad = st.mode === "cad";
    Array.prototype.forEach.call($("seg").children, function (b) { b.classList.toggle("on", b.getAttribute("data-mode") === st.mode); });
    $("addr-label").textContent = cad ? "Кадастровый номер" : "Адрес " + k[3];
    $("addr").setAttribute("placeholder", cad ? CAD_EXAMPLE : k[4]);
    $("addr").setAttribute("inputmode", cad ? "numeric" : "text");
    $("addr-hint").textContent = cad ? "Например: " + CAD_EXAMPLE + ". Можно вместе с адресом." :
      (st.kind === "flat" ? "Одной строкой: город, улица, дом, литера (если есть), номер квартиры." :
        st.kind === "room" ? "Не знаете номер помещения — напишите адрес дома, уточним." : "Одной строкой. Например: " + k[4]);
  }

  // ── вход ──
  function hello(again) {
    if (!INIT && !PREVIEW) { show("auth", true); return; }
    if (PREVIEW) $("preview-note").classList.remove("hidden");
    var pw = payWait();
    api("hello", { again: !!again, paywait: pw ? pw.oid : "" }).then(function (d) {
      st.price = d.price || 900;
      // «Оплатить в браузере» — адрес страницы перехода с сервера (pay_links.BRIDGE); нет адреса — нет кнопки
      st.bridge = d.bridge || "";
      $("pay-iphone").classList.toggle("hidden", !st.bridge); $("pay-iphone-note").classList.toggle("hidden", !st.bridge);
      // только приложение (Сергей через Проектирование 11.12.2026): выписка — здесь, на экране заказа; без «чата с ботом»
      st.appOnly = !!d.app_only;
      if (st.appOnly) {
        $("dl-chat-t").textContent = "Здесь, в приложении";
        $("dl-chat-s").textContent = "скачаете её на экране заказа";
        $("keep-chat").classList.add("hidden");
        $("backup-hint").textContent = "Если чат с ботом будет недоступен, пришлём готовую выписку на неё.";
        $("pay-chat-note").classList.add("hidden");
      }
      // вид объекта, выбранный в боте, — сразу здесь, если клиент ещё не выбрал сам (KATE 10.12.2026: выбрал в боте
      // «Дом, здание», а приложение осталось на «Квартире» и искало квартиру)
      if (!again && d.kind && !st.kindPicked && kindOf(d.kind)[0] === d.kind) { st.kind = d.kind; drawKinds(); drawAddress(); }
      $("price").textContent = rub(st.price);
      Array.prototype.forEach.call(document.querySelectorAll(".pv"), function (el) { el.textContent = rub(st.price); });
      $("order").textContent = "Заказать — " + rub(st.price);
      $("pay").textContent = "🔒 Оплатить " + rub(st.price);
      // до оплаты — строка о работах Росреестра, пока её даёт сервер (rr_pause, до 11.01.2027; Проектирование 7cbf0d24)
      ["rr-note", "rr-note-pay"].forEach(function (id) { $(id).textContent = d.notice || ""; $(id).classList.toggle("hidden", !d.notice); });
      // пока строка стоит — срока «от нескольких часов до двух дней» нет нигде (Проектирование 7dd3f6e8); строка с сервера сняли — срок снова виден
      st.notice = d.notice || ""; st.guideNote = d.guide_note || "";
      Array.prototype.forEach.call(document.querySelectorAll(".srok"), function (el) { el.classList.toggle("hidden", !!st.notice); });
      var b = $("order-banner");
      if (d.order) {
        st.order = d.order;
        var s = ORDER_STATE[d.order.status] || "";
        var ready = (d.order.files || []).length > 0;
        if (ready) s = "выписка готова, скачайте её здесь";
        b.innerHTML = "<b>Заказ №" + d.order.short + "</b> — " + s + "" +
          '<br><button class="link" id="open-order">Открыть заказ</button>';
        b.classList.remove("hidden");
        $("open-order").onclick = function () { openOrder(d.order); };
        if ((d.order.chat_gone || ready) && d.order.status === "paid") openOrder(d.order);  // чат закрыт или выписка готова — сразу экран заказа
      } else b.classList.add("hidden");
      keptMail(d.mail);
      if (d.repeat && !again) homeForm(d.repeat, d.kind);
      drawUnf(d.unfinished);
      if (!again && d.start === "unf" && d.unfinished) continueOrder();  // кнопка напоминания в Telegram — сразу к заказу
      st.orders = d.orders || [];
      st.bannerOid = d.order ? d.order.oid : "";
      drawMyOrders();
      $("msgs-banner").classList.toggle("hidden", !(d.unseen > 0));  // нам ответили — переписка (заход 2)
      if (!again && d.start === "chat") chatOpen(d.chat_oid || "");  // «Написать в приложении» из чата — переписка заказа
      if (!again && d.start === "order" && d.order) openOrder(d.order);  // вернулся после оплаты ЮKassa или кнопка из чата
      else if (d.order && pw && pw.oid === d.order.oid) {  // вернулся с оплаты, а открылось не с той кнопки (Оксана 24.12)
        if (d.order.status === "paid") { payWait(null); openOrder(d.order); } else if (d.order.status === "awaiting_payment") pollHome(0);
      }
      if (window.__egrn && window.__egrn.onHello) window.__egrn.onHello(d);  // кабинет админа (cab.js)
    }).catch(function () {});
  }

  // Повторный клиент — в этом аккаунте уже был оплаченный заказ (Сергей 24.12.2026, решение KATE #31): главный экран сразу
  // с полем адреса — «Далее» не нужно; вид объекта — как в прошлом заказе (выбранный в боте за сутки — важнее); «На Email» —
  // если выписка шла на почту и почту клиент сам попросил запомнить. Новый клиент видит всё как раньше.
  function homeForm(rep, botKind) {
    if (st.homeForm) return;
    st.homeForm = true;
    if (!botKind && !st.kindPicked && kindOf(rep.kind)[0] === rep.kind) st.kind = rep.kind;
    $("home-form-slot").appendChild($("addr-form"));
    $("s-home").querySelector(".bottom").appendChild($("check"));
    $("to-address").classList.add("hidden");
    $("home-new").classList.remove("hidden");
    kindPicker(false);
    drawKinds(); drawAddress();
    if (rep.delivery === "email" && st.keptMail) setDelivery("email", true);
  }
  function kindPicker(on) {  // «Изменить» вид на главном повторного клиента — сетка видов там же
    ["kinds-h", "kinds"].forEach(function (id) { $(id).classList.toggle("hidden", !on); });
    $("s-home").querySelector(".steps").classList.add("hidden");
  }

  // «Заказ не закончен» вверху главного: адрес найден, а заказ не оформлен, или заказ не оплачен; «Продолжить» — сразу экран
  // этого заказа, не «Переписка» (решение KATE 24.12.2026, доска #36). Оплатил или отменил — сервер плашку не присылает.
  function drawUnf(u) {
    var b = $("unf-banner");
    if (!u) { b.classList.add("hidden"); return; }
    b.innerHTML = "<b>📝 Заказ не закончен</b><br>" + (u.case === "order" ? "Заказ №" + esc(u.short) + " пока не оплачен,<br>выписка ещё не в работе." :
      "Заказ ещё не оформлен,<br>выписка пока не в работе.") + "<small>" + esc(u.address) + "</small>" +
      '<button class="main" id="unf-go">Продолжить</button>';
    b.classList.remove("hidden");
    $("unf-go").onclick = function () { continueOrder($("unf-go")); };
  }
  function continueOrder(btn) {
    stopPoll();
    if (btn) btn.disabled = true;
    api("continue", { pay: 1 }).then(function (d) {
      if (btn) btn.disabled = false;
      // неоплаченный — сразу оплата этого заказа, одно нажатие (решение KATE bf369157, 26.12.2026)
      if (d.status === "pay" && d.url && d.order) { openOrder(d.order); payGo(d.order.oid, d.url); return; }
      if (d.status === "paid_already" && d.order) { openOrder(d.order); toast("Этот адрес уже оплачен — второй раз платить не нужно."); return; }
      if ((d.status === "order" || d.status === "ok") && d.order) { openOrder(d.order); if (d.text) toast(d.text); return; }
      if (d.job) { startJob(d); return; }
      $("unf-banner").classList.add("hidden");
      toast("Этот заказ уже не ждёт — введите адрес.");
    }).catch(function (e) { if (btn) btn.disabled = false; if (e.message !== "auth") toast("Нет связи. Попробуйте ещё раз."); });
  }
  // Объект уже известен (заказ по прежней цене, «Продолжить» найденного) — сразу «Нашли в Росреестре» и «Заказать»
  function startJob(d) {
    st.asked = 0; st.job = d.job; st.payUrl = null; st.againFrom = "";
    if (d.kind && kindOf(d.kind)[0] === d.kind) { st.kind = d.kind; drawKinds(); drawAddress(); }
    if (d.status === "checking") { $("checking-addr").textContent = d.address; show("checking"); }
    pollCheck(d);
  }
  function payGo(oid, url) {
    st.payUrl = url; st.payOid = oid; st.payAt = Date.now(); st.payUsed = true;
    api("press", { what: "pay" }).catch(function () {}); payWait({ oid: oid, at: Date.now() }); openLink(url);
  }
  // «Оплатить по СБП» — запасной путь, когда страница ЮKassa не открывается (решение KATE bf369157, 26.12.2026)
  function paySbp() {
    var o = st.order;
    if (!o || !o.oid) return;
    $("pay-sbp").disabled = true;
    api("sbp", { oid: o.oid }).then(function (d) {
      $("pay-sbp").disabled = false;
      if (d.status === "pay" && d.url) { if (d.order) { st.order = d.order; drawOrder(d.order); } payWait({ oid: o.oid, at: Date.now() }); openLink(d.url); return; }
      if (d.job) { startJob(d); return; }
      if (d.status === "paid_already") { openOrder(d.order); toast("Этот адрес уже оплачен — второй раз платить не нужно."); return; }
      if (d.order) { st.order = d.order; drawOrder(d.order); }
      if (d.status !== "ok" && d.status !== "busy") toast(d.text || "Оплата сейчас не открылась. Попробуйте ещё раз через минуту.");
    }).catch(function (e) { $("pay-sbp").disabled = false; if (e.message !== "auth") toast("Нет связи. Попробуйте ещё раз."); });
  }
  // «Отменить заказ» на экране неоплаченного: в напоминании сказано «оплатить или отменить его можно в приложении»
  function cancelOrder(o) {
    $("sheet-text").textContent = "Отменить заказ №" + o.short + "? Выписку заказывать не будем, деньги не списаны.";
    $("sheet-yes").textContent = "Отменить заказ"; $("sheet-no").textContent = "Не отменять";
    $("sheet").classList.remove("hidden");
    $("sheet-no").onclick = function () { $("sheet").classList.add("hidden"); };
    $("sheet-yes").onclick = function () {
      $("sheet").classList.add("hidden");
      api("cancel", { oid: o.oid }).then(function (d) {
        if (d.status !== "canceled") { toast("Этот заказ уже не отменить."); return; }
        toast("Заказ отменён."); stopPoll(); show("home", true); hello(true);
      }).catch(function (e) { if (e.message !== "auth") toast("Нет связи. Попробуйте ещё раз."); });
    };
  }

  // «Заказать снова» — свежая выписка на объект выданного заказа: сразу подтверждение, без ввода адреса (решение KATE #31)
  function againOrder(oid, btn) {
    stopPoll();
    if (btn) btn.disabled = true;
    api("again", { oid: oid }).then(function (d) {
      if (btn) btn.disabled = false;
      if (!d.job) { toast("Этот заказ не получилось повторить — введите адрес."); show("address"); return; }
      st.asked = 0; st.job = d.job; st.payUrl = null; st.againFrom = d.from || "";
      if (d.kind && kindOf(d.kind)[0] === d.kind) { st.kind = d.kind; drawKinds(); drawAddress(); }
      if (d.status === "checking") { $("checking-addr").textContent = d.address; show("checking"); }
      pollCheck(d);
    }).catch(function (e) { if (btn) btn.disabled = false; if (e.message !== "auth") toast("Нет связи. Попробуйте ещё раз."); });
  }
  function againBtn(o) {
    return o.again ? '<button class="gbtn again" data-again-oid="' + esc(o.oid) + '"><span>🔁 Заказать снова<small>свежая выписка на этот объект</small></span><em>' +
      rub(st.price) + "</em></button>" : "";
  }

  // «Мои заказы»: кнопка на главном — когда есть заказ сверх того, что на баннере; экран заказа — по нажатию
  // (KATE 22.12.2026: Артём Токарев заказал шесть выписок подряд, а на главном виден только последний заказ)
  function drawMyOrders() {
    var list = st.orders || [];
    $("my-orders").classList.toggle("hidden", !list.length || (list.length === 1 && list[0].oid === st.bannerOid));
    $("my-orders-n").textContent = list.length;
    $("orders-list").innerHTML = list.map(function (o) {
      return '<button class="gbtn ord" data-order="' + esc(o.oid) + '"><span>' + esc(o.address) + "<small>№" + esc(o.short) +
        " от " + esc(o.date) + " — " + esc(ORDER_STATE[o.status] || "") + "</small></span><em>Открыть</em></button>" + againBtn(o);
    }).join("") || '<p class="muted">Заказов пока нет.</p>';
  }

  // «Запомнить почту для следующих заказов» — по отдельному согласию (тексты «Анализа», KATE 22.12.2026): галочка по
  // умолчанию не отмечена; запомненная почта — сразу в поле, галочка стоит; сняли галочку или стёрли почту — отзыв,
  // сервер удаляет почту сразу
  function keptMail(mail) {
    if (!mail || st.keptMail === mail) return;
    st.keptMail = mail;
    if (!$("email").value) $("email").value = mail;
    if (!$("backup").value) $("backup").value = mail;
    $("keep-mail").checked = true;
  }
  function forgetMail() {
    if (!st.keptMail) return;
    st.keptMail = "";
    api("press", { what: "mail_forget" }).then(function () { toast("Почту больше не храним."); }).catch(function () {});
  }

  // «Заказать на другой адрес»: сразу ввод адреса — вид объекта, способ доставки и почта, введённые в этот раз, остаются
  function orderAgain() {
    stopPoll();
    st.asked = 0; st.job = null; st.payUrl = null;
    $("addr").value = ""; $("ask").classList.add("hidden");
    drawAddress(); show("address");
    try { $("addr").focus(); } catch (e) {}
  }

  // ── адрес ──
  function sendAddress() {
    st.againFrom = "";
    var text = $("addr").value.trim();
    if (!text) { $("addr").focus(); return; }
    $("check").disabled = true;
    api("address", { kind: st.kind, text: text, asked: st.asked }).then(function (d) {
      $("check").disabled = false;
      var ask = $("ask");
      if (d.status === "ask") {
        st.asked = d.asked || st.asked + 1;
        ask.textContent = d.text; ask.classList.remove("hidden");
        if (d.full && st.kind === "flat") $("addr").value = d.full + ", ";
        $("addr").focus();
        return;
      }
      if (d.status === "bad") { ask.textContent = d.text; ask.classList.remove("hidden"); return; }
      ask.classList.add("hidden");
      if (d.status === "refused") { $("refused-text").textContent = d.text.replace(/^😔\s*/, ""); show("refused"); return; }
      if (d.status === "handoff") { handoff(d); return; }
      if (d.job) { st.job = d.job; $("checking-addr").textContent = d.address; show("checking"); pollCheck(d); }
    }).catch(function (e) { $("check").disabled = false; if (e.message !== "auth") toast("Нет связи. Попробуйте ещё раз."); });
  }

  function pollCheck(d) {
    stopPoll();
    if (d.status === "checking") {
      st.poll = setTimeout(function () {
        api("check", { job: st.job }).then(pollCheck).catch(function () { st.poll = setTimeout(function () { pollCheck(d); }, 4000); });
      }, 3000);
      return;
    }
    if (d.status === "gone") { toast("Проверка устарела — введите адрес ещё раз."); show("address", true); return; }
    if (d.status === "handoff") { handoff(d); return; }
    if (d.status === "choice") { choiceScreen(d); return; }
    confirmScreen(d);
  }

  // адрес — нам на проверку из приложения, ответ — в переписке здесь (заход 2; раньше — «отправьте адрес боту в чат»)
  function handoff(d) {
    $("handoff-text").textContent = d.text;
    show("handoff");
  }

  // Выбор объекта прямо здесь: несколько по адресу, дом с участком, другая улица (KATE 10.12.2026)
  function choiceScreen(d) {
    $("choice-head").textContent = d.head || "";
    $("choice-list").innerHTML = (d.options || []).map(function (o) {
      return '<div class="opt">' + (o.lines || []).map(function (l) { return "<div>" + esc(l) + "</div>"; }).join("") +
        '<button class="main" data-pick="' + o.n + '">' + esc(o.label) + "</button></div>";
    }).join("");
    show("choice");
  }

  // «Да, это мой — заказать» под нашим ответом: объект по номеру — сразу экран «Нашли в Росреестре» и «Заказать»,
  // без повторного ввода адреса и номера (Сергей через KATE 18.12.2026: «Зачем мы дважды гоняем клиента?»)
  function offerPick(v, btn) {
    var a = v.split(":");
    btn.disabled = true;
    api("offer", { msg: +a[0], n: +a[1] }).then(function (d) {
      btn.disabled = false;
      if (d.kind && kindOf(d.kind)[0] === d.kind) { st.kind = d.kind; drawKinds(); drawAddress(); }
      if (d.status === "refused") { $("refused-text").textContent = (d.text || "").replace(/^😔\s*/, ""); show("refused"); return; }
      if (d.status === "handoff") { handoff(d); return; }
      if (d.job) { st.job = d.job; $("checking-addr").textContent = d.address; if (d.status === "checking") show("checking"); pollCheck(d); return; }
      toast("По этому номеру заказ уже оформлен — откройте его на главном экране.");
    }).catch(function (e) { btn.disabled = false; if (e.message !== "auth") toast("Нет связи. Попробуйте ещё раз."); });
  }

  function offerNo(cad, btn) {
    btn.disabled = true;
    api("msg", { text: "Нет, это не мой объект: " + cad, oid: "" }).then(function (d) {
      btn.disabled = false;
      if (d.status === "ok") { st.chatN = -1; if (d.msgs) drawMsgs(d.msgs); else loadMsgs(true); return; }
      toast(d.text || "Не отправилось. Попробуйте ещё раз.");
    }).catch(function (e) { btn.disabled = false; if (e.message !== "auth") toast("Нет связи. Попробуйте ещё раз."); });
  }

  function pick(n, btn) {
    btn.disabled = true;
    api("pick", { job: st.job, n: n }).then(function (d) {
      btn.disabled = false;
      if (d.status === "found" || d.status === "unverified") { confirmScreen(d); return; }
      toast("Выбор устарел — введите адрес ещё раз."); show("address", true);
    }).catch(function (e) { btn.disabled = false; if (e.message !== "auth") toast("Нет связи. Попробуйте ещё раз."); });
  }

  // ── переписка с нами (заход 2): вопрос и файл — нам в оба бота, ответ ложится сюда ──
  function chatOpen(oid) {
    st.chatOid = oid || "";
    $("chat-sub").textContent = oid && st.order && st.order.oid === oid ? "Вопрос по заказу №" + st.order.short +
      ". Напишите его или пришлите файл — ответим здесь." : "Напишите вопрос или пришлите файл — ответим здесь.";
    $("msgs-banner").classList.add("hidden");
    show("chat");
    loadMsgs(false);
  }

  function drawMsgs(list) {
    var box = $("chat-list"), n = (list || []).length;
    if (n === st.chatN && n) return;
    st.chatN = n;
    st.msgs = list || [];
    box.innerHTML = n ? list.map(function (m) {
      return '<div class="msg ' + (m.dir === "in" ? "in" : "out") + '">' + (m.dir === "in" ? esc(m.text) : linkify(m.text)) +
        (m.links ? m.links.map(function (f, i) {  // файл сообщения — скачать (инструкция, файл нашего ответа)
          return '<button class="link f" data-mf="' + esc(m.id) + ":" + i + '">📎 ' + esc(f.name) + "</button>";
        }) : (m.files || []).map(function (f) { return '<span class="f">📎 ' + esc(f) + "</span>"; })).join("") +
        (m.oid && m.dir === "out" && ["late", "delivery", "answer", "paid", "auto"].indexOf(m.kind) >= 0 ? '<button class="link" data-order="' + esc(m.oid) + '">Открыть заказ</button>' : "") +
        (m.kind === "auto_order" ? '<button class="main ord" data-go="home">Заказать выписку</button>' : "") +
        // «не получается оплатить» — прямая оплата заказа по СБП мимо страницы ЮKassa (pay_help.py, Сергей через KATE 21.12.2026)
        (m.kind === "sbp" && m.url && m.dir === "out" ? '<button class="sbp" data-link="' + esc(m.url) + '">' +
          '<img src="sbp.svg" alt="СБП">Оплатить по СБП</button>' : "") +
        (m.kind === "sbp" && m.oid && m.dir === "out" && st.bridge ? '<button class="sbp" data-iphone="' + esc(m.oid) + '">🌐 Оплатить в браузере</button>' : "") +
        // наш ответ с кадастровым номером — «Это ваш объект?» и заказ по нему сразу (Сергей через KATE 18.12.2026)
        (m.offer && m.dir === "out" ? m.offer.map(function (o) {
          // номер — только когда кнопок несколько (дом и участок): одна — номер уже в тексте сообщения
          return '<div class="offer"><b>Это ваш объект?' + (m.offer.length > 1 ? " Кадастровый номер " + esc(o.cad) : "") + "</b>" +
            '<button class="main ord" data-offer="' + esc(m.id) + ":" + o.n + '">✅ Да, заказать — ' + rub(st.price) + "</button>" +
            '<button class="link" data-offer-no="' + esc(o.cad) + '">Нет, не мой</button></div>';
        }).join("") : "") +
        "<small>" + esc(m.t) + "</small></div>";
    }).join("") : '<p class="muted">Сообщений пока нет.</p>';
    window.scrollTo(0, document.body.scrollHeight);
  }

  // Новые сообщения — раз в 15 с и только пока экран чата открыт и на виду: каждый запрос занимает посредника на хостинге
  // (решение Проектирования 22.12.2026, было раз в 5 с); вернулся в чат или отправил своё — свежая проверка сразу.
  function chatNext() {
    if (!$("s-chat").classList.contains("hidden")) st.chatPoll = setTimeout(function () {
      st.chatPoll = null;
      if (!document.hidden) loadMsgs(true);
    }, 15000);
  }
  function loadMsgs(poll) {
    if (st.chatPoll) { clearTimeout(st.chatPoll); st.chatPoll = null; }
    api("msgs", { poll: !!poll }).then(function (d) {
      if (d.msgs) drawMsgs(d.msgs);
      chatNext();
    }).catch(chatNext);
  }
  document.addEventListener("visibilitychange", function () {
    if (!document.hidden && !$("s-chat").classList.contains("hidden")) loadMsgs(true);
  });

  function sendMsg() {
    var text = $("chat-text").value.trim(), file = $("chat-input").files[0];
    if (!text && !file) { $("chat-text").focus(); return; }
    if (file && file.size > 20 * 1024 * 1024) { toast("Файл больше 20 МБ — пришлите поменьше."); return; }
    $("chat-send").disabled = true;
    var req;
    if (file) {
      var fd = new FormData();
      fd.append("text", text); fd.append("oid", st.chatOid || ""); fd.append("file", file, file.name);
      req = fetch(API + "msg", { method: "POST", headers: headers(), body: fd }).then(function (r) {
        if (r.status === 401) { show("auth"); throw new Error("auth"); }
        return r.json().catch(function () { return { status: "error" }; });
      });
    } else req = api("msg", { text: text, oid: st.chatOid || "" });
    req.then(function (d) {
      $("chat-send").disabled = false;
      if (d.status === "ok") {
        $("chat-text").value = ""; $("chat-input").value = ""; $("chat-file").classList.add("hidden");
        st.chatN = -1; if (d.msgs) drawMsgs(d.msgs); else loadMsgs(true);
        return;
      }
      toast(d.text || "Не отправилось. Попробуйте ещё раз.");
    }).catch(function (e) { $("chat-send").disabled = false; if (e.message !== "auth") toast("Нет связи. Попробуйте ещё раз."); });
  }

  function esc(s) { var x = document.createElement("div"); x.textContent = s == null ? "" : String(s); return x.innerHTML; }
  // ссылка в нашем сообщении в «Переписке» — нажимается и открывается как «Оплатить» (Сергей через KATE 21.12.2026, «Да»,
  // ссылка СБП Татьяне): клиент не копирует её руками
  function linkify(s) {
    return esc(s).replace(/https:\/\/[^\s<>"']+/g, function (u) {
      var tail = (u.match(/[.,;:!?)»]+$/) || [""])[0];
      u = u.slice(0, u.length - tail.length);
      return '<a class="link" href="#" data-link="' + u + '">' + u + "</a>" + tail;
    });
  }

  function confirmScreen(d) {
    var r = $("result");
    if (d.status === "found") {
      var o = d.object || {};
      r.className = "result ok";
      r.innerHTML = '<b class="t">' + (st.againFrom ? "✅ Объект из вашего заказа от " + esc(st.againFrom) : "✅ Нашли в Росреестре") +
        '</b><div class="addr">' + esc(o.address || d.address) + "</div>" +
        (o.cad ? "<small>Кадастровый номер " + esc(o.cad) + "</small>" : "") +
        (o.area_full ? "<small>Площадь " + esc(o.area_full) + "</small>" : o.area ? "<small>Площадь " + esc(o.area) + " м²</small>" : "") +
        (o.plot && o.plot.cad ? "<small>И участок под домом: " + esc(o.plot.cad) + (o.plot.area ? ", " + esc(o.plot.area) + " м²" : "") + "</small>" : "");
    } else {
      r.className = "result wait";
      r.innerHTML = '<b class="t">📝 Адрес принят</b><div class="addr">' + esc(d.address) + "</div><small>" + esc(d.text || "") + "</small>";
    }
    $("confirm-err").classList.add("hidden");
    $("fix").textContent = st.againFrom ? "Другой адрес" : "Исправить адрес";
    $("order").textContent = "Заказать — " + rub(d.price || st.price);  // «Дом и участок» — две выписки
    show("confirm");
  }

  function setDelivery(v, noFocus) {
    st.delivery = v;
    Array.prototype.forEach.call(document.querySelectorAll(".radio"), function (el) {
      el.classList.toggle("on", el.getAttribute("data-delivery") === v);
    });
    $("email").classList.toggle("hidden", v !== "email");
    $("backup-box").classList.toggle("hidden", v === "email");  // почта для готового заказа — по желанию; чек — нам, не клиенту
    if (v === "email" && !noFocus) $("email").focus();
  }

  // Telegram: открыл приложение из профиля бота, не нажав «Старт», — бот не может писать ему; просим разрешение
  function askWrite(then, err) {
    if (W && W.requestWriteAccess) {
      try { W.requestWriteAccess(function (ok) { if (ok) then(); else err(); }); return; } catch (e) {}
    }
    err();
  }

  function makeOrder() {
    $("order").disabled = true;
    var mail = (st.delivery === "email" ? $("email") : $("backup")).value.trim();
    var remember = $("keep-mail").checked && !!mail;
    api("order", { job: st.job, delivery: st.delivery, email: mail, remember: remember }).then(function (d) {
      if (remember) st.keptMail = mail; else st.keptMail = "";
      $("order").disabled = false;
      var err = $("confirm-err");
      if (d.status === "write") {
        askWrite(makeOrder, function () { err.textContent = d.text; err.classList.remove("hidden"); });
        return;
      }
      if (d.status === "pay") {
        if (d.note) { $("backup-hint").textContent = d.note; toast(d.note, 7000); }  // почта не подошла — оплата как обычно
        st.payUrl = d.url; st.payOid = d.order.oid; st.payAt = Date.now(); st.payUsed = false; openOrder(d.order); return;
      }
      if (d.status === "paid_already") { openOrder(d.order); toast("Этот заказ уже оплачен — второй раз платить не нужно."); return; }
      if (d.status === "busy") return;
      err.textContent = d.text || "Не получилось. Попробуйте ещё раз."; err.classList.remove("hidden");
      if (d.status === "gone") setTimeout(function () { show("address", true); }, 1500);
    }).catch(function (e) { $("order").disabled = false; if (e.message !== "auth") toast("Нет связи. Попробуйте ещё раз."); });
  }

  // ── заказ: оплата и что с ним ──
  function openOrder(o) {
    st.order = o;
    $("pay-title").textContent = "Заказ №" + o.short;
    $("pay-addr").textContent = o.address;
    $("pay-where").textContent = o.where_plain || o.where;
    drawOrder(o);
    show("pay");
    pollOrder();
  }

  // Чат с ботом клиент удалил — бот ему не пишет; объект из Росреестра — на экране заказа (Сергей через
  // Проектирование 09.12.2026, клиентка Ирина: «чтобы она в приложении всё видела»)
  function objectBox(o) {
    var x = o.object;
    if (!x || !x.cad) return "";
    return '<div class="result ok"><b class="t">🏠 Ваш объект в Росреестре</b><div class="addr">' + esc(x.address) + "</div>" +
      "<small>Кадастровый номер: " + esc(x.cad) + (x.area ? " · площадь " + esc(x.area) + " м²" : "") + "</small></div>";
  }
  // «Это ваш объект?» — номер нашёлся после оплаты: «Да» или «Нет, не мой» прямо здесь (Сергей через KATE 18.12.2026)
  function confirmBox(o) {
    var x = o.confirm;
    if (!x || !x.cad) return "";
    return '<div class="result wait" id="confirm-box"><b class="t">📍 Это ваш объект?</b><div class="addr">' + esc(x.address) + "</div>" +
      "<small>Кадастровый номер: " + esc(x.cad) + (x.area ? " · площадь " + esc(x.area) + " м²" : "") + "</small>" +
      '<button class="main" data-confirm="1" style="margin-top:10px">✅ Да, это мой объект</button>' +
      '<button class="gbtn" data-confirm="0" style="margin-top:8px"><span>✏️ Нет, не мой</span></button></div>';
  }
  function bindConfirm(o) {
    Array.prototype.forEach.call(document.querySelectorAll("[data-confirm]"), function (b) {
      b.onclick = function () {
        var yes = b.getAttribute("data-confirm") === "1";
        Array.prototype.forEach.call(document.querySelectorAll("[data-confirm]"), function (x) { x.disabled = true; });
        api("confirm", { oid: o.oid, yes: yes }).then(function () {
          return api("status", { oid: o.oid });
        }).then(function (d) {
          if (d && d.order) { st.order = d.order; drawOrder(d.order); }
          toast(yes ? "Спасибо! Объект подтверждён." : "Спасибо! Проверим адрес и напишем вам в переписке.");
        }).catch(function (e) {
          Array.prototype.forEach.call(document.querySelectorAll("[data-confirm]"), function (x) { x.disabled = false; });
          if (e.message !== "auth") toast("Нет связи. Попробуйте ещё раз.");
        });
      };
    });
  }
  // Выписка готова (09.12.2026). Главная кнопка — скачать; «Открыть» — страницами прямо здесь, без браузера и чужого адреса
  // на экране; «Прислать в чат» — файлом от бота, там его открывают и пересылают (Сергей через KATE 14.12.2026, 9d2606e1)
  function pdfOf(o) {
    var n = -1;
    (o.files || []).forEach(function (x, i) { if (n < 0 && /\.pdf$/i.test(x.name)) n = i; });
    return n;
  }
  function gbtn(attr, text) { return '<button class="gbtn dl" ' + attr + ' style="margin-top:8px"><span>' + text + "</span></button>"; }
  function filesBox(o) {
    var f = o.files || [], pdf = pdfOf(o), save = "", more = "";
    if (!f.length) return "";
    f.forEach(function (x, i) {
      if (i === pdf) return;
      more += gbtn('data-dl="' + i + '"', "📥 " + (/\.zip$/i.test(x.name) ? "Скачать архив с подписью" : "Скачать: " + esc(x.name)));
    });
    if (pdf >= 0) save = '<button class="main dl" data-dl="' + pdf + '" style="margin-top:8px">📥 Скачать файл PDF</button>' +
      '<div id="dl-note" class="dlnote hidden"></div>' + gbtn('data-open="' + pdf + '"', "📄 Открыть выписку");
    return '<div class="result ok" id="dl-box">' + save + (pdf < 0 ? '<div id="dl-note" class="dlnote hidden"></div>' : "") +
      gbtn('id="dl-chat"', "💬 Прислать в чат " + (TG ? "Telegram" : "MAX")) + '<div id="dl-chat-note" class="dlnote hidden"></div>' + more +
      '<div id="dl-mail-area">' + mailBox(o) + '</div><div id="dl-mail-note" class="dlnote hidden"></div>' +
      "<small>В архиве та же выписка с электронной подписью Росреестра, он нужен для ведомств.</small></div>";
  }

  // Почта: письмо уже уходило — видно, куда и когда, и «Отправить на почту ещё раз» одним нажатием на ту же почту;
  // не уходило — «Отправить на почту» с вводом адреса (Сергей через KATE 23.12.2026, Людмила)
  function mailLine(m) {
    return "📧 Уже отправлено на почту <b>" + esc(m.to) + "</b>" + (m.at ? " " + esc(m.at) : "") + ". Не видно — посмотрите «Спам».";
  }
  // Письмо вернулось (bounce_watch.py) — «не дошло» и сразу ввод адреса (решение KATE 23.12.2026)
  function mailBox(o) {
    var form = '<div id="dl-mail-form"' + (o.mail && o.mail.bounced ? "" : ' class="hidden"') + '><input type="email" id="dl-mail-to" ' +
      'inputmode="email" autocomplete="email" placeholder="name@mail.ru"><button class="main" id="dl-mail-go" style="margin-top:8px">' +
      "Отправить письмо</button></div>";
    if (!o.mail) return gbtn('id="dl-mail"', "✉️ Отправить на почту") + form;
    if (o.mail.bounced) return '<div class="dlnote bad">⚠️ Письмо на <b>' + esc(o.mail.to) + "</b>" + (o.mail.at ? " " + esc(o.mail.at) : "") +
      " не дошло — проверьте адрес и введите верный:</div>" + form;
    return '<div class="dlnote good">' + mailLine(o.mail) + "</div>" +
      gbtn('id="dl-mail-again"', "✉️ Отправить на почту ещё раз") +
      '<button class="link" id="dl-mail" style="margin-top:6px">На другую почту</button>' + form;
  }

  function note(id, html, kind) {
    var n = $(id);
    if (!n) return;
    n.className = "dlnote" + (kind ? " " + kind : "") + (html ? "" : " hidden");
    n.innerHTML = html || "";
  }

  // Страницы PDF прямо в приложении. d = { oid|msg|guide, n, url, name, order — для пересылки, back }
  function viewDoc(d) {
    var box = $("doc-pages");
    st.doc = d;
    box.className = "doc"; $("doc-zoom").textContent = "🔍 Крупнее";
    box.innerHTML = '<p class="muted">Готовим страницы…</p>';
    note("doc-note", "");
    $("doc-share").classList.toggle("hidden", !d.order);
    $("doc-back").textContent = d.back || "← Вернуться к заказу";
    show("doc");
    api("view", d.guide ? { guide: d.guide } : d.msg ? { msg: d.msg, n: d.n } : { oid: d.oid, n: d.n }).then(function (r) {
      if (st.doc !== d) return;
      if (r.path) { d.url = fileUrl(r.path); d.name = r.save; }  // инструкция: файл — с сервера, с его именем
      if (r.status !== "ok") { box.innerHTML = '<p class="muted">Показать здесь не получилось. Скачайте файл кнопкой ниже или напишите нам.</p>'; return; }
      box.innerHTML = r.pages.map(function (p, i) {
        return '<img alt="Страница ' + (i + 1) + '" src="' + esc(fileUrl(p)) + '"' + (i > 1 ? ' loading="lazy"' : "") + ">";
      }).join("") + (r.cut ? '<p class="muted">Показаны первые ' + r.pages.length + " страниц, остальные — в файле.</p>" : "");
    }).catch(function (e) { if (e.message !== "auth") box.innerHTML = '<p class="muted">Нет связи. Вернитесь и попробуйте ещё раз.</p>'; });
  }

  // Файл в чат с ботом: cb(ответ). В Telegram бот без разрешения писать не может — сначала спрашиваем
  function toChat(o, noteId, cb) {
    note(noteId, "⏳ Отправляем в чат…");
    var go = function () {
      api("tochat", { oid: o.oid }).then(function (d) {
        if (d.status === "ok") {
          o.chat_mid = d.mid || o.chat_mid || "";
          if (st.order && st.order.oid === o.oid) st.order.chat_mid = o.chat_mid;
          note(noteId, "✅ " + (d.again ? "Файлы уже" : "Файлы") + " в чате с ботом. Там выписку можно открыть, сохранить и переслать." +
            '<button class="link" data-botchat="1">Открыть чат</button>' +
            (canForward(o) ? '<button class="link" data-forward="1">Переслать в MAX</button>' : ""), "good");
          if (cb) cb(d);
          return;
        }
        note(noteId, d.status === "nochat" ? "Чат с ботом у вас ещё не открыт. Откройте его, нажмите «Начать», вернитесь сюда и нажмите ещё раз." +
          '<button class="link" data-botchat="1">Открыть чат</button>' : "Отправить в чат не получилось. Скачайте файл или попробуйте ещё раз.", "bad");
      }).catch(function (e) { if (e.message !== "auth") note(noteId, "Нет связи. Попробуйте ещё раз.", "bad"); });
    };
    if (TG && W && W.requestWriteAccess) { try { W.requestWriteAccess(go); return; } catch (e) {} }
    go();
  }
  function canForward(o) { return !TG && W && W.shareMaxContent && W.platform !== "web" && !!o.chat_mid; }
  function forward(o, noteId) {  // переслать сообщение бота с файлом — окно выбора чата самого MAX
    Promise.resolve(W.shareMaxContent({ mid: o.chat_mid, chatType: "DIALOG" })).then(function (r) {
      if (r && r.status === "shared") { press("share", o.oid); toast("Переслали."); }
    }, function () { note(noteId, 'Переслать отсюда не получилось. Файл в чате с ботом, перешлите его оттуда.<button class="link" data-botchat="1">Открыть чат</button>', "bad"); });
  }
  function share(o, noteId) {
    if (canForward(o)) { forward(o, noteId); return; }
    toChat(o, noteId);
  }

  function bindFiles(o) {
    if (!$("dl-box")) return;
    $("dl-box").onclick = function (e) {
      var t = e.target.closest("button");
      if (!t) return;
      if (t.hasAttribute("data-botchat")) openChat(o.bot_url);
      else if (t.hasAttribute("data-forward")) forward(o, "dl-chat-note");
    };
    $("dl-chat").onclick = function () { toChat(o, "dl-chat-note"); };
    bindMail(o);
  }
  function bindMail(o) {
    var form = $("dl-mail-form");
    var send = function (b, args) {
      b.disabled = true; note("dl-mail-note", "⏳ Отправляем письмо…");
      api("mail", args).then(function (d) {
        b.disabled = false;
        note("dl-mail-note", (d.status === "ok" ? "✅ " : "") + esc(d.text || "Письмо сейчас не ушло. Попробуйте ещё раз или напишите нам."), d.status === "ok" ? "good" : "bad");
        if (d.status !== "ok" || !d.mail) return;
        o.mail = d.mail; $("dl-mail-area").innerHTML = mailBox(o); bindMail(o);
      }).catch(function () { b.disabled = false; note("dl-mail-note", "Нет связи. Попробуйте ещё раз.", "bad"); });
    };
    if ($("dl-mail")) $("dl-mail").onclick = function () { form.classList.toggle("hidden"); if (!form.classList.contains("hidden")) $("dl-mail-to").focus(); };
    if ($("dl-mail-again")) $("dl-mail-again").onclick = function () { send($("dl-mail-again"), { oid: o.oid, again: 1 }); };
    $("dl-mail-go").onclick = function () {
      var to = $("dl-mail-to").value.trim();
      if (!to) { $("dl-mail-to").focus(); return; }
      send($("dl-mail-go"), { oid: o.oid, email: to });
    };
  }
  // Плашки «Получать ответы в чат MAX» и «Чат с ботом закрыт — откройте его» убраны: вся переписка и выписка — только в
  // приложении, из него в чат не зовём (решение KATE 24.12.2026 по слову Сергея, Людмила MAX 114836309; 2fad05f9)

  function openChat(url, what) {
    api("press", { what: what || "chat" }).catch(function () {});
    try {
      if (W && W.openMaxLink && !TG) { W.openMaxLink(url); return; }
      if (TG && W && W.openTelegramLink) { W.openTelegramLink(url); return; }
    } catch (e) {}
    openLink(url);
  }

  function orderMsgs(o) {  // переписка по заказу — прямо в карточке, вся — по «Вопрос по заказу»
    if (!o.msgs || !o.msgs.length) return "";
    return '<h2>Переписка по заказу</h2><div class="chat omsgs">' + o.msgs.map(function (m) {
      return '<div class="msg ' + (m.dir === "in" ? "in" : "out") + '">' + (m.dir === "in" ? esc(m.text) : linkify(m.text)) +
        "<small>" + esc(m.t) + "</small></div>";
    }).join("") + "</div>";
  }

  function drawOrder(o) {
    var s = o.status, box = $("pay-state"), bottom = $("pay-bottom");
    // полоса шагов: оплачен или выписка готова — на «Выписке», иначе на «Оплате» (решение KATE 18.12.2026)
    var bar = document.querySelector("#s-pay .steps");
    if (bar) { bar.setAttribute("data-active", s === "paid" || s === "delivered" ? 3 : 2); drawSteps(); }
    o = Object.assign({}, o, { where: o.where_plain || o.where });
    var app = o.method === "app";  // заказ «в приложении»: выписка — на этом экране
    var steps = [["Адрес принят", "done"],
      ["Оплата", s === "awaiting_payment" ? "cur" : (s === "paid" || s === "delivered") ? "done" : "cur"],
      ["Заказываем выписку в Росреестре", s === "paid" ? "cur" : s === "delivered" ? "done" : ""],
      [app ? "Выписка — здесь, на этом экране" : "Выписка приходит " + o.where.replace("сюда, в этот чат", "в чат с ботом"), s === "delivered" ? "done" : ""]];
    var head = "";
    if (s === "awaiting_payment") {
      head = '<div class="total"><span>К оплате</span><b>' + rub(o.amount || st.price) + "</b></div>" +
        '<p class="muted" style="color:#182026;font-weight:600">Способы оплаты на странице ЮKassa</p>' +
        '<div class="methods"><span>SberPay</span><span>СБП</span><span>Банковская карта</span><span>ЮMoney</span></div>';
      steps[1][0] = "Ждём оплату — бот увидит её сам";
      head = confirmBox(o) + head;
    } else if (s === "paid" && o.files && o.files.length) {  // выписка готова, а в чат не дошла — скачать здесь
      head = filesBox(o) + objectBox(o);
      steps[2][1] = "done"; steps[3] = ["Выписка готова — скачайте её здесь", "cur"];
    } else if (s === "paid") {
      head = '<div class="result ok big"><b class="t">✅ Оплата получена, заказ в работе</b><small>Заказ №' + esc(o.short) +
        (o.since ? ", оплачен " + esc(o.since) : "") + (st.notice ? ". " + esc(st.notice) + " " : ". Срок — от нескольких часов до двух дней, в зависимости от работы Росреестра. ") +
        (app ? "Как только Росреестр выдаст выписку, она будет здесь, на этом экране." :
        "Как только Росреестр выдаст выписку, она придёт " + esc(o.where.replace("сюда, в этот чат", "в чат с ботом")) + " и будет здесь.") + "</small></div>" +
        (o.confirm ? confirmBox(o) : objectBox(o));
    } else if (s === "delivered") {
      head = '<div class="result ok"><b class="t">' + (app ? "📎 Выписка готова" : "📎 Выписка отправлена") + "</b><small>" + (app ? "Скачайте её ниже" : "Она " + (o.where.indexOf("почту") >= 0 ? "на почте: " + esc(o.where.replace("на почту ", "")) : "в чате с ботом")) + ". Прочитайте её внимательно.</small></div>" +
        filesBox(o) + objectBox(o);
    } else {
      head = '<div class="result wait"><b class="t">⌛ Ссылка на оплату истекла</b><small>Деньги не списаны. Нажмите «Оплатить» ниже — сделаем новую ссылку на этот же заказ.</small></div>';
      steps[1][0] = "Оплата — новая ссылка по кнопке ниже";
    }
    box.innerHTML = head + orderMsgs(o) + "<h2>Что дальше</h2><ul class=\"tl\">" + steps.map(function (x) {
      return '<li class="' + x[1] + '">' + esc(x[0]) + "</li>";
    }).join("") + "</ul>" + '<button class="gbtn" data-chat="' + esc(o.oid) + '" style="margin-top:12px"><span>💬 Вопрос по заказу</span><em>ответим здесь</em></button>' +
      againBtn(o) + '<button class="gbtn" data-again="1"><span>➕ Заказать выписку на другой адрес</span><em>' + rub(st.price) + "</em></button>";
    if (["awaiting_payment", "expired", "canceled"].indexOf(s) >= 0)
      box.insertAdjacentHTML("beforeend", '<button class="link cancel-order" id="cancel-order">Отменить заказ</button>');
    if ($("cancel-order")) $("cancel-order").onclick = function () { cancelOrder(o); };
    bottom.classList.toggle("hidden", ["awaiting_payment", "expired", "canceled"].indexOf(s) < 0);
    Array.prototype.forEach.call(box.querySelectorAll("[data-dl],[data-open]"), function (b) {
      b.onclick = function () {
        var view = b.hasAttribute("data-open"), n = +b.getAttribute(view ? "data-open" : "data-dl"), x = (o.files || [])[n];
        if (!x) return;
        press(view ? "dl_open" : "dl", o.oid);
        if (!view) { saveFile(fileUrl(x.path), x.save || x.name, o.oid, "dl-note"); return; }
        stopPoll();
        viewDoc({ oid: o.oid, n: n, url: fileUrl(x.path), name: x.save || x.name, order: o });
      };
    });
    bindFiles(o);
    bindConfirm(o);
  }

  // Статус заказа — раз в 20 с и только пока экран заказа открыт и на виду: каждый запрос занимает посредника на хостинге
  // (решение KATE 22.12.2026, было раз в 5 с); вернулся в приложение или к заказу — сразу свежий статус.
  // Ушёл на оплату — 10 минут ждём её: статус раз в 3 с и сразу у ЮKassa, на экране заказа и на главном; оплатил — сразу
  // экран заказа с «Оплата получена» (Сергей через KATE и Проектирование 24.12.2026, 639b97b4: Оксана вернулась с
  // оплаты за 2 с до того, как бот её увидел, и экран так и остался «ждёт оплату»)
  function payWait(v) {
    try {
      if (v === null) { localStorage.removeItem("egrn_paywait"); return null; }
      if (v) { localStorage.setItem("egrn_paywait", JSON.stringify(v)); return v; }
      var x = JSON.parse(localStorage.getItem("egrn_paywait") || "null");
      return x && Date.now() - x.at < 10 * 60000 ? x : null;
    } catch (e) { return null; }
  }
  function pollHome(n) {
    clearTimeout(st.homePoll);
    var pw = payWait();
    if (!pw || n > 200) return;
    st.homePoll = setTimeout(function () {
      if (document.hidden || $("s-home").classList.contains("hidden")) { st.homePoll = null; return; }
      api("status", { oid: pw.oid, fresh: 1 }).then(function (d) {
        if (d.order && d.order.status === "paid") { payWait(null); openOrder(d.order); return; }
        pollHome(n + 1);
      }).catch(function () { pollHome(n + 1); });
    }, n ? 3000 : 0);
  }
  function pollOrder(now) {
    stopPoll();
    if (!st.order || ["delivered", "canceled", "expired", "mismatch"].indexOf(st.order.status) >= 0) return;
    var pw = payWait(), fast = pw && pw.oid === st.order.oid && st.order.status === "awaiting_payment";
    st.poll = setTimeout(function () {
      if (document.hidden || $("s-pay").classList.contains("hidden")) { st.poll = null; return; }
      api("status", { oid: st.order.oid, fresh: fast ? 1 : 0 }).then(function (d) {
        if (d.order && d.order.status === "paid" && fast) payWait(null);
        if (d.order) {
          var changed = d.order.status !== st.order.status || !!d.order.chat_gone !== !!st.order.chat_gone ||
            !!d.order.no_chat !== !!st.order.no_chat ||
            JSON.stringify(d.order.object || null) !== JSON.stringify(st.order.object || null) ||
            JSON.stringify(d.order.confirm || null) !== JSON.stringify(st.order.confirm || null) ||
            (d.order.files || []).length !== (st.order.files || []).length;
          st.order = d.order;
          if (changed) drawOrder(d.order);
        }
        pollOrder();
      }).catch(function () { pollOrder(); });
    }, now ? 0 : fast ? 3000 : 20000);
  }
  document.addEventListener("visibilitychange", function () {
    if (!document.hidden && st.order && !$("s-pay").classList.contains("hidden")) pollOrder(true);
    if (!document.hidden && !$("s-home").classList.contains("hidden") && payWait()) pollHome(0);
  });

  function press(what, oid) {  // нажатие с файлом — в ход заказа у Сергея: какой заказ и какой телефон
    api("press", { what: what, oid: oid || "", plat: (W && W.platform) || "" }).catch(function () {});
  }

  function fileUrl(path) { return new URL(path, new URL(API, location.href)).href; }

  // Скачать файл в телефон: MAX велит делать это своим методом downloadFile (dev.max.ru/docs/webapps/bridge), ссылкой —
  // «не поддерживается»; в Telegram — такой же метод с версии 8.0. В браузерной версии — обычным сохранением. Ссылку на файл
  // в браузере не открываем: там виден адрес сервера (Сергей через KATE 14.12.2026).
  function saveFile(url, name, oid, noteId) {
    var t0 = Date.now(), mob = W && (W.platform === "ios" || /^android/.test(W.platform || ""));
    var say = function (html, kind) { if (noteId && $(noteId)) note(noteId, html, kind); else if (html) toast(html.replace(/<[^>]+>/g, " "), 6000); };
    var place = W && W.platform === "ios" ? "Он сохранён в телефоне, ищите его в приложении «Файлы»" : mob ? "Он в «Загрузках» телефона" : "Он в папке «Загрузки»";
    // Где искать — по телефону; второе скачивание того же файла за 15 минут — человек, похоже, не нашёл первый:
    // подсказка крупнее и с выходами — открыть здесь, получить письмом (Сергей через KATE 23.12.2026, Людмила)
    var how = W && W.platform === "ios" ? "Откройте приложение «Файлы» и найдите файл по названию." :
      mob ? "Откройте приложение «Файлы» или «Мои файлы» → «Загрузки»." : "";
    var key = "dl:" + (oid || "") + ":" + name, prev = 0;
    try { prev = +localStorage.getItem(key) || 0; localStorage.setItem(key, String(t0)); } catch (e) {}
    var again = prev && t0 - prev < 15 * 60000;
    var done = function () {
      if (!again) { say("✅ <b>Файл скачан.</b> " + place + ":<br><b>" + esc(name) + "</b>" + (how ? "<br>" + how : ""), "good"); return; }
      say("📂 <b>Этот файл уже у вас в телефоне</b> — скачан и в прошлый раз. " + place + ":<br><b>" + esc(name) + "</b>" +
        (how ? "<br>" + how : "") + (oid ? "<br>Прочитать выписку можно и здесь — кнопка «Открыть выписку». " +
        (st.order && st.order.mail && !st.order.mail.bounced ? "Она и на вашей почте — письмо " + esc(st.order.mail.at || "уже ушло") + "." : "Или пришлём её на почту — кнопка ниже.") : ""), "loud");
    };
    var fail = function () {
      press("dl_fail", oid);
      say("Телефон не скачал файл. " + (oid ? "Нажмите «Открыть выписку» или «Прислать в чат»." : "Попробуйте ещё раз."), "bad");
    };
    var wait = function (left) {  // «скачан» пишем, когда сервер отдал файл целиком
      if (!oid) { setTimeout(done, 1500); return; }
      api("fstate", { oid: oid }).then(function (d) {
        if (d.ago != null && d.ago * 1000 < Date.now() - t0 + 2000) { setTimeout(done, 800); return; }
        if (left > 0) setTimeout(function () { wait(left - 1); }, 1500);
        else say("⏳ Файл ещё скачивается. Когда закончится: " + place.charAt(0).toLowerCase() + place.slice(1) + ". Нет файла? Нажмите «Прислать в чат».");
      }).catch(function () { done(); });
    };
    var got = function () { press("dl_ok", oid); wait(8); };
    var blob = function () {
      fetch(url).then(function (r) { if (!r.ok) throw new Error(r.status); return r.blob(); }).then(function (b) {
        var a = document.createElement("a"), u = URL.createObjectURL(b);
        a.href = u; a.download = name; document.body.appendChild(a); a.click(); a.remove();
        setTimeout(function () { URL.revokeObjectURL(u); }, 60000);
        press("dl_ok", oid); done();
      }).catch(fail);
    };
    say("⏳ Скачиваем файл…");
    try {
      if (TG && W && W.downloadFile && W.isVersionAtLeast && W.isVersionAtLeast("8.0")) {
        W.downloadFile({ url: url, file_name: name }, function (ok) {
          if (ok) got(); else { press("dl_no", oid); say("Скачивание отменено."); }
        });
        return;
      }
      if (!TG && W && W.downloadFile && W.initData && W.platform !== "web") {
        Promise.resolve(W.downloadFile(url, name)).then(function (r) {
          if (r && r.status === "cancelled") { press("dl_no", oid); say("Скачивание отменено."); } else got();
        }, function () { if (mob) fail(); else blob(); });
        return;
      }
    } catch (e) {}
    if (mob) fail(); else blob();
  }

  function openLink(url) {
    url = new URL(url, location.href).href;
    try { if (W && W.openLink) { W.openLink(url); return; } } catch (e) {}
    window.open(url, "_blank");
  }

  // «Оплатить в браузере»: страница перехода открывает оплату ЮKassa во внешнем браузере (iPhone — Safari, Android —
  // свой) — во встроенном окне Telegram и MAX страница ЮKassa бывает белой (KATE c9906409, ec29e237, 30.12.2026). Ссылку, которую страница не пускает, открываем как есть.
  var YK = /^https:\/\/yoomoney\.ru\/checkout\/payments\/v2\/contract(\/[a-z]+)?\?orderId=[0-9a-f-]{36}$/;
  function viaBrowser(url) { return st.bridge && YK.test(url) ? st.bridge + encodeURIComponent(url) : url; }
  // «Оплатить в браузере» под нашим ответом «не получается оплатить» в «Переписке» (pay_help.py): ссылка — как «Оплатить» ещё раз
  function payIphoneFor(oid, t) {
    t.disabled = true;
    api("repay", { oid: oid }).then(function (d) {
      t.disabled = false;
      if (d.status === "pay" && d.url) { api("press", { what: "pay_iphone" }).catch(function () {}); payWait({ oid: oid, at: Date.now() }); openLink(viaBrowser(d.url)); return; }
      if (d.status === "paid_already") { openOrder(d.order); toast("Этот адрес уже оплачен — второй раз платить не нужно."); return; }
      if (d.job) { startJob(d); return; }
      if (d.status === "ok" && d.order) { openOrder(d.order); return; }
      if (d.status !== "busy") toast(d.text || "Оплата сейчас не открылась. Попробуйте ещё раз через минуту.");
    }).catch(function (e) { t.disabled = false; if (e.message !== "auth") toast("Нет связи. Попробуйте ещё раз."); });
  }

  function pay(iphone) {
    var go = function (url) {
      api("press", { what: iphone ? "pay_iphone" : "pay" }).catch(function () {}); payWait({ oid: st.order.oid, at: Date.now() });
      openLink(iphone ? viaBrowser(url) : url);
    };
    var o = st.order;
    if (!o || !o.oid) { toast("Введите адрес ещё раз — сделаем заказ."); return; }
    var mine = st.payUrl && st.payOid === o.oid && o.status === "awaiting_payment", age = Date.now() - st.payAt;
    if (mine && !st.payUsed && age < 40 * 60000) { st.payUsed = true; go(st.payUrl); return; }
    // нажал ещё раз — платёж не прошёл: сервер сверит его с ЮKassa и сразу даст новую ссылку на этот же заказ
    // (KATE 16.12.2026, заказ be61c860: час открывалась одна и та же зависшая страница)
    var btn = $(iphone ? "pay-iphone" : "pay");
    btn.disabled = true;
    api("repay", { oid: o.oid }).then(function (d) {
      btn.disabled = false;
      if (d.order) { st.order = d.order; drawOrder(d.order); pollOrder(); }
      if (d.status === "pay" && d.url) { st.payUrl = d.url; st.payOid = o.oid; st.payAt = Date.now(); st.payUsed = true; go(d.url); return; }
      if (d.status === "paid_already") { openOrder(d.order); toast("Этот адрес уже оплачен — второй раз платить не нужно."); return; }
      if (d.job) { startJob(d); return; }  // цена сменилась — новый заказ на тот же объект (решение KATE bf369157)
      if (d.status === "busy" || (d.status === "ok" && d.paid)) return;
      if (d.status !== "ok") toast(d.text || "Оплата сейчас не открылась. Попробуйте ещё раз через минуту.");
    }).catch(function (e) {
      btn.disabled = false;
      if (e.message === "auth") return;
      if (mine && age < 50 * 60000) { go(st.payUrl); return; }  // до сервера не достучались — прежняя ссылка ещё жива
      toast("Нет связи. Попробуйте ещё раз.");
    });
  }

  function guide(key) {
    var g = GUIDES[key];
    if (!g) return;
    st.guide = key;
    $("g-title").textContent = g.title;
    $("g-lead").textContent = g.lead;
    $("g-steps").innerHTML = g.steps.map(function (x) { return "<li>" + esc(x) + "</li>"; }).join("");
    $("g-note").textContent = g.note;
    $("g-rr").textContent = key === "ext" ? st.guideNote || "" : "";  // «До 11 января Госуслуги… не принимают» — с сервера
    $("g-rr").classList.toggle("hidden", !(key === "ext" && st.guideNote));
    $("g-note").classList.toggle("hidden", !g.note);
    $("g-chat").classList.add("hidden");
    $("g-other").textContent = key === "simple" ? "📘 Нужен план квартиры? Расширенная выписка" : "📘 Простая выписка — бесплатно, без плана";
    show("guide");
    api("guide", { key: key }).then(function (d) {  // копия в чат с ботом — только если чат открыт
      if (d.status === "sent" && st.guide === key) { $("g-chat").textContent = "💬 Копию инструкции прислали и в чат с ботом."; $("g-chat").classList.remove("hidden"); }
    }).catch(function () {});
  }
  function guidePdf() {
    var g = GUIDES[st.guide];
    api("press", { what: "pdf_" + st.guide }).catch(function () {});
    viewDoc({ guide: st.guide, n: 0, url: PDF_BASE + g.pdf, name: g.pdf, back: "← Вернуться к инструкции" });
  }

  // Договор-оферта и Политика: текст берём со своей же страницы сайта и показываем здесь. Адрес сайта в тексте — его
  // названием, почта — просто текстом, ссылки на ботов — средствами самого мессенджера.
  function law(key) {
    var box = $("law-body");
    $("law-title").textContent = key === "offerta" ? "Договор-оферта" : key === "soglasie-pochta" ? "Согласие на хранение почты" :
      "Политика обработки персональных данных";
    box.innerHTML = '<p class="muted">Загружаю…</p>';
    st.law = key;
    show("law");
    fetch("../" + key + ".html").then(function (r) { if (!r.ok) throw new Error(r.status); return r.text(); }).then(function (t) {
      if (st.law !== key) return;
      var src = new DOMParser().parseFromString(t, "text/html").querySelector(".content");
      Array.prototype.forEach.call(src.querySelectorAll(".back-link, script, style"), function (x) { x.remove(); });
      Array.prototype.forEach.call(src.querySelectorAll("[id]"), function (x) { x.removeAttribute("id"); });
      Array.prototype.forEach.call(src.querySelectorAll("a"), function (a) {
        var h = a.getAttribute("href") || "", m = h.match(/^(offerta|politika|soglasie-pochta)\.html/);
        if (m) { a.setAttribute("href", "#"); a.setAttribute("data-law", m[1]); }
        else if (/^https:\/\/(t\.me|max\.ru)\//.test(h)) { a.setAttribute("href", "#"); a.removeAttribute("target"); a.setAttribute("data-link", h); }
        else a.replaceWith(/github\.io/.test(h) ? "«Выписка из ЕГРН»" : a.textContent);
      });
      box.innerHTML = src.innerHTML;
      window.scrollTo(0, 0);
    }).catch(function () { if (st.law === key) box.innerHTML = '<p class="muted">Нет связи. Вернитесь и попробуйте ещё раз.</p>'; });
  }
  function botLink(url) {
    try {
      if (TG && /\/\/t\.me\//.test(url) && W.openTelegramLink) { W.openTelegramLink(url); return; }
      if (!TG && /\/\/max\.ru\//.test(url) && W.openMaxLink) { W.openMaxLink(url); return; }
    } catch (e) {}
    openLink(url);
  }

  // ── события ──
  document.addEventListener("click", function (e) {
    var t = e.target.closest("button, a, label");
    if (!t) return;
    var v;
    if ((v = t.getAttribute("data-kind"))) { st.kind = v; st.kindPicked = true; drawKinds(); if (st.homeForm) { kindPicker(false); drawAddress(); } return; }
    if ((v = t.getAttribute("data-guide"))) { guide(v); return; }
    if ((v = t.getAttribute("data-mode"))) { st.mode = v; drawAddress(); return; }
    if ((v = t.getAttribute("data-delivery"))) { e.preventDefault(); setDelivery(v); return; }
    if ((v = t.getAttribute("data-link"))) { e.preventDefault(); botLink(v); return; }
    if ((v = t.getAttribute("data-iphone"))) { payIphoneFor(v, t); return; }
    if ((v = t.getAttribute("data-law"))) { e.preventDefault(); law(v); return; }
    if (t.hasAttribute("data-chat")) { stopPoll(); chatOpen(t.getAttribute("data-chat")); return; }
    if ((v = t.getAttribute("data-pick"))) { pick(+v, t); return; }
    if ((v = t.getAttribute("data-offer"))) { offerPick(v, t); return; }
    if ((v = t.getAttribute("data-offer-no"))) { offerNo(v, t); return; }
    if ((v = t.getAttribute("data-mf"))) {  // файл из переписки — скачать
      var mi = v.split(":"), mm = (st.msgs || []).filter(function (x) { return String(x.id) === mi[0]; })[0];
      var lk = mm && mm.links && mm.links[+mi[1]];
      if (!lk) return;
      if (!/\.pdf$/i.test(lk.name)) { saveFile(fileUrl(lk.path), lk.save || lk.name); return; }
      if (st.chatPoll) { clearTimeout(st.chatPoll); st.chatPoll = null; }
      viewDoc({ msg: mi[0], n: +mi[1], url: fileUrl(lk.path), name: lk.save || lk.name, back: "← Вернуться к переписке",
        order: mm.kind === "delivery" && st.order && st.order.oid === mm.oid ? st.order : null });
      return;
    }
    if ((v = t.getAttribute("data-order"))) {
      if (st.order && st.order.oid === v) { openOrder(st.order); return; }
      api("status", { oid: v }).then(function (d) { if (d.order) openOrder(d.order); else { show("home"); hello(true); } })
        .catch(function (e) { if (e.message !== "auth") { show("home"); hello(true); } });
      return;
    }
    if (t.hasAttribute("data-back")) { back(); if (!$("s-chat").classList.contains("hidden")) loadMsgs(true); return; }
    if (t.id === "doc-save") { if (st.doc.oid) press("dl", st.doc.oid); saveFile(st.doc.url, st.doc.name, st.doc.oid, "doc-note"); return; }
    if (t.id === "doc-share") { share(st.doc.order, "doc-note"); return; }
    if ($("s-doc").contains(t) && t.hasAttribute("data-botchat")) { openChat(st.doc.order.bot_url); return; }
    if ($("s-doc").contains(t) && t.hasAttribute("data-forward")) { forward(st.doc.order, "doc-note"); return; }
    if (t.id === "doc-zoom") {
      var big = $("doc-pages").classList.toggle("big");
      t.textContent = big ? "🔍 Мельче" : "🔍 Крупнее"; return;
    }
    if (t.hasAttribute("data-again")) { orderAgain(); return; }
    if ((v = t.getAttribute("data-again-oid"))) { againOrder(v, t); return; }
    if (st.homeForm && t.getAttribute("data-go") === "home" && t.closest(".picked")) { kindPicker($("kinds").classList.contains("hidden")); return; }
    if ((v = t.getAttribute("data-go"))) { stopPoll(); if (v === "address") { st.asked = 0; drawAddress(); } if (v === "orders") drawMyOrders(); show(v); return; }
  });
  $("to-address").onclick = function () { st.asked = 0; $("ask").classList.add("hidden"); drawAddress(); show("address"); };
  $("check").onclick = sendAddress;
  $("keep-mail").onchange = function () { if (!this.checked) forgetMail(); };
  ["email", "backup"].forEach(function (id) {
    $(id).addEventListener("change", function () { if (st.keptMail && !$("email").value.trim() && !$("backup").value.trim()) { $("keep-mail").checked = false; forgetMail(); } });
  });
  $("order").onclick = makeOrder;
  $("fix").onclick = function () { api("press", { what: "fix" }).catch(function () {}); st.asked = 0; show("address"); };
  $("pay").onclick = function () { pay(false); };
  $("pay-iphone").onclick = function () { pay(true); };
  $("pay-sbp").onclick = paySbp;
  $("g-pdf").onclick = guidePdf;
  $("g-other").onclick = function () { guide(st.guide === "simple" ? "ext" : "simple"); };
  $("chat-send").onclick = sendMsg;
  $("chat-attach").onclick = function () { $("chat-input").click(); };
  $("chat-input").onchange = function () {
    var f = $("chat-input").files[0];
    $("chat-file").textContent = f ? "📎 " + f.name : ""; $("chat-file").classList.toggle("hidden", !f);
  };
  if (W && W.BackButton) { try { W.BackButton.onClick(back); } catch (e) {} }

  if (TG) {  // названия платформы в текстах; Telegram — развернуть на весь экран
    Array.prototype.forEach.call(document.querySelectorAll(".pf-name"), function (el) { el.textContent = "Telegram"; });
    $("auth-text").textContent = "Приложение работает внутри Telegram: откройте бота @egrn_plan_spb_bot и нажмите «Открыть».";
    try { W && W.ready && W.ready(); W && W.expand && W.expand(); } catch (e) {}
  }
  drawSteps(); drawKinds(); drawAddress();
  show("home", true);
  hello(false);
  function headers() {
    return TG ? { "X-Tg-Init-Data": INIT, "X-Preview": PREVIEW, "X-Platform": "tg" } : { "X-Max-Init-Data": INIT, "X-Preview": PREVIEW };
  }
  // для проверки и для кабинета админа (cab.js)
  window.__egrn = { st: st, show: show, api: api, toast: toast, openLink: openLink, saveFile: saveFile, esc: esc, W: W, TG: TG, API: API,
                    headers: headers, stopPoll: stopPoll };
})();
