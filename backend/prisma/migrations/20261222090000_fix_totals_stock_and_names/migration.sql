-- 1. Імʼя людини не мусить бути унікальним: вхід іде за email.
DROP INDEX IF EXISTS "User_username_key";

-- 2. Сума замовлення. Поки механік не вписав фактичну вартість, рахуємо за прайсом;
--    раніше такі роботи враховувались як 0, і додавання деталі занижувало суму.
CREATE OR REPLACE FUNCTION trg_calculate_order_total()
RETURNS TRIGGER AS $$
DECLARE
    v_order_id INT;
BEGIN
    v_order_id := COALESCE(NEW."orderId", OLD."orderId");

    UPDATE "Order"
    SET
        "totalAmount" = (
            SELECT COALESCE(SUM(COALESCE(os."actualCost", s."standardPrice")), 0)
            FROM "OrderService" os
            JOIN "Service" s ON s.id = os."serviceId"
            WHERE os."orderId" = v_order_id
        ) + (
            SELECT COALESCE(SUM(op.quantity * op."unitPrice"), 0)
            FROM "OrderPart" op
            WHERE op."orderId" = v_order_id
        ),
        "totalDurationMinutes" = GREATEST(1, (
            SELECT COALESCE(SUM(COALESCE(os."actualDurationMinutes", s."durationMinutes")), 0)
            FROM "OrderService" os
            JOIN "Service" s ON s.id = os."serviceId"
            WHERE os."orderId" = v_order_id
        ))
    WHERE id = v_order_id;

    RETURN COALESCE(NEW, OLD);
END;
$$ LANGUAGE plpgsql;

-- 3. Чи списана деталь зі складу під це замовлення.
ALTER TABLE "OrderPart" ADD COLUMN "stockReserved" BOOLEAN NOT NULL DEFAULT true;

-- Старі скасовані замовлення лише позначаємо. Залишки на складі не чіпаємо:
-- їх уже могли виправити вручну.
ALTER TABLE "OrderPart" DISABLE TRIGGER USER;
UPDATE "OrderPart" op
SET "stockReserved" = false
FROM "Order" o
WHERE o.id = op."orderId" AND o.status = 'canceled';
ALTER TABLE "OrderPart" ENABLE TRIGGER USER;

-- Нестача деталей тепер зупиняє операцію (CHECK на залишок), а не ховається за GREATEST(0, ...).
CREATE OR REPLACE FUNCTION trg_sync_stock_on_order_part()
RETURNS TRIGGER AS $$
BEGIN
    IF TG_OP IN ('UPDATE', 'DELETE') AND OLD."stockReserved" THEN
        UPDATE "Part" SET "stockQuantity" = "stockQuantity" + OLD.quantity WHERE id = OLD."partId";
    END IF;

    IF TG_OP IN ('INSERT', 'UPDATE') AND NEW."stockReserved" THEN
        UPDATE "Part" SET "stockQuantity" = "stockQuantity" - NEW.quantity WHERE id = NEW."partId";
    END IF;

    RETURN COALESCE(NEW, OLD);
END;
$$ LANGUAGE plpgsql;

-- 4. Скасування повертає деталі на склад.
CREATE OR REPLACE FUNCTION trg_release_stock_on_cancel()
RETURNS TRIGGER AS $$
BEGIN
    UPDATE "OrderPart" SET "stockReserved" = false WHERE "orderId" = NEW.id AND "stockReserved";
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER trg_release_stock_on_order_cancel
AFTER UPDATE OF status ON "Order"
FOR EACH ROW
WHEN (NEW.status = 'canceled' AND OLD.status <> 'canceled')
EXECUTE FUNCTION trg_release_stock_on_cancel();

-- 5. Перерахувати відкриті замовлення, яким попередній тригер занизив суму.
--    Завершені й скасовані лишаємо як є: це вже історія.
UPDATE "Order" o
SET "totalAmount" = totals.amount
FROM (
    SELECT
        ord.id,
        (SELECT COALESCE(SUM(COALESCE(os."actualCost", s."standardPrice")), 0)
         FROM "OrderService" os JOIN "Service" s ON s.id = os."serviceId"
         WHERE os."orderId" = ord.id)
        + (SELECT COALESCE(SUM(op.quantity * op."unitPrice"), 0)
           FROM "OrderPart" op WHERE op."orderId" = ord.id) AS amount
    FROM "Order" ord
    WHERE ord.status IN ('planned', 'in_progress', 'ready_for_delivery')
) totals
WHERE totals.id = o.id AND o."totalAmount" <> totals.amount;
