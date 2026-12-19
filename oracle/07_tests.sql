SET SERVEROUTPUT ON
-- constraint rejected (duplicate, bad FK) and trigger rejected
INSERT INTO roles VALUES(1,'admin');
INSERT INTO categories VALUES(99,'Bad',555);
UPDATE events SET event_date=SYSDATE-5 WHERE event_id=1;
-- cursor, nested block, NO_DATA_FOUND, custom error
DECLARE
 CURSOR c(p NUMBER) IS SELECT title,seats_left FROM events WHERE category_id=p;
 r c%ROWTYPE; e_none EXCEPTION; n NUMBER:=0; v VARCHAR2(80);
BEGIN
 OPEN c(3); LOOP FETCH c INTO r; EXIT WHEN c%NOTFOUND; n:=n+1; DBMS_OUTPUT.PUT_LINE(r.title||': '||r.seats_left); END LOOP; CLOSE c;
 BEGIN SELECT title INTO v FROM events WHERE event_id=-1;
 EXCEPTION WHEN NO_DATA_FOUND THEN DBMS_OUTPUT.PUT_LINE('No such event'); END;
 IF n=0 THEN RAISE e_none; END IF;
EXCEPTION WHEN e_none THEN DBMS_OUTPUT.PUT_LINE('Business error: empty category');
END;
/
-- COMMIT / SAVEPOINT / ROLLBACK
UPDATE venues SET capacity=600 WHERE venue_id=1;
SAVEPOINT s1;
UPDATE venues SET capacity=1 WHERE venue_id=1;
ROLLBACK TO s1;
COMMIT;
SELECT capacity FROM venues WHERE venue_id=1; -- 600
