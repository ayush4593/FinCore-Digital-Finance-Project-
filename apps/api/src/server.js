require('dotenv').config();
const express = require('express');
const cors = require('cors');
const helmet = require('helmet');
const rateLimit = require('express-rate-limit');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const { v4: uuid } = require('uuid');
const { z } = require('zod');
const { pool, initDb } = require('./db');
const app = express();
const PORT = process.env.API_PORT || 4000;
const JWT_SECRET = process.env.JWT_SECRET || 'local-development-secret-change-before-deploy';
app.use(helmet()); app.use(cors({ origin: true })); app.use(express.json({ limit: '100kb' }));
app.use('/api/', rateLimit({ windowMs: 60_000, limit: 120 }));
const asyncRoute = fn => (req,res,next) => Promise.resolve(fn(req,res,next)).catch(next);
function auth(req,res,next) {
  const token = (req.headers.authorization || '').replace(/^Bearer /,'');
  try { if (!token) throw new Error(); req.user = jwt.verify(token, JWT_SECRET); next(); }
  catch { res.status(401).json({ error:{ code:'UNAUTHORIZED', message:'Please sign in.' } }); }
}
const audit = (userId, action, entityId, metadata={}) => pool.query('INSERT INTO audit_logs(id,user_id,action,entity_id,metadata) VALUES($1,$2,$3,$4,$5)',[uuid(),userId,action,entityId,metadata]);
app.get('/health', (req,res)=>res.json({status:'ok',service:'fincore-api'}));
app.post('/api/v1/auth/register', asyncRoute(async(req,res)=>{
  const data=z.object({name:z.string().min(2).max(80),email:z.string().email(),password:z.string().min(8).max(100)}).parse(req.body);
  const id=uuid(), hash=await bcrypt.hash(data.password,12); const client=await pool.connect();
  try { await client.query('BEGIN'); await client.query('INSERT INTO users(id,name,email,password_hash) VALUES($1,$2,$3,$4)',[id,data.name,data.email.toLowerCase(),hash]);
    const wallet=uuid(); await client.query('INSERT INTO wallets(id,user_id) VALUES($1,$2)',[wallet,id]);
    const treasury='00000000-0000-4000-8000-000000000002', welcomeTransfer=uuid();
    await client.query(`INSERT INTO transfers(id,from_wallet,to_wallet,amount,currency,status,idempotency_key,description) VALUES($1,$2,$3,10000,'INR','completed',$4,'Simulated welcome funds')`,[welcomeTransfer,treasury,wallet,`welcome:${id}`]);
    await client.query(`INSERT INTO ledger_entries(id,transfer_id,wallet_id,entry_type,amount,currency) VALUES($1,$2,$3,'debit',10000,'INR'),($4,$2,$5,'credit',10000,'INR')`,[uuid(),welcomeTransfer,treasury,uuid(),wallet]);
    await client.query(`INSERT INTO audit_logs(id,user_id,action,entity_id) VALUES($1,$2,'wallet.welcome_funded',$3)`,[uuid(),id,welcomeTransfer]);
    await client.query('COMMIT');
    const token=jwt.sign({id,email:data.email.toLowerCase(),role:'customer'},JWT_SECRET,{expiresIn:'8h'}); res.status(201).json({token,user:{id,name:data.name,email:data.email,role:'customer'},walletId:wallet});
  } catch(e){await client.query('ROLLBACK'); if(e.code==='23505') return res.status(409).json({error:{code:'EMAIL_EXISTS',message:'An account with this email already exists.'}}); throw e;} finally{client.release();}
}));
app.post('/api/v1/auth/login', asyncRoute(async(req,res)=>{
  const d=z.object({email:z.string().email(),password:z.string().min(1)}).parse(req.body);
  const r=await pool.query('SELECT * FROM users WHERE email=$1',[d.email.toLowerCase()]); const u=r.rows[0];
  if(!u || !(await bcrypt.compare(d.password,u.password_hash))) return res.status(401).json({error:{code:'INVALID_CREDENTIALS',message:'Email or password is incorrect.'}});
  res.json({token:jwt.sign({id:u.id,email:u.email,role:u.role},JWT_SECRET,{expiresIn:'8h'}),user:{id:u.id,name:u.name,email:u.email,role:u.role}});
}));
app.get('/api/v1/me',auth,asyncRoute(async(req,res)=>{const r=await pool.query('SELECT id,name,email,role,created_at FROM users WHERE id=$1',[req.user.id]);res.json(r.rows[0]);}));
app.get('/api/v1/wallets',auth,asyncRoute(async(req,res)=>{
 const r=await pool.query(`SELECT w.id,w.currency,(w.opening_balance + COALESCE(SUM(CASE WHEN l.entry_type='credit' THEN l.amount ELSE -l.amount END),0))::numeric(18,2) AS balance FROM wallets w LEFT JOIN ledger_entries l ON l.wallet_id=w.id WHERE w.user_id=$1 GROUP BY w.id`,[req.user.id]);res.json(r.rows);
}));
app.get('/api/v1/beneficiaries',auth,asyncRoute(async(req,res)=>{const r=await pool.query('SELECT id,name,account_ref,created_at FROM beneficiaries WHERE user_id=$1 ORDER BY created_at DESC',[req.user.id]);res.json(r.rows);}));
app.post('/api/v1/beneficiaries',auth,asyncRoute(async(req,res)=>{const d=z.object({name:z.string().min(2).max(80),accountRef:z.string().min(4).max(40)}).parse(req.body);const id=uuid();await pool.query('INSERT INTO beneficiaries(id,user_id,name,account_ref) VALUES($1,$2,$3,$4)',[id,req.user.id,d.name,d.accountRef]);await audit(req.user.id,'beneficiary.created',id);res.status(201).json({id,...d});}));
app.get('/api/v1/transfers',auth,asyncRoute(async(req,res)=>{const r=await pool.query(`SELECT t.*, fw.user_id AS sender_id, tw.user_id AS receiver_id FROM transfers t JOIN wallets fw ON fw.id=t.from_wallet JOIN wallets tw ON tw.id=t.to_wallet WHERE fw.user_id=$1 OR tw.user_id=$1 ORDER BY t.created_at DESC LIMIT 100`,[req.user.id]);res.json(r.rows);}));
app.post('/api/v1/transfers',auth,asyncRoute(async(req,res)=>{
 const d=z.object({toWalletId:z.string().uuid(),amount:z.coerce.number().positive().max(10000000),description:z.string().max(160).optional()}).parse(req.body);
 const key=req.header('Idempotency-Key'); if(!key || key.length<8 || key.length>100) return res.status(400).json({error:{code:'IDEMPOTENCY_KEY_REQUIRED',message:'Provide an Idempotency-Key header (8-100 characters).'}});
 const prior=await pool.query('SELECT * FROM transfers WHERE idempotency_key=$1',[key]); if(prior.rows[0]) return res.json(prior.rows[0]);
 const amount=Math.round(d.amount*100)/100; if(!Number.isFinite(amount)) return res.status(400).json({error:{code:'INVALID_AMOUNT',message:'Invalid amount.'}});
 const client=await pool.connect();
 try { await client.query('BEGIN');
  const own=await client.query('SELECT id,currency FROM wallets WHERE user_id=$1 ORDER BY created_at LIMIT 1 FOR UPDATE',[req.user.id]);
  if(!own.rows[0]) {await client.query('ROLLBACK');return res.status(404).json({error:{code:'WALLET_NOT_FOUND',message:'Your wallet was not found.'}});}
  const from=own.rows[0], toR=await client.query('SELECT id,currency FROM wallets WHERE id=$1 FOR UPDATE',[d.toWalletId]);
  if(!toR.rows[0]) {await client.query('ROLLBACK');return res.status(404).json({error:{code:'RECIPIENT_NOT_FOUND',message:'Recipient wallet was not found.'}});}
  const to=toR.rows[0]; if(from.id===to.id || from.currency!==to.currency){await client.query('ROLLBACK');return res.status(400).json({error:{code:'INVALID_RECIPIENT',message:'Choose a different wallet with matching currency.'}});}
  const bal=await client.query(`SELECT (w.opening_balance + COALESCE((SELECT SUM(CASE WHEN entry_type='credit' THEN amount ELSE -amount END) FROM ledger_entries WHERE wallet_id=w.id),0)) AS balance FROM wallets w WHERE w.id=$1`,[from.id]);
  if(Number(bal.rows[0].balance)<amount){await client.query('ROLLBACK');return res.status(409).json({error:{code:'INSUFFICIENT_FUNDS',message:'Your simulated wallet has insufficient funds.'}});}
  const id=uuid(); await client.query('INSERT INTO transfers(id,from_wallet,to_wallet,amount,currency,status,idempotency_key,description) VALUES($1,$2,$3,$4,$5,$6,$7,$8)',[id,from.id,to.id,amount,from.currency,'completed',key,d.description||'']);
  await client.query('INSERT INTO ledger_entries(id,transfer_id,wallet_id,entry_type,amount,currency) VALUES($1,$2,$3,$4,$5,$6),($7,$2,$8,$9,$5,$6)',[uuid(),id,from.id,'debit',amount,from.currency,uuid(),to.id,'credit']);
  await client.query('INSERT INTO audit_logs(id,user_id,action,entity_id) VALUES($1,$2,$3,$4)',[uuid(),req.user.id,'transfer.completed',id]); await client.query('COMMIT');res.status(201).json({id,fromWalletId:from.id,toWalletId:to.id,amount,currency:from.currency,status:'completed',description:d.description||''});
 } catch(e){await client.query('ROLLBACK');if(e.code==='23505') {const p=await pool.query('SELECT * FROM transfers WHERE idempotency_key=$1',[key]);return res.json(p.rows[0]);}throw e;} finally{client.release();}
}));
app.get('/api/v1/transactions',auth,asyncRoute(async(req,res)=>{const r=await pool.query(`SELECT l.id,l.transfer_id,l.wallet_id,l.entry_type,l.amount,l.currency,l.created_at,t.description FROM ledger_entries l JOIN wallets w ON w.id=l.wallet_id JOIN transfers t ON t.id=l.transfer_id WHERE w.user_id=$1 ORDER BY l.created_at DESC LIMIT 100`,[req.user.id]);res.json(r.rows);}));
app.post('/api/v1/disputes',auth,asyncRoute(async(req,res)=>{const d=z.object({transferId:z.string().uuid(),reason:z.string().min(10).max(500)}).parse(req.body);const own=await pool.query('SELECT 1 FROM transfers t JOIN wallets w ON w.id=t.from_wallet OR w.id=t.to_wallet WHERE t.id=$1 AND w.user_id=$2',[d.transferId,req.user.id]);if(!own.rowCount)return res.status(404).json({error:{code:'TRANSFER_NOT_FOUND',message:'Transfer not found for this account.'}});const id=uuid();await pool.query('INSERT INTO disputes(id,transfer_id,user_id,reason) VALUES($1,$2,$3,$4)',[id,d.transferId,req.user.id,d.reason]);await audit(req.user.id,'dispute.created',id);res.status(201).json({id,status:'open'});}));
app.get('/api/v1/disputes',auth,asyncRoute(async(req,res)=>{const r=await pool.query('SELECT id,transfer_id,reason,status,created_at FROM disputes WHERE user_id=$1 ORDER BY created_at DESC',[req.user.id]);res.json(r.rows);}));
app.get('/api/v1/statements',auth,asyncRoute(async(req,res)=>{const r=await pool.query(`SELECT t.id,t.amount,t.currency,t.status,t.description,t.created_at,l.entry_type FROM transfers t JOIN ledger_entries l ON l.transfer_id=t.id JOIN wallets w ON w.id=l.wallet_id WHERE w.user_id=$1 ORDER BY t.created_at DESC`,[req.user.id]);res.json({generatedAt:new Date().toISOString(),items:r.rows});}));
app.get('/api/v1/operations/summary',auth,asyncRoute(async(req,res)=>{if(!['operations','admin'].includes(req.user.role))return res.status(403).json({error:{code:'FORBIDDEN',message:'Operations role required.'}});const [t,d,u]=await Promise.all([pool.query('SELECT count(*)::int AS total,COALESCE(sum(amount),0)::numeric(18,2) AS volume FROM transfers'),pool.query("SELECT count(*)::int AS open FROM disputes WHERE status='open'"),pool.query('SELECT count(*)::int AS total FROM users')]);res.json({transfers:t.rows[0],disputes:d.rows[0],customers:u.rows[0]});}));
app.post('/api/v1/operations/seed-demo',auth,asyncRoute(async(req,res)=>{if(req.user.role!=='admin')return res.status(403).json({error:{code:'FORBIDDEN',message:'Admin role required.'}});const demo=await pool.query("SELECT id FROM users WHERE email='demo.receiver@fincore.local'");if(demo.rows[0])return res.json({message:'Demo receiver already exists.'});const id=uuid(),wallet=uuid(),hash=await bcrypt.hash('DemoPass123!',12);await pool.query('INSERT INTO users(id,name,email,password_hash) VALUES($1,$2,$3,$4)',[id,'Demo Receiver','demo.receiver@fincore.local',hash]);await pool.query('INSERT INTO wallets(id,user_id) VALUES($1,$2)',[wallet,id]);res.status(201).json({walletId:wallet,credentials:'demo.receiver@fincore.local / DemoPass123!'});}));
app.use((err,req,res,next)=>{if(err instanceof z.ZodError)return res.status(400).json({error:{code:'VALIDATION_ERROR',message:'Please check the submitted fields.',details:err.issues.map(x=>({field:x.path.join('.'),message:x.message}))}});console.error({message:err.message,requestId:req.headers['x-request-id']});res.status(500).json({error:{code:'INTERNAL_ERROR',message:'An unexpected error occurred.'}});});
async function start(){await initDb();app.listen(PORT,()=>console.log(`FinCore API listening on ${PORT}`));}
if(require.main===module)start().catch(e=>{console.error(e);process.exit(1)});
module.exports={app};

