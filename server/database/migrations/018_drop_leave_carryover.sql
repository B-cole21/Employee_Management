-- 018: Drop leave carryover table (balance feature removed)
DROP TABLE IF EXISTS leave_carryover;

DELETE FROM admin_settings WHERE setting_key IN ('leave_carryover_max_paid', 'leave_carryover_max_sick');
