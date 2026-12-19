import express from 'express';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import {MongoClient,ObjectId} from 'mongodb';
import {q,pool,oracledb} from './db.js';
if (!process.env.JWT_SECRET) throw new Error('Set JWT_SECRET in .env');
const mongo = await new MongoClient(process.env.MONGO_URI).connect();
const feedback = mongo.db('eventapp').collection('feedback');
const app = express(); app.use(express.json());
const fail = (status,msg) => Object.assign(new Error(msg),{status});

app.post('/api/login', async (req,res) => {
  const {username='',password=''} = req.body;
  const u = (await q('SELECT u.user_id,u.username,u.password_hash,u.active,r.role_name FROM users u JOIN roles r ON r.role_id=u.role_id WHERE username=:n',{n:String(username)})).rows[0];
  if (!u || !await bcrypt.compare(String(password),u.PASSWORD_HASH)) throw fail(401,'Wrong username or password');
  if (!u.ACTIVE) throw fail(403,'Account disabled. Contact the admin');
  const perms = (await q('SELECT perm FROM staff_permissions WHERE user_id=:id',{id:u.USER_ID})).rows.map(r=>r.PERM);
  const user = {id:u.USER_ID,name:u.USERNAME,role:u.ROLE_NAME,perms};
  res.json({user, token:jwt.sign(user,process.env.JWT_SECRET,{expiresIn:'2h'})});
});
app.post('/api/register', async (req,res) => {
  const u = String(req.body.username||'').trim(), pw = String(req.body.password||'');
  if (!/^\w{3,30}$/.test(u) || pw.length<6) throw fail(400,'Username: 3-30 letters or numbers. Password: at least 6 characters');
  if ((await q('SELECT 1 FROM users WHERE LOWER(username)=LOWER(:u)',{u})).rows.length) throw fail(400,'That username is taken');
  await q('INSERT INTO users(username,password_hash,role_id) VALUES(:u,:h,3)',{u,h:await bcrypt.hash(pw,10)});
  res.json({message:'Account created'});
});
app.use('/api', async (req,res,next) => {
  try { req.user = jwt.verify((req.headers.authorization||'').slice(7),process.env.JWT_SECRET); }
  catch { return res.status(401).json({error:'Please log in'}); }
  const r = (await q("SELECT u.active,(SELECT role_name FROM roles WHERE role_id=u.role_id) urole,(SELECT LISTAGG(perm,',') WITHIN GROUP (ORDER BY perm) FROM staff_permissions WHERE user_id=u.user_id) perms FROM users u WHERE user_id=:id",{id:req.user.id})).rows[0];
  if (!r || !r.ACTIVE) return res.status(401).json({error:'Account disabled or removed'});
  req.user.role = r.UROLE; req.perms = (r.PERMS||'').split(',').filter(Boolean);
  next();
});
const admin = (req,res,next) => req.user.role==='admin' ? next() : res.status(403).json({error:'Admin only'});
const logs = mongo.db('eventapp').collection('activity_logs'), notes = mongo.db('eventapp').collection('notifications');
const log = (req,action,detail) => logs.insertOne({user:req.user.name,action,detail:String(detail),at:new Date()});
const notify = (userId,text) => notes.insertOne({userId,text,read:false,at:new Date()});
const need = perm => (req,res,next) => req.user.role==='admin' || (req.user.role==='staff' && req.perms.includes(perm)) ? next() : res.status(403).json({error:'You do not have permission for this'});
async function mine(req,eventId){
  if (req.user.role==='admin') return;
  if (!(await q('SELECT 1 FROM staff_event_assignments WHERE user_id=:u AND event_id=:e',{u:req.user.id,e:eventId})).rows.length) throw fail(403,'This event is not assigned to you');
}
const crew = (req,res,next) => req.user.role!=='customer' ? next() : res.status(403).json({error:'Staff or admin only'});

app.get('/api/lookups', async (req,res) => res.json({
  categories:(await q('SELECT category_id id,name FROM categories ORDER BY 1')).rows,
  venues:(await q('SELECT venue_id id,name FROM venues ORDER BY 1')).rows}));
app.get('/api/events', async (req,res) => {
  const b = {s:`%${String(req.query.search||'').toLowerCase()}%`}; let extra = '';
  if (req.user.role==='customer') extra = ' AND published=1';
  if (req.user.role==='staff') { extra = ' AND event_id IN (SELECT event_id FROM staff_event_assignments WHERE user_id=:uid)'; b.uid = req.user.id; }
  res.json((await q("SELECT * FROM v_events WHERE LOWER(title||' '||city||' '||category) LIKE :s"+extra+' ORDER BY event_date',b)).rows);
});
function eventBinds(b) {
  const x = {title:String(b.title||'').trim(), cat:+b.category_id, venue:+b.venue_id, d:String(b.event_date||''), price:+b.price, seats:+b.total_seats};
  if (!x.title || !x.cat || !x.venue || !/^\d{4}-\d\d-\d\d$/.test(x.d) || !(x.price>=0) || !(Number.isInteger(x.seats) && x.seats>0))
    throw fail(400,'Fill all fields with valid values');
  return x;
}
app.post('/api/events', need('manage_events'), async (req,res) => {
  const b = {...eventBinds(req.body), pub:req.user.role==='admin'?1:0, id:{dir:oracledb.BIND_OUT,type:oracledb.NUMBER}};
  const r = await q("INSERT INTO events(title,category_id,venue_id,event_date,price,total_seats,seats_left,published) VALUES(:title,:cat,:venue,TO_DATE(:d,'YYYY-MM-DD'),:price,:seats,:seats,:pub) RETURNING event_id INTO :id",b);
  if (req.user.role==='staff') await q('INSERT INTO staff_event_assignments(user_id,event_id) VALUES(:u,:e)',{u:req.user.id,e:r.outBinds.id[0]});
  await log(req,'EVENT_CREATED',b.title);
  res.json({message:req.user.role==='admin'?'Event added':'Event saved. Customers see it after admin approval'});
});
app.put('/api/events/:id', need('manage_events'), async (req,res) => {
  await mine(req,+req.params.id);
  const r = await q("UPDATE events SET title=:title,category_id=:cat,venue_id=:venue,event_date=TO_DATE(:d,'YYYY-MM-DD'),price=:price,seats_left=seats_left+(:seats-total_seats),total_seats=:seats WHERE event_id=:id",
    {...eventBinds(req.body), id:+req.params.id});
  if (!r.rowsAffected) throw fail(404,'Event not found');
  res.json({message:'Event updated'});
});
app.delete('/api/events/:id', admin, async (req,res) => {
  const r = await q('DELETE FROM events WHERE event_id=:id',{id:+req.params.id});
  if (!r.rowsAffected) throw fail(404,'Event not found');
  res.json({message:'Event deleted'});
});
app.post('/api/bookings', async (req,res) => {
  const {event_id,qty,client_request_id} = req.body;
  const r = await q('BEGIN sp_book(:u,:e,:n,:r,:id,:st); END;', {
    u:req.user.id, e:+event_id, n:+qty, r:String(client_request_id||''),
    id:{dir:oracledb.BIND_OUT,type:oracledb.NUMBER}, st:{dir:oracledb.BIND_OUT,type:oracledb.STRING,maxSize:10}});
  const {id,st} = r.outBinds;
  if (st==='CREATED') await notify(req.user.id,`Booking #${id} confirmed`);
  res.json({message: st==='REPLAY' ? `Already saved as booking #${id}. Nothing changed.` : `Booking #${id} created`});
});
app.get('/api/report', async (req,res) => res.json((await q(
  'SELECT booking_id,username,title,qty,amount,SUM(amount) OVER(ORDER BY booking_id) running_total FROM v_booking_report WHERE :a=1 OR username=:u ORDER BY booking_id',{a:req.user.role==='admin'?1:0,u:req.user.name})).rows));
app.get('/api/feedback/:id', async (req,res) => res.json(await feedback.find({eventId:+req.params.id}).sort({createdAt:-1}).limit(20).toArray()));
app.post('/api/feedback/:id', async (req,res) => {
  const rating=+req.body.rating, comment=String(req.body.comment||'').trim();
  if (!comment || comment.length>300 || !Number.isInteger(rating) || rating<1 || rating>5) throw fail(400,'Rating 1-5 and a comment (max 300) required');
  await feedback.insertOne({eventId:+req.params.id,user:req.user.name,rating,comment,createdAt:new Date()});
  res.json({message:'Feedback saved'});
});
// planner checklist (MongoDB)
const tasks = mongo.db('eventapp').collection('tasks');
const oid = id => { if (!ObjectId.isValid(id)) throw fail(400,'Invalid task'); return new ObjectId(id); };
app.get('/api/tasks/:eventId', async (req,res) => res.json(await tasks.find({eventId:+req.params.eventId}).toArray()));
app.post('/api/tasks/:eventId', async (req,res) => {
  const title = String(req.body.title||'').trim();
  if (!title || title.length>120) throw fail(400,'Enter a task (max 120 characters)');
  await tasks.insertOne({eventId:+req.params.eventId,title,done:false,by:req.user.name});
  res.json({message:'Task added'});
});
app.put('/api/tasks/:id', async (req,res) => { await tasks.updateOne({_id:oid(req.params.id)},{$set:{done:!!req.body.done}}); res.json({}); });
app.delete('/api/tasks/:id', async (req,res) => { await tasks.deleteOne({_id:oid(req.params.id)}); res.json({message:'Task removed'}); });
// admin panel
app.get('/api/admin', admin, async (req,res) => res.json({
  categories:(await q('SELECT name,revenue FROM v_category_revenue WHERE revenue>0 ORDER BY revenue DESC')).rows,
  top:(await q('SELECT city,title,sold,RANK() OVER(PARTITION BY city ORDER BY sold DESC) city_rank FROM (SELECT city,title,total_seats-seats_left sold FROM v_events) ORDER BY city,city_rank')).rows,
  users:(await q('SELECT u.user_id,u.username,r.role_name FROM users u JOIN roles r ON r.role_id=u.role_id ORDER BY u.user_id')).rows}));
app.put('/api/users/:id/role', admin, async (req,res) => {
  if (+req.params.id===req.user.id) throw fail(400,'You cannot change your own role');
  await q('UPDATE users SET role_id=:r WHERE user_id=:id',{r:({admin:1,staff:2,customer:3})[req.body.role]||3,id:+req.params.id});
  res.json({message:'Role updated. It applies at their next login'});
});
app.post('/api/venues', admin, async (req,res) => {
  const name=String(req.body.name||'').trim(), city=String(req.body.city||'').trim(), cap=+req.body.capacity;
  if (!name || !city || !(Number.isInteger(cap) && cap>0)) throw fail(400,'Enter venue name, city and capacity');
  await q('INSERT INTO venues SELECT NVL(MAX(venue_id),0)+1,:name,:city,:cap FROM venues',{name,city,cap});
  res.json({message:'Venue added'});
});
// roles, refunds, check-in, notifications
const PERMS = ['manage_events','manage_bookings','verify_tickets'], ROLEIDS = {admin:1,staff:2,customer:3};
const BK = "SELECT b.booking_id,u.username,e.title,TO_CHAR(e.event_date,'YYYY-MM-DD') event_date,b.qty,b.qty*b.unit_price amount,b.status,b.ticket_code,CASE WHEN b.checked_in_at IS NULL THEN 0 ELSE 1 END checked_in,r.status refund_status FROM bookings b JOIN users u ON u.user_id=b.user_id JOIN events e ON e.event_id=b.event_id LEFT JOIN refunds r ON r.booking_id=b.booking_id";
app.get('/api/stats', async (req,res) => {
  const r = req.user.role, id = req.user.id;
  const sql = r==='admin' ? `SELECT (SELECT COUNT(*) FROM users WHERE role_id=3) customers,(SELECT COUNT(*) FROM users WHERE role_id=2) staff,(SELECT COUNT(*) FROM events) events,(SELECT COUNT(*) FROM events WHERE event_date>=TRUNC(SYSDATE)) upcoming,(SELECT COUNT(*) FROM events WHERE event_date<TRUNC(SYSDATE)) completed,(SELECT COUNT(*) FROM bookings WHERE status='ACTIVE') bookings,(SELECT NVL(SUM(qty),0) FROM bookings WHERE status='ACTIVE') tickets_sold,(SELECT NVL(SUM(qty*unit_price),0) FROM bookings WHERE status='ACTIVE') revenue,(SELECT COUNT(*) FROM refunds WHERE status='PENDING') pending_refunds,(SELECT COUNT(*) FROM bookings WHERE checked_in_at IS NOT NULL) checked_in FROM dual`
  : r==='staff' ? `SELECT (SELECT COUNT(*) FROM staff_event_assignments WHERE user_id=:id) assigned_events,(SELECT COUNT(*) FROM bookings b JOIN staff_event_assignments a ON a.event_id=b.event_id AND a.user_id=:id WHERE b.status='ACTIVE') bookings,(SELECT COUNT(*) FROM bookings b JOIN staff_event_assignments a ON a.event_id=b.event_id AND a.user_id=:id WHERE b.checked_in_at IS NOT NULL) checked_in FROM dual`
  : `SELECT (SELECT COUNT(*) FROM events WHERE published=1 AND event_date>=TRUNC(SYSDATE)) upcoming_events,(SELECT COUNT(*) FROM bookings WHERE user_id=:id AND status='ACTIVE') active_tickets,(SELECT COUNT(*) FROM bookings WHERE user_id=:id AND status='CANCELLED') cancelled,(SELECT NVL(SUM(qty*unit_price),0) FROM bookings WHERE user_id=:id AND status='ACTIVE') total_spent FROM dual`;
  res.json((await q(sql, r==='admin'?{}:{id})).rows[0]);
});
app.put('/api/events/:id/publish', admin, async (req,res) => {
  await q('UPDATE events SET published=:p WHERE event_id=:id',{p:req.body.published?1:0,id:+req.params.id});
  await log(req,'EVENT_PUBLISH','#'+req.params.id+' '+(req.body.published?'published':'unpublished'));
  res.json({message:req.body.published?'Event published':'Event hidden from customers'});
});
app.get('/api/my-bookings', async (req,res) => res.json((await q(BK+' WHERE b.user_id=:u ORDER BY b.booking_id DESC',{u:req.user.id})).rows));
app.get('/api/bookings', need('manage_bookings'), async (req,res) => {
  const staff = req.user.role==='staff';
  res.json((await q(BK+(staff?' WHERE b.event_id IN (SELECT event_id FROM staff_event_assignments WHERE user_id=:u)':'')+' ORDER BY b.booking_id DESC',staff?{u:req.user.id}:{})).rows);
});
app.post('/api/bookings/:id/cancel', async (req,res) => {
  await q('BEGIN sp_cancel(:b,:u,:a); END;',{b:+req.params.id,u:req.user.id,a:req.user.role==='admin'?1:0});
  await log(req,'BOOKING_CANCELLED','#'+req.params.id);
  res.json({message:'Booking cancelled. A refund request was sent for admin approval'});
});
app.post('/api/checkin', need('verify_tickets'), async (req,res) => {
  const t = (await q('SELECT booking_id,event_id,status,qty FROM bookings WHERE ticket_code=:c',{c:String(req.body.code||'').trim()})).rows[0];
  if (!t) throw fail(400,'Invalid ticket code');
  await mine(req,t.EVENT_ID);
  if (t.STATUS!=='ACTIVE') throw fail(400,'This ticket was cancelled');
  if (!(await q('UPDATE bookings SET checked_in_at=SYSDATE WHERE booking_id=:b AND checked_in_at IS NULL',{b:t.BOOKING_ID})).rowsAffected) throw fail(400,'Duplicate ticket: already checked in');
  await log(req,'CHECK_IN','booking #'+t.BOOKING_ID);
  res.json({message:`Valid ticket. Admit ${t.QTY} person(s)`});
});
app.get('/api/refunds', admin, async (req,res) => res.json((await q('SELECT r.refund_id,r.booking_id,u.username,e.title,r.amount,r.status FROM refunds r JOIN bookings b ON b.booking_id=r.booking_id JOIN users u ON u.user_id=b.user_id JOIN events e ON e.event_id=b.event_id ORDER BY r.refund_id DESC')).rows));
app.put('/api/refunds/:id', admin, async (req,res) => {
  const ok = req.body.decision==='APPROVED', id = +req.params.id;
  if (!(await q("UPDATE refunds SET status=:s,decided_at=SYSDATE WHERE refund_id=:id AND status='PENDING'",{s:ok?'APPROVED':'REJECTED',id})).rowsAffected) throw fail(400,'Refund already decided');
  const o = (await q('SELECT b.user_id FROM refunds r JOIN bookings b ON b.booking_id=r.booking_id WHERE r.refund_id=:id',{id})).rows[0];
  await notify(o.USER_ID,`Your refund was ${ok?'approved':'rejected'}`); await log(req,'REFUND_'+(ok?'APPROVED':'REJECTED'),'#'+id);
  res.json({message:'Refund '+(ok?'approved':'rejected')});
});
app.get('/api/users', admin, async (req,res) => res.json((await q("SELECT u.user_id,u.username,r.role_name,u.active,(SELECT LISTAGG(perm,',') WITHIN GROUP (ORDER BY perm) FROM staff_permissions p WHERE p.user_id=u.user_id) perms,(SELECT LISTAGG(event_id,',') WITHIN GROUP (ORDER BY event_id) FROM staff_event_assignments a WHERE a.user_id=u.user_id) events FROM users u JOIN roles r ON r.role_id=u.role_id ORDER BY u.user_id")).rows));
app.post('/api/users', admin, async (req,res) => {
  const u = String(req.body.username||'').trim(), pw = String(req.body.password||'');
  if (!/^\w{3,30}$/.test(u) || pw.length<6 || !ROLEIDS[req.body.role]) throw fail(400,'Username 3-30 letters or numbers, password 6+, and a valid role');
  if ((await q('SELECT 1 FROM users WHERE LOWER(username)=LOWER(:u)',{u})).rows.length) throw fail(400,'That username is taken');
  await q('INSERT INTO users(username,password_hash,role_id) VALUES(:u,:h,:r)',{u,h:await bcrypt.hash(pw,10),r:ROLEIDS[req.body.role]});
  await log(req,'USER_CREATED',u+' as '+req.body.role); res.json({message:'User created'});
});
app.put('/api/users/:id/active', admin, async (req,res) => {
  if (+req.params.id===req.user.id) throw fail(400,'You cannot deactivate yourself');
  await q('UPDATE users SET active=:a WHERE user_id=:id',{a:req.body.active?1:0,id:+req.params.id});
  await log(req,'USER_ACTIVE','#'+req.params.id+' '+req.body.active); res.json({message:req.body.active?'User activated':'User deactivated'});
});
app.put('/api/users/:id/perms', admin, async (req,res) => {
  const id = +req.params.id, list = (req.body.perms||[]).filter(p=>PERMS.includes(p));
  await q('DELETE FROM staff_permissions WHERE user_id=:id',{id});
  for (const p of list) await q('INSERT INTO staff_permissions(user_id,perm) VALUES(:id,:p)',{id,p});
  await log(req,'PERMISSIONS','#'+id+': '+list.join(',')); res.json({message:'Permissions saved'});
});
app.post('/api/users/:id/assign', admin, async (req,res) => {
  const b = {u:+req.params.id,e:+req.body.event_id};
  await q('INSERT INTO staff_event_assignments(user_id,event_id) SELECT :u,:e FROM dual WHERE NOT EXISTS (SELECT 1 FROM staff_event_assignments WHERE user_id=:u AND event_id=:e)',b);
  await log(req,'ASSIGNED','event #'+b.e+' to user #'+b.u); res.json({message:'Event assigned'});
});
app.delete('/api/users/:id/assign/:eid', admin, async (req,res) => {
  await q('DELETE FROM staff_event_assignments WHERE user_id=:u AND event_id=:e',{u:+req.params.id,e:+req.params.eid}); res.json({message:'Assignment removed'});
});
app.get('/api/activity', crew, async (req,res) => res.json(await logs.find(req.user.role==='admin'?{}:{user:req.user.name}).sort({at:-1}).limit(50).toArray()));
app.get('/api/notifications', async (req,res) => res.json(await notes.find({userId:req.user.id}).sort({at:-1}).limit(30).toArray()));
app.put('/api/notifications/read', async (req,res) => { await notes.updateMany({userId:req.user.id},{$set:{read:true}}); res.json({message:'Marked as read'}); });
app.put('/api/me/password', async (req,res) => {
  const nw = String(req.body.new||''), u = (await q('SELECT password_hash FROM users WHERE user_id=:id',{id:req.user.id})).rows[0];
  if (!await bcrypt.compare(String(req.body.old||''),u.PASSWORD_HASH)) throw fail(400,'Current password is wrong');
  if (nw.length<6) throw fail(400,'New password needs at least 6 characters');
  await q('UPDATE users SET password_hash=:h WHERE user_id=:id',{h:await bcrypt.hash(nw,10),id:req.user.id}); res.json({message:'Password changed'});
});
app.use((e,req,res,next) => {
  const business = /ORA-200\d\d: ([^\n]+)/.exec(e.message);
  const known = {1:'That name already exists',2290:'Value breaks a database rule (check seat numbers)',2291:'Invalid category or venue',2292:'Event has bookings and cannot be deleted'};
  const msg = e.status ? e.message : business?.[1] || known[e.errorNum];
  if (!msg) console.error(e);
  res.status(e.status || (msg?400:500)).json({error:msg||'Server error'});
});
app.listen(process.env.PORT||4000,()=>console.log('API running'));
