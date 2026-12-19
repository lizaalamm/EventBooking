EXPLAIN PLAN FOR SELECT * FROM bookings WHERE event_id=1; -- BEFORE
SELECT * FROM TABLE(DBMS_XPLAN.DISPLAY);
CREATE INDEX idx_book_event ON bookings(event_id,created_at); -- per-event sales lookups, supports FK
CREATE INDEX idx_event_cat_date ON events(category_id,event_date); -- category/date browsing
EXPLAIN PLAN FOR SELECT * FROM bookings WHERE event_id=1; -- AFTER
SELECT * FROM TABLE(DBMS_XPLAN.DISPLAY);
