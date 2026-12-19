Online Event Booking System (IT433)
Project Overview

An online event booking system developed for the IT433 project using Oracle Database, MongoDB, Node.js, and a frontend application.

1. Connect Oracle Database
Install Oracle XE 21c (service XEPDB1) and SQL Developer. For Oracle 23ai Free, use FREEPDB1.
Connect as SYSTEM (host: localhost, port: 1521, service: XEPDB1) and run oracle/00_user.sql.
Connect as eventapp / event123.
Run SQL scripts 01 to 05 in order (press F5).
Run scripts 06 and 07 step by step for screenshots.
2. Connect MongoDB

Install MongoDB Community Server and mongosh.

Run:

bash
mongosh mongodb://localhost:27017/eventapp mongodb/commands.js


MongoDB Compass connection:

text
mongodb://localhost:27017

3. Run the Application

Install Node.js 20 or later.

Backend Setup
bash
cd backend
npm install


Copy .env.example to .env and configure:

ORACLE_PASSWORD
JWT_SECRET

Run:

bash
npm run users
npm start

Frontend Setup

Open another terminal:

bash
cd frontend
npm install
npm run dev


Open the application:

text
http://localhost:5173

Demo Login Credentials
Role	Username	Password
Admin	admin	admin123
Staff	staff	staff123

Note: These credentials are for demonstration purposes only.

The backend connects to both databases using .env. The browser communicates only with the API.

4. Database Backup and Restore

Run these commands in Command Prompt:

Export
bash
expdp system@localhost:1521/XEPDB1 schemas=eventapp directory=DATA_PUMP_DIR dumpfile=eventapp.dmp

Import
bash
impdp system@localhost:1521/XEPDB1 directory=DATA_PUMP_DIR dumpfile=eventapp.dmp remap_schema=eventapp:eventrestore


Compare row counts in eventapp and eventrestore after restoring.

5. Oracle APEX
Visit apex.oracle.com.
Create a free workspace.
Open SQL Workshop.
Run the CREATE TABLE statements for categories, venues, and events, including seed data.
Open App Builder.
Select Create App.
Create an Interactive Report based on the EVENTS table.
Take screenshots and export the application.
6. Entity Relationship Diagram (ERD)

Paste the following code into Mermaid Live Editor:

mermaid
erDiagram
    ROLES ||--o{ USERS : has
    CATEGORIES ||--o{ CATEGORIES : parent
    CATEGORIES ||--o{ EVENTS : groups
    VENUES ||--o{ EVENTS : hosts
    USERS ||--o{ BOOKINGS : makes
    EVENTS ||--o{ BOOKINGS : has
    BOOKINGS ||--o{ AUDIT_LOG : records

Third Normal Form (3NF)

Every non-key column depends only on its table key. Venue, category, and role information are stored once to reduce duplication.

unit_price stores the price at booking time, while totals are calculated.

7. High Availability (HA) / RAC Design

Architecture:

text
Web/API
   |
SCAN Listener
   |
   +---- RAC Node 1
   |
   +---- RAC Node 2
          |
      Shared Storage
          |
     Data Guard Redo
          |
      Standby Site

Assumptions
RPO: 5 minutes or less.
RTO: 15 minutes or less.
8. Test Matrix
ID	Input	Expected Result
T01	Duplicate role / bad parent ID	Rejected
T02	Past event date	ORA-20010
T03	Book 2 seats	Booking created, seats reduced by 2, audit row created
T04	Book more than available seats	Rejected, no change
T05	05_analytics.sql	4 reports
T06	Admin add/edit/delete	Saved in Oracle
T07	commands.js and feedback page	CRUD works
T08	06, 07, expdp/impdp	Plans, rollback, restore
T09	New request ID	Created
T10	Same ID and details	Same booking, no change
T11	Same ID, new quantity	Rejected
T12	Staff adds event via API	403 Forbidden
T13	Quantity 0	Rejected
9. Technologies Used
Oracle Database
MongoDB
Node.js
Express.js
JavaScript
HTML and CSS
Oracle APEX
Git and GitHub
