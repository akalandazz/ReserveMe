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
    await expect(setup).toContainText("нет в SALON_BOTS");
    await expect(setup).toContainText("выдастся при первом входе мастера в кабинет");
    await expect(page.getByText("npm run add-master")).toBeVisible();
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
    await expect(page.getByRole("note")).toContainText("«beta»");
  });

  test("основного мастера можно отключить, но не удалить", async ({ owner: { page } }) => {
    await page.getByRole("button", { name: /Владислава/ }).click();
    await page.getByRole("button", { name: "Отключить мастера" }).click();
    await page.getByRole("button", { name: "Отключить", exact: true }).click();
    await expect(page.getByText("Основного мастера удалить нельзя — только отключить.")).toBeVisible();
    await expect(page.getByRole("button", { name: /Удалить навсегда/ })).toHaveCount(0);
  });

  test("Telegram id мастера для салона без мастера", async ({ owner: { page, backend } }) => {
    await page.getByRole("button", { name: /gamma/ }).click();
    const setup = page.getByRole("list", { name: "Подключение" });
    await expect(setup).toContainText("Telegram id мастера не указан");
    await setup.getByRole("button", { name: "Указать Telegram id" }).click();
    await setup.getByLabel("Telegram id мастера").fill("4242");
    await setup.getByRole("button", { name: "Сохранить" }).click();
    await expect(setup).toContainText("выдастся при первом входе мастера в кабинет");
    expect(actions(backend).at(-1).body).toMatchObject({ action: "set_master", salonId: 3, masterTelegramId: 4242 });
  });

  test("подключённый мастер — «Подключение» внизу, всё отмечено", async ({ owner: { page } }) => {
    await page.getByRole("button", { name: /Владислава/ }).click();
    const setup = page.getByRole("list", { name: "Подключение" });
    await expect(setup).toContainText("есть в SALON_BOTS");
    await expect(setup).toContainText("отдельный бот");
    await expect(setup.locator(".mark.todo")).toHaveCount(0);
  });

  test("375px — «Новый мастер» и «Подключение» с длинными адресами без прокрутки вбок", async ({ owner: { page } }) => {
    await page.setViewportSize({ width: 375, height: 800 });
    const overflow = () => page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    await page.getByRole("button", { name: /gamma/ }).click();
    await expect(page.getByRole("list", { name: "Подключение" })).toBeVisible();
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
