-- Additive migration: retain existing visitor IDs and the lifetime total.
CREATE TABLE IF NOT EXISTS visitor_daily_budget (
 day TEXT PRIMARY KEY,
 additions INTEGER NOT NULL DEFAULT 0
);
CREATE TRIGGER IF NOT EXISTS visitor_daily_budget_guard
BEFORE INSERT ON visitor_ids
WHEN NOT EXISTS (SELECT 1 FROM visitor_ids WHERE id=NEW.id)
 AND COALESCE((SELECT additions FROM visitor_daily_budget WHERE day=date('now')),0)>=5000
BEGIN
 SELECT RAISE(IGNORE);
END;
CREATE TRIGGER IF NOT EXISTS visitor_daily_budget_increment
AFTER INSERT ON visitor_ids
BEGIN
 INSERT INTO visitor_daily_budget(day,additions) VALUES(date('now'),1)
 ON CONFLICT(day) DO UPDATE SET additions=additions+1;
END;
