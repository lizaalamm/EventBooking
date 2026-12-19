-- calculation: 10% group discount for 5+ tickets
CREATE OR REPLACE FUNCTION fn_unit_price(p_event NUMBER, p_qty NUMBER) RETURN NUMBER IS v NUMBER;
BEGIN SELECT price INTO v FROM events WHERE event_id=p_event;
 RETURN CASE WHEN p_qty>=5 THEN ROUND(v*0.9,2) ELSE v END;
END;
/
-- classification with NULL / not-found handling
CREATE OR REPLACE FUNCTION fn_seat_status(p_event NUMBER) RETURN VARCHAR2 IS v NUMBER;
BEGIN IF p_event IS NULL THEN RETURN 'INVALID'; END IF;
 SELECT seats_left INTO v FROM events WHERE event_id=p_event;
 RETURN CASE WHEN v=0 THEN 'SOLD OUT' WHEN v<20 THEN 'FEW LEFT' ELSE 'AVAILABLE' END;
EXCEPTION WHEN NO_DATA_FOUND THEN RETURN 'NOT FOUND';
END;
/
CREATE OR REPLACE TRIGGER trg_event_date BEFORE INSERT OR UPDATE OF event_date ON events FOR EACH ROW
BEGIN IF :NEW.event_date < TRUNC(SYSDATE) THEN RAISE_APPLICATION_ERROR(-20010,'Event date cannot be in the past'); END IF; END;
/
CREATE OR REPLACE TRIGGER trg_booking_audit AFTER INSERT ON bookings FOR EACH ROW
BEGIN INSERT INTO audit_log(booking_id,action,details) VALUES(:NEW.booking_id,'BOOKED','event='||:NEW.event_id||' qty='||:NEW.qty); END;
/
-- multi-table, retry-safe transaction (caller commits)
CREATE OR REPLACE PROCEDURE sp_book(p_user IN NUMBER, p_event IN NUMBER, p_qty IN NUMBER, p_req IN VARCHAR2,
 p_id OUT NUMBER, p_status OUT VARCHAR2) IS
 v_left NUMBER; v_date DATE;
 FUNCTION replay RETURN BOOLEAN IS
 BEGIN
  FOR b IN (SELECT * FROM bookings WHERE client_request_id=p_req) LOOP
   IF b.user_id<>p_user OR b.event_id<>p_event OR b.qty<>p_qty THEN
    RAISE_APPLICATION_ERROR(-20003,'Request ID already used with different details');
   END IF;
   p_id:=b.booking_id; p_status:='REPLAY'; RETURN TRUE;
  END LOOP;
  RETURN FALSE;
 END;
BEGIN
 SAVEPOINT before_book;
 IF p_req IS NULL OR p_qty IS NULL OR p_qty NOT BETWEEN 1 AND 10 OR p_qty<>TRUNC(p_qty) THEN
  RAISE_APPLICATION_ERROR(-20004,'Request ID and a quantity of 1-10 are required'); END IF;
 SELECT seats_left,event_date INTO v_left,v_date FROM events WHERE event_id=p_event FOR UPDATE;
 IF replay THEN RETURN; END IF;
 IF v_date<TRUNC(SYSDATE) THEN RAISE_APPLICATION_ERROR(-20005,'Event has already passed'); END IF;
 IF v_left<p_qty THEN RAISE_APPLICATION_ERROR(-20002,'Not enough seats'); END IF;
 INSERT INTO bookings(user_id,event_id,qty,unit_price,client_request_id)
  VALUES(p_user,p_event,p_qty,fn_unit_price(p_event,p_qty),p_req) RETURNING booking_id INTO p_id;
 UPDATE events SET seats_left=seats_left-p_qty WHERE event_id=p_event;
 p_status:='CREATED';
EXCEPTION
 WHEN NO_DATA_FOUND THEN ROLLBACK TO before_book; RAISE_APPLICATION_ERROR(-20001,'Event not found');
 WHEN DUP_VAL_ON_INDEX THEN ROLLBACK TO before_book; IF NOT replay THEN RAISE; END IF;
 WHEN OTHERS THEN ROLLBACK TO before_book; RAISE;
END;
/
CREATE OR REPLACE PROCEDURE sp_event_summary(p_event IN NUMBER, p_sold OUT NUMBER, p_revenue OUT NUMBER) IS
BEGIN SELECT NVL(SUM(qty),0), NVL(SUM(qty*unit_price),0) INTO p_sold,p_revenue FROM bookings WHERE event_id=p_event; END;
/
