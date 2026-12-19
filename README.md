<<<<<<< HEAD
# Online Event Booking (IT433)
## Connect Oracle
1. Install Oracle XE 21c (service XEPDB1) and SQL Developer. For 23ai Free use FREEPDB1.
2. Connect as SYSTEM (host localhost, port 1521, service XEPDB1) and run oracle/00_user.sql.
3. Connect as eventapp / event123 and run 01 to 05 in order (F5). Run 06 and 07 step by step for screenshots.
## Connect MongoDB
Install MongoDB Community Server + mongosh, then: `mongosh mongodb://localhost:27017/eventapp mongodb/commands.js`
(Compass: connect to mongodb://localhost:27017.)
## Run
Install Node 20+.
    cd backend ; npm install ; copy .env.example to .env and fill ORACLE_PASSWORD, JWT_SECRET
    npm run users      (once)
    npm start
    cd ../frontend ; npm install ; npm run dev     -> http://localhost:5173
Logins: admin/admin123, staff/staff123 (demo only).
The backend connects to both databases using .env; the browser only calls /api.
## Backup and restore (command prompt)
    expdp system@localhost:1521/XEPDB1 schemas=eventapp directory=DATA_PUMP_DIR dumpfile=eventapp.dmp
    impdp system@localhost:1521/XEPDB1 directory=DATA_PUMP_DIR dumpfile=eventapp.dmp remap_schema=eventapp:eventrestore
Then compare row counts in eventapp and eventrestore.
## APEX
apex.oracle.com (free workspace) > SQL Workshop: run the roles..events CREATE TABLE statements for categories, venues and events (plus seed) > App Builder > Create App > Interactive Report on EVENTS. Screenshot and export it.
## ERD (paste into mermaid.live)
    erDiagram
    ROLES ||--o{ USERS : has
    CATEGORIES ||--o{ CATEGORIES : parent
    CATEGORIES ||--o{ EVENTS : groups
    VENUES ||--o{ EVENTS : hosts
    USERS ||--o{ BOOKINGS : makes
    EVENTS ||--o{ BOOKINGS : has
    BOOKINGS ||--o{ AUDIT_LOG : records
3NF: every non-key column depends only on its table key; venue, category and role facts are stored once. unit_price is the price at booking time; totals are calculated.
## HA / RAC design (draw as one page)
    Web/API -> SCAN listener -> RAC node 1 + node 2 (shared storage) --Data Guard redo--> Standby site
Assumptions: RPO <= 5 min, RTO <= 15 min.
## Test matrix (fill Actual and Pass/Fail)
| ID | Input | Expected |
|T01|Duplicate role / bad parent id|Rejected|
|T02|Past event date|ORA-20010|
|T03|Book 2 seats|Booking, seats -2, audit row|
|T04|Book more than seats left|Rejected, no change|
|T05|05_analytics.sql|4 reports|
|T06|Admin add/edit/delete|Saved in Oracle|
|T07|commands.js and feedback page|CRUD works|
|T08|06, 07, expdp/impdp|Plans, rollback, restore|
|T09|New request ID|Created|
|T10|Same ID and details|Same booking, no change|
|T11|Same ID, new quantity|Rejected|
|T12|Staff adds event via API|403|
|T13|Quantity 0|Rejected|
=======
# EeventBooking
DBMA Project
>>>>>>> 1a6c83c5ace6055a2ac859d08b7eee76d8b85813
