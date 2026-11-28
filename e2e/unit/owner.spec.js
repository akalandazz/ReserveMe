import { expect, test } from "@playwright/test";
import { OWNER_MONTHS, delta, monthKeys, ownerReport } from "../../supabase/functions/_shared/owner.js";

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
});
