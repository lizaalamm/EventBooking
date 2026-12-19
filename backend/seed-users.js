import bcrypt from 'bcryptjs';
import {q,pool} from './db.js';
for (const [u,p,r] of [['admin','admin123',1],['staff','staff123',2],['customer','customer123',3]]) {
  try { await q('INSERT INTO users(username,password_hash,role_id) VALUES(:u,:h,:r)',{u,h:await bcrypt.hash(p,10),r}); console.log('Created',u); }
  catch (e) { console.log(u,'already exists'); }
}
await pool.close();
