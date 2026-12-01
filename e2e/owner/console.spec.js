import { expect, test, withTelegram } from "../support/fixtures.js";
import { CLIENT, MASTER, OWNER } from "../support/fake-supabase.js";

// Консоль владельцев (owner.html → src/owner/) против подделки api/owner
// (fake-supabase.js, тот же ownerReport, что у настоящей). Данные —
// ownerRows(): main растёт (96 → 118), beta просела (30 → 20), gamma —
// без мастера и без записей. Права настоящего маршрута —
// e2e/integration/owner.spec.js.

const NNBSP = " ";

test.describe("список мастеров", () => {
  test("итоги месяца и мастера по записям в этом месяце", async ({ owner: { page, backend } }) => {
    expect(backend.rpcs.filter((r) => r.name === "api/owner")[0].body).toEqual({ initData: `e2e:${OWNER.telegramId}` });

    const stats = page.getByRole("region", { name: "Итоги месяца" });
    await expect(stats).toContainText("138");
    await expect(stats).toContainText(`+10${NNBSP}%`);
    await expect(stats).toContainText("2 с записями");

    const rows = page.getByRole("list").getByRole("button");
    await expect(rows).toHaveCount(3);
    await expect(rows.nth(0)).toContainText("Владислава");
    await expect(rows.nth(0)).toContainText("@vseees");
    await expect(rows.nth(0)).toContainText("118");
    await expect(rows.nth(0)).toContainText(`+23${NNBSP}%`);
    await expect(rows.nth(1)).toContainText("Нино");
    await expect(rows.nth(1)).toContainText(`−33${NNBSP}%`);
    // Без имени мастера — slug; без мастера — подсказка.
    await expect(rows.nth(2)).toContainText("gamma");
    await expect(rows.nth(2)).toContainText("нет мастера");
  });

  test("ни одного мастера — пустое состояние", async ({ page, backend }) => {
    backend.ownerRows = [];
    await withTelegram(page, OWNER);
    await page.goto("/owner.html");
    await expect(page.getByText("Пока ни одного мастера")).toBeVisible();
  });

  for (const width of [375, 393, 430]) {
    test(`${width}px — без горизонтальной прокрутки, и в карточке тоже`, async ({ owner: { page } }) => {
      await page.setViewportSize({ width, height: 800 });
      const overflow = () => page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
      expect(await overflow()).toBeLessThanOrEqual(0);
      await page.getByRole("button", { name: /Владислава/ }).click();
      await expect(page.getByRole("heading", { name: "Владислава" })).toBeVisible();
      expect(await overflow()).toBeLessThanOrEqual(0);
      // .group обрезает содержимое — таблица в шесть колонок должна влезать сама.
      const tableOverflow = await page
        .getByRole("table")
        .evaluate((t) => t.scrollWidth - t.parentElement.clientWidth);
      expect(tableOverflow).toBeLessThanOrEqual(0);
    });
  }
});

test.describe("карточка мастера", () => {
  test("12 месяцев: график, таблица, аккаунт; назад — к списку", async ({ owner: { page } }) => {
    await page.getByRole("button", { name: /Владислава/ }).click();
    await expect(page.getByRole("heading", { name: "Владислава" })).toBeVisible();
    await expect(page.getByRole("region", { name: "Итоги" })).toContainText("118");
    await expect(page.getByRole("region", { name: "Итоги" })).toContainText("64");

    // По умолчанию выбран текущий месяц; касание другого столбца — его раскладка.
    const cols = page.getByRole("group", { name: "Записи по месяцам" }).getByRole("button");
    await expect(cols).toHaveCount(12);
    await expect(cols.last()).toHaveAttribute("aria-pressed", "true");
    const readout = page.locator(".readout");
    await expect(readout).toContainText("118 записей");
    await expect(page.locator(".legend")).toContainText("Визиты 70");
    await expect(page.locator(".legend")).toContainText("Предстоят 42");
    await expect(page.locator(".legend")).toContainText("Заявки 6");
    await expect(page.locator(".legend")).toContainText("Отменено 6");
    await cols.nth(10).click();
    await expect(readout).toContainText("96 записей");

    // Таблица — как график: записи = визиты + предстоят + заявки; новые месяцы
    // сверху, год — строкой, пустые месяцы до первой записи — одной строкой.
    const table = page.getByRole("table");
    await expect(table.locator("tbody tr")).toHaveCount(6); // 2026, ноя, окт, сен, авг, «до авг»
    await expect(table.locator("tr.is-current")).toHaveText(/ноя\s*118\s*70\s*42\s*6\s*6/);
    await expect(table.locator("tbody tr").last()).toContainText("записей не было");

    // Отмены по сторонам и источник — за 12 месяцев (ownerRows: 10 клиент, 4 мастер).
    const pairs = page.locator(".pairs");
    await expect(pairs).toContainText("отменили клиенты10");
    await expect(pairs).toContainText("отменила мастер4");
    await expect(pairs).toContainText("из приложения250");

    // Изменение к прошлому месяцу — числом и процентом.
    await expect(page.getByRole("region", { name: "Итоги" })).toContainText(`+22 (+23${NNBSP}%)`);
    await expect(page.getByText("последний вход в кабинет")).toBeVisible();

    // Вне Telegram BackButton нет — своя кнопка в шапке.
    await page.getByRole("button", { name: "Мастера", exact: true }).click();
    await expect(page.getByRole("heading", { name: "Мастера", exact: true })).toBeVisible();
    await expect(page.getByRole("list").getByRole("button")).toHaveCount(3);
  });

  test("без мастера — «Роль мастера не выдана»", async ({ owner: { page } }) => {
    await page.getByRole("button", { name: /gamma/ }).click();
    await expect(page.getByText("Роль мастера не выдана")).toBeVisible();
    await expect(page.getByText("Записей ещё не было")).toBeVisible();
    await expect(page.getByText("За 12 месяцев записей не было")).toBeVisible();
  });
});

test.describe("управление мастерами", () => {
  const actions = (backend) => backend.rpcs.filter((r) => r.name === "api/owner" && r.body.action);

  test("новый мастер: форма → карточка с тем, что ещё подключить", async ({ owner: { page, backend } }) => {
    await page.getByRole("button", { name: "Подключить мастера" }).click();
    await expect(page.getByRole("heading", { name: "Новый мастер" })).toBeVisible();
    const create = page.getByRole("button", { name: "Создать" });
    await expect(create).toBeDisabled();

    await page.getByLabel("Имя мастера").fill("Анна");
    await page.getByLabel("Адрес").fill("Anna-Nails");
    // Заглавные приводятся к строчным — адрес мини-аппа в нижнем регистре.
    await expect(page.getByLabel("Адрес")).toHaveValue("anna-nails");
    await page.getByLabel("Telegram id мастера").fill("777 123");
    await create.click();

    await expect(page.getByRole("heading", { name: "Анна" })).toBeVisible();
    expect(actions(backend).at(-1).body).toMatchObject({
      action: "create",
      slug: "anna-nails",
      masterName: "Анна",
      masterTelegramId: 777123,
    });
    const setup = page.getByRole("list", { name: "Подключение" });
    await expect(setup).toContainText("не подключён");
    await expect(setup).toContainText("роль выдастся при первом входе");
    // Ботов ещё нет — сразу форма для токенов, ссылки для мастера пока нет.
    await expect(page.getByRole("form", { name: "Боты мастера" })).toBeVisible();
    await expect(setup).toContainText("Ссылка — после подключения бота клиента.");
    await expect(page.getByText(/\/admin\.html\?salon=anna-nails$/)).toBeVisible();

    await page.getByRole("button", { name: "Мастера", exact: true }).click();
    const row = page.getByRole("button", { name: /Анна/ });
    await expect(row).toContainText("боты не подключены");
    await expect(page.getByRole("list").first().getByRole("button")).toHaveCount(4);
  });

  test("занятый адрес — ошибка у формы, мастер не создан", async ({ owner: { page, backend } }) => {
    await page.getByRole("button", { name: "Подключить мастера" }).click();
    await page.getByLabel("Имя мастера").fill("Ещё одна");
    await page.getByLabel("Адрес").fill("beta");
    await page.getByRole("button", { name: "Создать" }).click();
    await expect(page.getByRole("alert")).toHaveText("Такой адрес уже занят другим мастером.");
    await expect(page.getByRole("heading", { name: "Новый мастер" })).toBeVisible();
    expect(backend.ownerRows).toHaveLength(3);
  });

  test("отключить → в итоги не входит; включить — как было", async ({ owner: { page, backend } }) => {
    await page.getByRole("button", { name: /Нино/ }).click();
    await page.getByRole("button", { name: "Отключить мастера" }).click();
    await expect(page.getByRole("group", { name: "Отключить мастера" })).toContainText("Данные сохранятся");
    await page.getByRole("button", { name: "Отключить", exact: true }).click();
    await expect(page.locator(".badge-off")).toHaveText("Отключён");
    expect(actions(backend).at(-1).body).toMatchObject({ action: "disable", salonId: 2 });

    await page.getByRole("button", { name: "Мастера", exact: true }).click();
    await expect(page.getByRole("button", { name: /Нино/ })).toContainText("отключён");
    // Без beta (20) — только main (118).
    await expect(page.getByRole("region", { name: "Итоги месяца" })).toContainText("118");
    await expect(page.getByRole("region", { name: "Итоги месяца" })).toContainText("1 откл.");

    await page.getByRole("button", { name: /Нино/ }).click();
    await page.getByRole("button", { name: "Включить мастера" }).click();
    await expect(page.locator(".badge-off")).toHaveCount(0);
    await expect(page.getByRole("button", { name: "Отключить мастера" })).toBeVisible();
  });

  test("удалить навсегда — только отключённого и после ввода адреса", async ({ owner: { page, backend } }) => {
    // Работающего удалить нельзя — кнопки нет.
    await page.getByRole("button", { name: /Нино/ }).click();
    await expect(page.getByRole("button", { name: /Удалить навсегда/ })).toHaveCount(0);

    await page.getByRole("button", { name: "Отключить мастера" }).click();
    await page.getByRole("button", { name: "Отключить", exact: true }).click();
    await page.getByRole("button", { name: "Удалить навсегда…" }).click();
    const form = page.getByRole("form", { name: "Удалить навсегда" });
    await expect(form).toContainText("21 клиентов");
    const purge = form.getByRole("button", { name: "Удалить навсегда" });
    await expect(purge).toBeDisabled();
    await form.getByRole("textbox").fill("bet");
    await expect(purge).toBeDisabled();
    await form.getByRole("textbox").fill("beta");
    await purge.click();

    await expect(page.getByRole("heading", { name: "Мастера", exact: true })).toBeVisible();
    await expect(page.getByRole("button", { name: /Нино/ })).toHaveCount(0);
    expect(actions(backend).at(-1).body).toMatchObject({ action: "purge", salonId: 2, slug: "beta" });
    // Боты beta остались в SALON_BOTS — консоль напоминает их убрать.
    await expect(page.getByRole("note")).toContainText("боты без мастера: «beta»");
  });

  test("основного мастера можно отключить, но не удалить", async ({ owner: { page } }) => {
    await page.getByRole("button", { name: /Владислава/ }).click();
    await page.getByRole("button", { name: "Отключить мастера" }).click();
    await page.getByRole("button", { name: "Отключить", exact: true }).click();
    await expect(page.getByText("Основного мастера удалить нельзя — только отключить.")).toBeVisible();
    await expect(page.getByRole("button", { name: /Удалить навсегда/ })).toHaveCount(0);
  });

  test("Telegram id мастера вместо ссылки — для салона без мастера", async ({ owner: { page, backend } }) => {
    await page.getByRole("button", { name: /gamma/ }).click();
    const setup = page.getByRole("list", { name: "Подключение" });
    await expect(setup).toContainText("выдайте мастеру ссылку");
    await setup.getByRole("button", { name: "Или указать Telegram id" }).click();
    await setup.getByLabel("Telegram id мастера").fill("4242");
    await setup.getByRole("button", { name: "Сохранить" }).click();
    await expect(setup).toContainText("роль выдастся при первом входе в кабинет");
    expect(actions(backend).at(-1).body).toMatchObject({ action: "set_master", salonId: 3, masterTelegramId: 4242 });
  });

  test("подключённый мастер — «Подключение» внизу: логины ботов, настройка в порядке", async ({ owner: { page } }) => {
    await page.getByRole("button", { name: /Владислава/ }).click();
    const setup = page.getByRole("list", { name: "Подключение" });
    await expect(setup).toContainText("@main_book_bot");
    await expect(setup).toContainText("@main_cab_bot");
    await expect(setup).toContainText("вебхук, кнопки меню и команды");
    await expect(setup.locator(".mark.todo")).toHaveCount(0);
    // Ботов можно заменить — форма открывается по кнопке и закрывается «Отменой».
    await setup.getByRole("button", { name: "Заменить токены ботов" }).click();
    const form = page.getByRole("form", { name: "Боты мастера" });
    await expect(form).toBeVisible();
    await form.getByRole("button", { name: "Отмена" }).click();
    await expect(form).toHaveCount(0);
  });

  test("боты по токенам: проверка, сохранение, токены стёрты с экрана", async ({ owner: { page, backend } }) => {
    const CLIENT_TOKEN = "999001:AAE-gamma-client-secret";
    const CABINET_TOKEN = "999002:AAE-gamma-cabinet-secret";
    await page.getByRole("button", { name: /gamma/ }).click();
    const form = page.getByRole("form", { name: "Боты мастера" });
    const submit = form.getByRole("button", { name: "Подключить ботов" });
    await expect(submit).toBeDisabled();
    // Поля — пароли: токен не виден на экране и в скриншоте.
    await expect(form.getByLabel("Токен бота клиента")).toHaveAttribute("type", "password");
    await form.getByLabel("Токен бота клиента").fill("не токен");
    await expect(submit).toBeDisabled();
    await form.getByLabel("Токен бота клиента").fill(` ${CLIENT_TOKEN} `);
    await form.getByLabel("Токен бота кабинета").fill(CABINET_TOKEN);
    await submit.click();

    const setup = page.getByRole("list", { name: "Подключение" });
    await expect(setup).toContainText("@gamma_book_bot");
    await expect(setup).toContainText("@gamma_cab_bot");
    await expect(setup).toContainText("вебхук, кнопки меню и команды");
    await expect(form).toHaveCount(0);
    expect(actions(backend).at(-1).body).toMatchObject({
      action: "set_bots",
      salonId: 3,
      client: CLIENT_TOKEN,
      cabinet: CABINET_TOKEN,
    });
    expect(await page.content()).not.toContain("gamma-client-secret");

    // В списке — уже не «боты не подключены».
    await page.getByRole("button", { name: "Мастера", exact: true }).click();
    await expect(page.getByRole("button", { name: /gamma/ })).not.toContainText("боты не подключены");
  });

  test("токен не принят, бот чужой — ошибка у формы, ничего не сохранено", async ({ owner: { page, backend } }) => {
    await page.getByRole("button", { name: /gamma/ }).click();
    const form = page.getByRole("form", { name: "Боты мастера" });
    await form.getByLabel("Токен бота клиента").fill("999001:bad-token");
    await form.getByRole("button", { name: "Подключить ботов" }).click();
    await expect(page.getByRole("alert")).toContainText("Telegram не принял токен бота клиента");
    await form.getByLabel("Токен бота клиента").fill("111111:AAE-main-client");
    await form.getByRole("button", { name: "Подключить ботов" }).click();
    await expect(page.getByRole("alert")).toHaveText("Этот бот уже подключён к другому мастеру — у каждого мастера свои боты.");
    expect(backend.ownerBots.gamma).toBeUndefined();
    await expect(form.getByLabel("Токен бота клиента")).toHaveValue("111111:AAE-main-client");
  });

  test("настройка в Telegram не удалась — текст ошибки и «Повторить»", async ({ owner: { page, backend } }) => {
    backend.ownerSetupFails = true;
    await page.getByRole("button", { name: /gamma/ }).click();
    await page.getByLabel("Токен бота клиента").fill("999001:AAE-gamma-client");
    await page.getByRole("button", { name: "Подключить ботов" }).click();
    const setup = page.getByRole("list", { name: "Подключение" });
    await expect(setup).toContainText("setWebhook: 400 Bad Request: bad webhook");
    await expect(setup).toContainText("тот же, что бот клиента");

    backend.ownerSetupFails = false;
    await setup.getByRole("button", { name: "Повторить" }).click();
    await expect(setup).toContainText("вебхук, кнопки меню и команды");
    expect(actions(backend).at(-1).body).toMatchObject({ action: "sync_bots", salonId: 3 });
  });

  test("ссылка для мастера: создать, переслать, заменить", async ({ owner: { page, backend } }) => {
    await page.getByRole("button", { name: /gamma/ }).click();
    await page.getByLabel("Токен бота клиента").fill("999001:AAE-gamma-client");
    await page.getByRole("button", { name: "Подключить ботов" }).click();
    const setup = page.getByRole("list", { name: "Подключение" });
    await setup.getByRole("button", { name: "Ссылка для мастера" }).click();

    const url = setup.locator(".link-url");
    await expect(url).toHaveText(/^https:\/\/t\.me\/gamma_book_bot\?start=m_[0-9a-f]{32}$/);
    await expect(setup).toContainText("ждём, когда мастер откроет ссылку");
    expect(actions(backend).at(-1).body).toMatchObject({ action: "master_link", salonId: 3 });
    const first = await url.textContent();

    // «Переслать» — окно выбора чата Telegram (вне Telegram — вкладка).
    const popup = page.waitForEvent("popup");
    await setup.getByRole("button", { name: "Переслать" }).click();
    expect((await popup).url()).toContain(encodeURIComponent(first));

    await setup.getByRole("button", { name: "Новая ссылка" }).click();
    await expect(url).not.toHaveText(first);
  });

  test("адреса мини-аппов: скопировать, открыть бота клиента и кабинета", async ({ owner: { page }, context }) => {
    await context.grantPermissions(["clipboard-read", "clipboard-write"]);
    await page.getByRole("button", { name: /Владислава/ }).click();

    // Кнопка — иконка без текста; скопировано — галочка, подсветка на самом адресе, «Скопировано» для чтеца.
    const copyCabinet = page.getByRole("button", { name: "Скопировать адрес кабинета" });
    await expect(copyCabinet).toHaveText("");
    const cabinetUrl = page.locator(".copy-text", { hasText: /\/admin\.html\?salon=main$/ });
    await copyCabinet.click();
    await expect(copyCabinet).toHaveAttribute("data-copied", "true");
    await expect(cabinetUrl).toHaveClass(/is-copied/);
    await expect(page.getByRole("status").filter({ hasText: "Скопировано" })).toHaveCount(1);
    expect(await page.evaluate(() => navigator.clipboard.readText())).toMatch(/\/admin\.html\?salon=main$/);
    await expect(copyCabinet).toHaveAttribute("data-copied", "false", { timeout: 4000 });
    await expect(cabinetUrl).not.toHaveClass(/is-copied/);

    await page.getByRole("button", { name: "Скопировать адрес мини-аппа клиента" }).click();
    const copied = await page.evaluate(() => navigator.clipboard.readText());
    expect(copied).toMatch(/\/\?salon=main$/);

    // Вне Telegram — вкладкой; у каждого мини-аппа свой бот.
    for (const [bot, url] of [
      ["main_book_bot", "https://t.me/main_book_bot"],
      ["main_cab_bot", "https://t.me/main_cab_bot"],
    ]) {
      const popup = page.waitForEvent("popup");
      await page.getByRole("button", { name: `Открыть бота @${bot}` }).click();
      expect((await popup).url()).toBe(url);
    }
  });

  test("без отдельного бота кабинета кабинет открывает бот клиента; без логина — кнопки нет", async ({
    owner: { page },
  }) => {
    // gamma: бота кабинета нет — оба адреса ведут в бот клиента.
    await page.getByRole("button", { name: /gamma/ }).click();
    await expect(page.getByRole("button", { name: /Открыть бота/ })).toHaveCount(0);
    await page.getByLabel("Токен бота клиента").fill("999001:AAE-gamma-client");
    await page.getByRole("button", { name: "Подключить ботов" }).click();
    await expect(page.getByRole("button", { name: "Открыть бота @gamma_book_bot" })).toHaveCount(2);

    // beta: боты ещё в SALON_BOTS — логина нет, открыть нечего; скопировать можно.
    await page.getByRole("button", { name: "Мастера", exact: true }).click();
    await page.getByRole("button", { name: /Нино/ }).click();
    await expect(page.getByRole("button", { name: /Открыть бота/ })).toHaveCount(0);
    await expect(page.getByRole("button", { name: "Скопировать адрес кабинета" })).toBeVisible();
  });

  test("ссылка без бота клиента — кнопки нет, подсказка", async ({ owner: { page } }) => {
    await page.getByRole("button", { name: /gamma/ }).click();
    const setup = page.getByRole("list", { name: "Подключение" });
    await expect(setup.getByRole("button", { name: "Ссылка для мастера" })).toHaveCount(0);
    await expect(setup).toContainText("Ссылка — после подключения бота клиента.");
  });

  test("боты из SALON_BOTS — «Перенести» в консоль одной кнопкой", async ({ owner: { page, backend } }) => {
    const note = page.getByRole("note").filter({ hasText: "ещё в секрете SALON_BOTS" });
    await expect(note).toContainText("«beta»");
    await note.getByRole("button", { name: "Перенести" }).click();
    await expect(note).toHaveCount(0);
    expect(actions(backend).at(-1).body).toMatchObject({ action: "import_env_bots" });
    await page.getByRole("button", { name: /Нино/ }).click();
    const setup = page.getByRole("list", { name: "Подключение" });
    await expect(setup).toContainText("@beta_book_bot");
    // Вебхук настраивали руками — консоль не знает, проверить можно «Настроить».
    await expect(setup.getByRole("button", { name: "Настроить" })).toBeVisible();
  });

  test("375px — «Новый мастер» и «Подключение» с длинными адресами без прокрутки вбок", async ({ owner: { page } }) => {
    await page.setViewportSize({ width: 375, height: 800 });
    const overflow = () => page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    await page.getByRole("button", { name: /gamma/ }).click();
    await expect(page.getByRole("list", { name: "Подключение" })).toBeVisible();
    expect(await overflow()).toBeLessThanOrEqual(0);
    // Длинная ссылка для мастера тоже переносится, а не тянет страницу вбок.
    await page.getByLabel("Токен бота клиента").fill("999001:AAE-gamma-client");
    await page.getByRole("button", { name: "Подключить ботов" }).click();
    await page.getByRole("button", { name: "Ссылка для мастера" }).click();
    await expect(page.locator(".link-url")).toBeVisible();
    expect(await overflow()).toBeLessThanOrEqual(0);
    await page.getByRole("button", { name: "Мастера", exact: true }).click();
    await page.getByRole("button", { name: "Подключить мастера" }).click();
    await expect(page.getByRole("heading", { name: "Новый мастер" })).toBeVisible();
    expect(await overflow()).toBeLessThanOrEqual(0);
  });

  test("обновление, начатое до действия, не затирает его результат", async ({ owner: { page, backend } }) => {
    await page.getByRole("button", { name: /Нино/ }).click();
    // Медленная сводка уходит до отключения и приходит после него.
    backend.ownerOverviewDelay = 1500;
    await page.evaluate(() => document.dispatchEvent(new Event("visibilitychange")));
    await expect.poll(() => backend.rpcs.filter((r) => r.name === "api/owner" && !r.body.action).length).toBe(2);
    await page.getByRole("button", { name: "Отключить мастера" }).click();
    await page.getByRole("button", { name: "Отключить", exact: true }).click();
    await expect(page.locator(".badge-off")).toHaveText("Отключён");
    // Старая сводка (ещё «включён») пришла — и не применилась.
    await page.waitForTimeout(1800);
    await expect(page.locator(".badge-off")).toHaveText("Отключён");

    // «Обновить» после действия — новый запрос, а не ожидание старого.
    backend.ownerOverviewDelay = 0;
    await page.getByRole("button", { name: "Мастера", exact: true }).click();
    const before = backend.rpcs.length;
    await page.getByRole("button", { name: "Обновить" }).click();
    await expect.poll(() => backend.rpcs.length).toBeGreaterThan(before);
    await expect(page.getByRole("button", { name: /Нино/ })).toContainText("отключён");
  });

  test("отказ сервера — текст под кнопками, состояние не меняется", async ({ owner: { page, backend } }) => {
    backend.failOwnerAction = "not_found";
    await page.getByRole("button", { name: /Нино/ }).click();
    await page.getByRole("button", { name: "Отключить мастера" }).click();
    await page.getByRole("button", { name: "Отключить", exact: true }).click();
    await expect(page.getByRole("alert")).toHaveText("Этого мастера уже нет — обновите список.");
    await expect(page.locator(".badge-off")).toHaveCount(0);
  });
});

test.describe("доступ и ошибки", () => {
  for (const [who, user] of [
    ["мастер", MASTER],
    ["клиент", CLIENT],
  ]) {
    test(`${who} — «Нет доступа», данных нет`, async ({ page, backend }) => {
      await withTelegram(page, user);
      await page.goto("/owner.html");
      await expect(page.getByRole("heading", { name: "Нет доступа" })).toBeVisible();
      await expect(page.getByText("Владислава")).toHaveCount(0);
      expect(backend.rpcs.some((r) => r.name === "api/owner")).toBe(true);
    });
  }

  test("вне Telegram — просьба открыть из бота, запроса нет", async ({ page, backend }) => {
    await page.goto("/owner.html");
    await expect(page.getByRole("heading", { name: "Откройте из Telegram" })).toBeVisible();
    expect(backend.rpcs.filter((r) => r.name === "api/owner")).toEqual([]);
  });

  test("устаревший вход — открыть заново, без «Повторить»", async ({ page, backend }) => {
    await withTelegram(page, OWNER, { initData: "e2e:expired" });
    await page.goto("/owner.html");
    await expect(page.getByRole("heading", { name: "Вход устарел" })).toBeVisible();
    await expect(page.getByRole("button", { name: "Повторить" })).toHaveCount(0);
    expect(backend.rpcs.some((r) => r.name === "api/owner")).toBe(true);
  });

  test("ошибка сервера — «Повторить» загружает снова", async ({ page, backend }) => {
    backend.failOwner = "server_error";
    await withTelegram(page, OWNER);
    await page.goto("/owner.html");
    await expect(page.getByRole("heading", { name: "Не удалось загрузить" })).toBeVisible();
    backend.failOwner = null;
    await page.getByRole("button", { name: "Повторить" }).click();
    await expect(page.getByRole("heading", { name: "Мастера", exact: true })).toBeVisible();
    await expect(page.getByRole("list").getByRole("button")).toHaveCount(3);
  });

  test("обновление не удалось — прошлые данные остаются с пометкой", async ({ owner: { page, backend } }) => {
    backend.failOwner = "server_error";
    await page.getByRole("button", { name: "Обновить" }).click();
    await expect(page.getByRole("status")).toContainText("Не удалось обновить");
    await expect(page.getByRole("list").getByRole("button")).toHaveCount(3);
    backend.failOwner = null;
    await page.getByRole("status").getByRole("button", { name: "Повторить" }).click();
    await expect(page.getByRole("status")).toHaveCount(0);
  });
});
