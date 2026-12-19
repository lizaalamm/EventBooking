CREATE OR REPLACE VIEW v_events AS SELECT e.event_id,e.title,e.category_id,c.name category,e.venue_id,v.name venue,v.city,
 TO_CHAR(e.event_date,'YYYY-MM-DD') event_date,e.price,e.total_seats,e.seats_left,fn_seat_status(e.event_id) status
 FROM events e JOIN categories c ON c.category_id=e.category_id JOIN venues v ON v.venue_id=e.venue_id;
CREATE OR REPLACE VIEW v_booking_report AS SELECT b.booking_id,u.username,e.title,v.city,b.qty,b.qty*b.unit_price amount,b.created_at
 FROM bookings b JOIN users u ON u.user_id=b.user_id JOIN events e ON e.event_id=b.event_id JOIN venues v ON v.venue_id=e.venue_id;
CREATE OR REPLACE VIEW v_category_revenue AS SELECT c.name, NVL(SUM(b.qty*b.unit_price),0) revenue FROM categories c
 LEFT JOIN events e ON e.category_id=c.category_id LEFT JOIN bookings b ON b.event_id=e.event_id GROUP BY c.name;
-- 5 queries
SELECT * FROM v_booking_report ORDER BY created_at DESC;
SELECT title,price FROM events WHERE price>(SELECT AVG(price) FROM events);
SELECT title FROM events e WHERE NOT EXISTS(SELECT 1 FROM bookings b WHERE b.event_id=e.event_id);
SELECT city,COUNT(*) FROM venues v JOIN events e ON e.venue_id=v.venue_id GROUP BY city HAVING COUNT(*)>2;
SELECT username,SUM(amount) FROM v_booking_report GROUP BY username HAVING SUM(amount)>1000;
-- recursive (hierarchical) category tree
SELECT LPAD(' ',2*(LEVEL-1))||name tree, LEVEL FROM categories START WITH parent_id IS NULL CONNECT BY PRIOR category_id=parent_id;
