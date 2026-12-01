import { expect, test } from "@playwright/test";
import {
  OWNER_MONTHS,
  delta,
  monthKeys,
  ownerActionError,
  ownerReport,
  parseAppUrl,
  parseOwnerAction,
} from "../../supabase/functions/_shared/owner.js";

// Консоль владельцев (supabase/functions/_shared/owner.js): отчёт из строк
// owner_overview(). Кто владелец (public.owners) — e2e/integration/owner.spec.js.

test("monthKeys: 12 месяцев через границу года", () => {
  const keys = monthKeys("2026-02-14");
  expect(keys).toHaveLength(OWNER_MONTHS);
  expect(keys[0]).toBe("2025-03");
  expect(keys.at(-2)).toBe("2026-01");
  expect(keys.at(-1)).toBe("2026-02");
  expect(monthKeys("2026-01-31", 2)).toEqual(["2025-12", "2026-01"]);
});

test("delta: проценты целым, без прошлого месяца — null", () => {
  expect(delta(15, 10)).toBe(50);
  expect(delta(5, 10)).toBe(-50);
  expect(delta(1, 3)).toBe(-67);
  expect(delta(7, 0)).toBeNull();
});

const NOW = { day: "2026-11-28", min: 600 };

const row = (fields) => ({
  salon_id: 1,
  slug: "main",
  created_at: "2026-01-10T09:00:00+00:00",
  master_name: "Владислава",
  master_username: "vseees",
  masters: [{ username: "vseees", first_name: "Владислава", last_name: "", last_login_at: "2026-11-27T08:00:00+00:00" }],
  client_count: 40,
  last_booking_at: "2026-11-27T10:00:00+00:00",
  months: [],
  ...fields,
});

test.describe("ownerReport", () => {
  test("пустые месяцы — нулями, записи без отмен, изменение к прошлому месяцу", () => {
    const rep = ownerReport({
      now: NOW,
      rows: [
        row({
          months: [
            { month: "2026-10", total: 10, confirmed: 8, visits: 8, cancelled_client: 1, cancelled_master: 1, from_client: 9, from_master: 1 },
            { month: "2026-11", total: 14, pending: 2, confirmed: 10, visits: 6, cancelled_client: 2, from_client: 12, from_master: 2 },
            // вне окна — не в счёт
            { month: "2024-01", total: 99 },
          ],
        }),
      ],
    });
    expect(rep.now).toEqual(NOW);
    expect(rep.months).toHaveLength(12);
    expect(rep.months.at(-1)).toBe("2026-11");

    const [s] = rep.salons;
    expect(s).toMatchObject({
      id: 1,
      slug: "main",
      name: "Владислава",
      username: "vseees",
      clientCount: 40,
      thisMonth: 12,
      lastMonth: 8,
      delta: 50,
      yearTotal: 20,
    });
    expect(s.months).toHaveLength(12);
    expect(s.months[0]).toEqual({
      month: "2025-12",
      total: 0,
      pending: 0,
      confirmed: 0,
      visits: 0,
      cancelledClient: 0,
      cancelledMaster: 0,
      fromClient: 0,
      fromMaster: 0,
      cancelled: 0,
      bookings: 0,
    });
    expect(s.months.at(-1)).toMatchObject({ total: 14, pending: 2, cancelled: 2, bookings: 12, fromClient: 12 });
    expect(s.masters).toEqual([{ username: "vseees", name: "Владислава", lastLoginAt: "2026-11-27T08:00:00+00:00" }]);
  });

  test("итоги по всем салонам", () => {
    const rep = ownerReport({
      now: NOW,
      rows: [
        row({ months: [{ month: "2026-11", total: 5 }, { month: "2026-10", total: 4 }] }),
        row({
          salon_id: 2,
          slug: "beta",
          master_name: "",
          masters: [],
          months: [{ month: "2026-10", total: 6, cancelled_master: 2 }],
        }),
      ],
    });
    expect(rep.totals).toMatchObject({ salons: 2, masters: 1, active: 1, thisMonth: 5, lastMonth: 8, delta: -38 });
    expect(rep.totals.byMonth.at(-1)).toEqual({ month: "2026-11", bookings: 5 });
    // Без имени мастера — slug; без мастеров — пустой список.
    expect(rep.salons[1]).toMatchObject({ name: "beta", masters: [], thisMonth: 0, delta: -100 });
  });

  test("мусор в строках не роняет отчёт", () => {
    const rep = ownerReport({
      now: NOW,
      rows: [{ salon_id: 3, slug: "x", months: [{ month: "2026-11", total: "7", visits: -3 }, null], masters: [null] }],
    });
    expect(rep.salons[0]).toMatchObject({ name: "x", thisMonth: 7, clientCount: 0, lastBookingAt: null });
    expect(rep.salons[0].months.at(-1).visits).toBe(0);
    expect(rep.salons[0].masters).toEqual([{ username: "", name: "", lastLoginAt: null }]);
    expect(ownerReport({ now: NOW, rows: null }).totals).toMatchObject({ salons: 0, thisMonth: 0, delta: null });
  });

  test("отключённый салон — в списке, но не в итогах", () => {
    const rep = ownerReport({
      now: NOW,
      rows: [
        row({ months: [{ month: "2026-11", total: 5 }] }),
        row({ salon_id: 2, slug: "off", disabled_at: "2026-11-20T10:00:00+00:00", months: [{ month: "2026-11", total: 9 }] }),
      ],
    });
    expect(rep.salons).toHaveLength(2);
    expect(rep.salons[1]).toMatchObject({ disabledAt: "2026-11-20T10:00:00+00:00", thisMonth: 9 });
    expect(rep.salons[0].disabledAt).toBeNull();
    expect(rep.totals).toMatchObject({ salons: 1, disabled: 1, masters: 1, active: 1, thisMonth: 5 });
  });

  test("боты — только да/нет; записи SALON_BOTS без салона — orphanBots", () => {
    const flags = { main: { client: true, cabinet: false, webhook: true, token: "123:SECRET" } };
    const rep = ownerReport({
      now: NOW,
      rows: [row({ master_expected: true, master_joined: false }), row({ salon_id: 2, slug: "beta" })],
      bots: (slug) => flags[slug],
      botSlugs: ["main", "zeta", "alpha", "zeta"],
    });
    const none = { clientUsername: "", cabinetUsername: "", setupOk: null, setupError: "" };
    expect(rep.salons[0].bots).toEqual({ client: true, cabinet: false, webhook: true, source: "env", ...none });
    expect(rep.salons[1].bots).toEqual({ client: false, cabinet: false, webhook: false, source: null, ...none });
    expect(rep.salons[0]).toMatchObject({ masterExpected: true, masterJoined: false, masterLink: null });
    expect(rep.orphanBots).toEqual(["alpha", "zeta"]);
    // main — ещё из SALON_BOTS: консоль предложит перенести.
    expect(rep.envSalons).toEqual(["main"]);
    expect(JSON.stringify(rep)).not.toContain("SECRET");
    // Без ботов в аргументах — всё «нет», без orphanBots.
    expect(ownerReport({ now: NOW, rows: [row({})] }).orphanBots).toEqual([]);
  });

  test("боты в Vault — логины и итог настройки; ссылка для мастера по id салона", () => {
    const rep = ownerReport({
      now: NOW,
      rows: [row({}), row({ salon_id: 2, slug: "beta" })],
      bots: (slug, id) =>
        id === 2
          ? {
              client: true,
              cabinet: true,
              webhook: true,
              source: "vault",
              clientUsername: "beta_book_bot",
              cabinetUsername: "beta_cab_bot",
              setupOk: false,
              setupError: "setWebhook: 400 Bad Request",
            }
          : undefined,
      links: (id) => (id === 2 ? { url: "https://t.me/beta_book_bot?start=m_abc", expiresAt: "2026-12-05T10:00:00Z" } : undefined),
    });
    expect(rep.salons[1].bots).toEqual({
      client: true,
      cabinet: true,
      webhook: true,
      source: "vault",
      clientUsername: "beta_book_bot",
      cabinetUsername: "beta_cab_bot",
      setupOk: false,
      setupError: "setWebhook: 400 Bad Request",
    });
    expect(rep.salons[1].masterLink).toEqual({ url: "https://t.me/beta_book_bot?start=m_abc", expiresAt: "2026-12-05T10:00:00Z" });
    expect(rep.salons[0].masterLink).toBeNull();
    expect(rep.envSalons).toEqual([]);
  });
});

test.describe("parseOwnerAction", () => {
  test("без action — сводка", () => {
    expect(parseOwnerAction({ initData: "x" })).toEqual({ ok: true, action: "overview" });
    expect(parseOwnerAction(null)).toEqual({ ok: true, action: "overview" });
  });

  test("create: slug, имя, необязательный Telegram id", () => {
    expect(parseOwnerAction({ action: "create", slug: " anna ", masterName: " Анна ", masterTelegramId: "123" })).toEqual({
      ok: true,
      action: "create",
      slug: "anna",
      masterName: "Анна",
      masterTelegramId: 123,
    });
    expect(parseOwnerAction({ action: "create", slug: "anna", masterName: "Анна" }).masterTelegramId).toBeNull();
    expect(parseOwnerAction({ action: "create", slug: "Anna", masterName: "Анна" })).toEqual({ ok: false, field: "slug" });
    expect(parseOwnerAction({ action: "create", slug: "a", masterName: "Анна" }).field).toBe("slug");
    expect(parseOwnerAction({ action: "create", slug: "anna", masterName: " " }).field).toBe("masterName");
    expect(parseOwnerAction({ action: "create", slug: "anna", masterName: "x".repeat(41) }).field).toBe("masterName");
    for (const bad of [-1, 0, 1.5, "12a", {}]) {
      expect(parseOwnerAction({ action: "create", slug: "anna", masterName: "Анна", masterTelegramId: bad }).field).toBe(
        "masterTelegramId"
      );
    }
  });

  test("disable / enable / set_master / purge — нужен id салона", () => {
    expect(parseOwnerAction({ action: "disable", salonId: 2 })).toEqual({ ok: true, action: "disable", salonId: 2 });
    expect(parseOwnerAction({ action: "enable", salonId: "3" })).toEqual({ ok: true, action: "enable", salonId: 3 });
    for (const bad of [undefined, 0, -2, 40000, "x", 1.5]) {
      expect(parseOwnerAction({ action: "disable", salonId: bad })).toEqual({ ok: false, field: "salonId" });
    }
    expect(parseOwnerAction({ action: "set_master", salonId: 2, masterTelegramId: null })).toEqual({
      ok: true,
      action: "set_master",
      salonId: 2,
      masterTelegramId: null,
    });
    expect(parseOwnerAction({ action: "purge", salonId: 2, slug: "beta" })).toEqual({
      ok: true,
      action: "purge",
      salonId: 2,
      slug: "beta",
    });
    expect(parseOwnerAction({ action: "purge", salonId: 2 }).field).toBe("slug");
    expect(parseOwnerAction({ action: "drop_table" })).toEqual({ ok: false, field: "action" });
  });

  test("set_bots: токен клиента обязателен, кабинета — нет; в ошибке только имя поля", () => {
    const client = "123456789:AAE-client_token";
    const cabinet = "987654321:AAE-cabinet_token";
    expect(parseOwnerAction({ action: "set_bots", salonId: 2, client: ` ${client} `, cabinet })).toEqual({
      ok: true,
      action: "set_bots",
      salonId: 2,
      client,
      cabinet,
      appUrl: "",
    });
    // Без кабинета и «кабинет = клиент» — кабинет открывает бот клиента.
    expect(parseOwnerAction({ action: "set_bots", salonId: 2, client }).cabinet).toBe("");
    expect(parseOwnerAction({ action: "set_bots", salonId: 2, client, cabinet: client }).cabinet).toBe("");
    for (const bad of ["", "abc", "123", ":abc", "12 3:abc", 42]) {
      expect(parseOwnerAction({ action: "set_bots", salonId: 2, client: bad })).toEqual({ ok: false, field: "client" });
    }
    expect(parseOwnerAction({ action: "set_bots", salonId: 2, client, cabinet: "nope" })).toEqual({
      ok: false,
      field: "cabinet",
    });
    expect(parseOwnerAction({ action: "set_bots", client }).field).toBe("salonId");
  });

  test("sync_bots / master_link — id салона; import_env_bots — без полей", () => {
    expect(parseOwnerAction({ action: "sync_bots", salonId: 4 })).toEqual({
      ok: true,
      action: "sync_bots",
      salonId: 4,
      appUrl: "",
    });
    expect(parseOwnerAction({ action: "master_link", salonId: "4" })).toEqual({
      ok: true,
      action: "master_link",
      salonId: 4,
    });
    expect(parseOwnerAction({ action: "master_link" }).field).toBe("salonId");
    expect(parseOwnerAction({ action: "import_env_bots" })).toEqual({ ok: true, action: "import_env_bots" });
  });

  test("appUrl консоли: каталог по https, без ?query/#hash; иначе — ошибка поля", () => {
    const client = "123456789:AAE-client_token";
    expect(parseOwnerAction({ action: "sync_bots", salonId: 4, appUrl: "https://app.example/" }).appUrl).toBe(
      "https://app.example/"
    );
    // owner.html и ?query → каталог.
    expect(parseAppUrl("https://app.example/sub/owner.html?x=1#tgWebAppData=abc")).toBe("https://app.example/sub/");
    expect(parseAppUrl("https://app.example")).toBe("https://app.example/");
    expect(parseAppUrl(undefined)).toBe("");
    for (const bad of ["http://app.example/", "javascript:alert(1)", "https://u:p@app.example/", "не адрес", 42]) {
      expect(parseAppUrl(bad)).toBeNull();
      expect(parseOwnerAction({ action: "set_bots", salonId: 2, client, appUrl: bad })).toEqual({
        ok: false,
        field: "appUrl",
      });
    }
    expect(parseAppUrl(`https://app.example/${"x".repeat(300)}/`)).toBeNull();
  });

  test("коды базы → ответ маршрута", () => {
    expect(ownerActionError("23505")).toEqual({ status: 409, error: "slug_taken" });
    expect(ownerActionError("55000")).toEqual({ status: 409, error: "not_disabled" });
    expect(ownerActionError("22000")).toEqual({ status: 400, error: "slug_mismatch" });
    expect(ownerActionError("22023")).toEqual({ status: 400, error: "bad_request" });
    expect(ownerActionError("P0002")).toEqual({ status: 404, error: "not_found" });
    expect(ownerActionError("42501")).toEqual({ status: 403, error: "protected" });
    expect(ownerActionError("XX000")).toEqual({ status: 500, error: "server_error" });
  });
});
