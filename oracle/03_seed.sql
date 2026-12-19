INSERT INTO roles VALUES(1,'admin'); INSERT INTO roles VALUES(2,'staff');
INSERT INTO categories VALUES(1,'All Events',NULL); INSERT INTO categories VALUES(2,'Music',1);
INSERT INTO categories VALUES(3,'Tech',1); INSERT INTO categories VALUES(4,'Qawwali',2); INSERT INTO categories VALUES(5,'Workshop',3);
INSERT INTO venues VALUES(1,'Arts Council Hall','Rawalpindi',500); INSERT INTO venues VALUES(2,'Convention Centre','Islamabad',1000);
INSERT INTO venues VALUES(3,'University Auditorium','Lahore',300);
INSERT INTO events(title,category_id,venue_id,event_date,price,total_seats,seats_left)
SELECT 'Event '||LEVEL||CASE MOD(LEVEL,3) WHEN 0 THEN ' Qawwali Night' WHEN 1 THEN ' Tech Meetup' ELSE ' DB Workshop' END,
 CASE MOD(LEVEL,3) WHEN 0 THEN 4 WHEN 1 THEN 3 ELSE 5 END, MOD(LEVEL,3)+1, SYSDATE+30+LEVEL, 500+LEVEL*100, 100, 100
FROM dual CONNECT BY LEVEL<=12;
COMMIT;
