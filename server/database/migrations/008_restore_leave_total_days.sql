-- Restore total_days if 007 dropped it without re-adding (fixes leave/balance 500).

ALTER TABLE leave_requests
  ADD COLUMN total_days INT GENERATED ALWAYS AS (
    CASE
      WHEN end_date IS NULL THEN NULL
      ELSE (DATEDIFF(end_date, start_date) + 1)
    END
  ) STORED;
