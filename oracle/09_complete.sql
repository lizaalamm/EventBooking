-- run as eventapp (after 08_roles.sql)
ALTER TABLE users ADD active NUMBER(1) DEFAULT 1 NOT NULL CHECK(active IN(0,1));
ALTER TABLE events ADD published NUMBER(1) DEFAULT 1 NOT NULL CHECK(published IN(0,1));
ALTER TABLE bookings ADD status VARCHAR2(10) DEFAULT 'ACTIVE' NOT NULL CHECK(status IN('ACTIVE','CANCELLED'));
ALTER TABLE bookings ADD ticket_code VARCHAR2(12);
ALTER TABLE bookings ADD checked_in_at DATE;
UPDATE bookings SET ticket_code=SUBSTR(RAWTOHEX(SYS_GUID()),1,12) WHERE ticket_code IS NULL;
ALTER TABLE bookings MODIFY (ticket_code DEFAULT SUBSTR(RAWTOHEX(SYS_GUID()),1,12) NOT NULL);
ALTER TABLE bookings ADD CONSTRAINT uq_ticket UNIQUE(ticket_code);
CREATE TABLE refunds(refund_id NUMBER GENERATED ALWAYS AS IDENTITY PRIMARY KEY, booking_id NUMBER NOT NULL UNIQUE REFERENCES bookings,
 amount NUMBER(10,2) NOT NULL, status VARCHAR2(10) DEFAULT 'PENDING' NOT NULL CHECK(status IN('PENDING','APPROVED','REJECTED')),
 requested_at DATE DEFAULT SYSDATE NOT NULL, decided_at DATE);
CREATE TABLE staff_permissions(user_id NUMBER NOT NULL REFERENCES users ON DELETE CASCADE,
 perm VARCHAR2(30) NOT NULL CHECK(perm IN('manage_events','manage_bookings','verify_tickets')), PRIMARY KEY(user_id,perm));
CREATE TABLE staff_event_assignments(user_id NUMBER NOT NULL REFERENCES users ON DELETE CASCADE,
 event_id NUMBER NOT NULL REFERENCES events ON DELETE CASCADE, PRIMARY KEY(user_id,event_id));
CREATE OR REPLACE VIEW v_events AS SELECT e.event_id,e.title,e.category_id,c.name category,e.venue_id,v.name venue,v.city,
 TO_CHAR(e.event_date,'YYYY-MM-DD') event_date,e.price,e.total_seats,e.seats_left,fn_seat_status(e.event_id) status,e.published
 FROM events e JOIN categories c ON c.category_id=e.category_id JOIN venues v ON v.venue_id=e.venue_id;
CREATE OR REPLACE VIEW v_booking_report AS SELECT b.booking_id,u.username,e.title,v.city,b.qty,b.qty*b.unit_price amount,b.created_at
 FROM bookings b JOIN users u ON u.user_id=b.user_id JOIN events e ON e.event_id=b.event_id JOIN venues v ON v.venue_id=e.venue_id
 WHERE b.status='ACTIVE';
CREATE OR REPLACE VIEW v_category_revenue AS SELECT c.name, NVL(SUM(b.qty*b.unit_price),0) revenue FROM categories c
 LEFT JOIN events e ON e.category_id=c.category_id LEFT JOIN bookings b ON b.event_id=e.event_id AND b.status='ACTIVE' GROUP BY c.name;
CREATE OR REPLACE PROCEDURE sp_cancel(p_booking IN NUMBER, p_user IN NUMBER, p_admin IN NUMBER) IS
 b bookings%ROWTYPE; v_date DATE;
BEGIN
 SAVEPOINT before_cancel;
 SELECT * INTO b FROM bookings WHERE booking_id=p_booking FOR UPDATE;
 IF p_admin<>1 AND b.user_id<>p_user THEN RAISE_APPLICATION_ERROR(-20007,'This is not your booking'); END IF;
 IF b.status='CANCELLED' THEN RAISE_APPLICATION_ERROR(-20006,'Booking is already cancelled'); END IF;
 IF b.checked_in_at IS NOT NULL THEN RAISE_APPLICATION_ERROR(-20008,'Ticket was already used'); END IF;
 SELECT event_date INTO v_date FROM events WHERE event_id=b.event_id FOR UPDATE;
 IF v_date<TRUNC(SYSDATE) THEN RAISE_APPLICATION_ERROR(-20009,'Event has already passed'); END IF;
 UPDATE bookings SET status='CANCELLED' WHERE booking_id=p_booking;
 UPDATE events SET seats_left=seats_left+b.qty WHERE event_id=b.event_id;
 INSERT INTO refunds(booking_id,amount) VALUES(p_booking,b.qty*b.unit_price);
 INSERT INTO audit_log(booking_id,action,details) VALUES(p_booking,'CANCELLED','qty='||b.qty);
EXCEPTION
 WHEN NO_DATA_FOUND THEN ROLLBACK TO before_cancel; RAISE_APPLICATION_ERROR(-20001,'Booking not found');
 WHEN OTHERS THEN ROLLBACK TO before_cancel; RAISE;
END;
/
-- demo staff user gets all permissions and the first 6 events
INSERT INTO staff_permissions SELECT u.user_id,p.column_value FROM users u, TABLE(sys.odcivarchar2list('manage_events','manage_bookings','verify_tickets')) p WHERE u.username='staff';
INSERT INTO staff_event_assignments SELECT u.user_id,e.event_id FROM users u JOIN (SELECT event_id FROM events ORDER BY event_id FETCH FIRST 6 ROWS ONLY) e ON 1=1 WHERE u.username='staff';
COMMIT;
