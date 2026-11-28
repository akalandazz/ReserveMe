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
