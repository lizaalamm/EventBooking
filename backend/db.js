import 'dotenv/config';
import oracledb from 'oracledb';
oracledb.outFormat = oracledb.OUT_FORMAT_OBJECT;
export const pool = await oracledb.createPool({user:process.env.ORACLE_USER,password:process.env.ORACLE_PASSWORD,connectString:process.env.ORACLE_CONNECT});
export async function q(sql, binds = {}) {
  const c = await pool.getConnection();
  try { return await c.execute(sql, binds, {autoCommit:true}); } finally { await c.close(); }
}
export {oracledb};
