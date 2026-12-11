require('dotenv').config();
const express=require('express'), http=require('http'), path=require('path'), fs=require('fs'), crypto=require('crypto'), multer=require('multer');
const {Server}=require('socket.io');
const app=express(), server=http.createServer(app), io=new Server(server,{maxHttpBufferSize:2e6});
const PORT=Number(process.env.PORT||3000), DATA=path.join(__dirname,'data'), UP=path.join(__dirname,'uploads'), DBFILE=path.join(DATA,'rooms.json');
const creatorSessions=new Map();
const notifyCreator=(type,data={})=>io.to('creator:monitor').emit('creator:update',{type,data,at:new Date().toISOString()});
function creatorAuth(req,res,next){const token=(req.headers.authorization||'').replace(/^Bearer\s+/i,'');if(!token||!creatorSessions.has(token))return res.status(401).json({error:'Creator sign-in required.'});req.creator=true;next();}
fs.mkdirSync(DATA,{recursive:true});fs.mkdirSync(UP,{recursive:true});
let db={rooms:[]};try{db=JSON.parse(fs.readFileSync(DBFILE,'utf8'));}catch{}
const save=()=>fs.writeFileSync(DBFILE,JSON.stringify(db,null,2));
const id=()=>crypto.randomUUID(), hash=s=>crypto.createHash('sha256').update(s).digest('hex');
const adjectives=['Wiggly','Sleepy','Spicy','Turbo','Goofy','Pickle','Bouncy','Sneaky','Cosmic','Dramatic','Noodle','Chaotic'];
const nouns=['Potato','Penguin','Muffin','Ninja','Duck','Pancake','Goblin','Banana','Koala','Wizard','Toast','Llama'];
const nick=()=>adjectives[crypto.randomInt(adjectives.length)]+nouns[crypto.randomInt(nouns.length)]+crypto.randomInt(10,99);
const code=()=>crypto.randomBytes(3).toString('hex').toUpperCase();
app.use(express.json({limit:'1mb'}));app.use(express.static(path.join(__dirname,'public')));app.use('/uploads',express.static(UP));
function getMember(room,token){return room?.members.find(m=>!m.removed&&m.tokenHash===hash(token||''));}
function roomAuth(req,res,next){const room=db.rooms.find(r=>r.code===String(req.params.code||req.body.roomCode||'').toUpperCase());if(!room)return res.status(404).json({error:'Room not found. Check the code.'});const token=req.headers['x-room-token']||req.body.token;const member=getMember(room,token);if(!member)return res.status(401).json({error:'Your room session expired. Join again.'});req.room=room;req.member=member;next();}
const admin=(req,res,next)=>req.member.role==='owner'?next():res.status(403).json({error:'Only the room creator can do that.'});
const audit=(room,actor,action,target,detail='')=>{room.audit=room.audit||[];room.audit.unshift({id:id(),actorId:actor.id,actor:actor.username,action,target,detail,at:new Date().toISOString()});room.audit=room.audit.slice(0,500);};
const cleanRoom=r=>({code:r.code,name:r.name,createdAt:r.createdAt,members:r.members.filter(m=>!m.removed).map(m=>({id:m.id,username:m.username,avatar:m.avatar,role:m.role,online:!!m.online,color:m.color||'violet'})),messages:r.messages.slice(-250)});
app.post('/api/rooms',(req,res)=>{let name=String(req.body.name||'').trim().slice(0,40)||'The Wobble Room';let c;do{c=code()}while(db.rooms.some(r=>r.code===c));const ownerToken=crypto.randomBytes(32).toString('hex');const member={id:id(),username:String(req.body.username||'WobbleBoss').trim().slice(0,24)||'WobbleBoss',avatar:'👑',color:['violet','pink','lime','blue','orange'][crypto.randomInt(5)],role:'owner',tokenHash:hash(ownerToken),online:true,removed:false};const room={code:c,name,createdAt:new Date().toISOString(),members:[member],messages:[],audit:[]};audit(room,member,'created_room',c,`Created ${name}`);db.rooms.push(room);save();notifyCreator('room-created',{room:room.code,name:room.name,creator:member.username});res.json({room:cleanRoom(room),token:ownerToken,memberId:member.id});});
app.post('/api/rooms/:code/join',(req,res)=>{const room=db.rooms.find(r=>r.code===req.params.code.toUpperCase());if(!room)return res.status(404).json({error:'Room code not found.'});const token=crypto.randomBytes(32).toString('hex');let username=String(req.body.username||'').trim().replace(/\s+/g,' ').slice(0,24)||nick();if(room.members.some(m=>!m.removed&&m.username.toLowerCase()===username.toLowerCase()))username=nick();const m={id:id(),username,avatar:['🤪','🐸','🍕','🦆','🛸','🐙','🐼','🍄','🦄','👾','🐙','🍉'][crypto.randomInt(12)],color:['violet','pink','lime','blue','orange'][crypto.randomInt(5)],role:'member',tokenHash:hash(token),online:true,removed:false};room.members.push(m);audit(room,m,'joined_room',m.id,`${m.username} joined`);save();io.to(room.code).emit('room:changed',cleanRoom(room));notifyCreator('member-joined',{room:room.code,roomName:room.name,username:m.username});res.json({room:cleanRoom(room),token,memberId:m.id});});
app.get('/api/rooms/:code',roomAuth,(req,res)=>res.json({room:cleanRoom(req.room),member:{id:req.member.id,username:req.member.username,avatar:req.member.avatar,role:req.member.role}}));
app.post('/api/rooms/:code/messages',roomAuth,(req,res)=>{const body=String(req.body.body||'').trim().slice(0,4000);const attachment=req.body.attachment||null;if(!body&&!attachment)return res.status(400).json({error:'Type a message first.'});const m={id:id(),userId:req.member.id,username:req.member.username,avatar:req.member.avatar,color:req.member.color||'violet',body,attachment,createdAt:new Date().toISOString(),editedAt:null,pinned:false,reactions:{}};req.room.messages.push(m);req.room.messages=req.room.messages.slice(-1000);save();io.to(req.room.code).emit('message:new',m);notifyCreator('message-new',{room:req.room.code,roomName:req.room.name,message:m});res.json({message:m});});
app.patch('/api/rooms/:code/messages/:mid',roomAuth,(req,res)=>{const m=req.room.messages.find(x=>x.id===req.params.mid);if(!m)return res.status(404).json({error:'Message not found.'});if(req.member.role!=='owner')return res.status(403).json({error:'Only the room admin can edit messages.'});const body=String(req.body.body||'').trim().slice(0,4000);if(!body)return res.status(400).json({error:'Message cannot be empty.'});m.body=body;m.editedAt=new Date().toISOString();m.editedByOwner=req.member.role==='owner'&&m.userId!==req.member.id;audit(req.room,req.member,'edited_message',m.id,m.editedByOwner?'Admin edited another member message':'Message edited');save();io.to(req.room.code).emit('message:updated',m);notifyCreator('message-updated',{room:req.room.code,roomName:req.room.name,message:m});res.json({message:m});});
app.delete('/api/rooms/:code/messages/:mid',roomAuth,(req,res)=>{const i=req.room.messages.findIndex(x=>x.id===req.params.mid);if(i<0)return res.status(404).json({error:'Message not found.'});if(req.member.role!=='owner')return res.status(403).json({error:'Only the room admin can delete messages.'});const removed=req.room.messages[i];removed.originalBody=removed.originalBody??removed.body;removed.deletedAt=new Date().toISOString();removed.deletedBy=req.member.username;removed.body='This message was deleted by an admin.';removed.attachment=null;removed.editedAt=removed.deletedAt;audit(req.room,req.member,'deleted_message',removed.id,`Archived deleted message by ${removed.username}`);save();io.to(req.room.code).emit('message:updated',removed);notifyCreator('message-deleted',{room:req.room.code,roomName:req.room.name,message:removed});res.json({ok:true});});
app.patch('/api/rooms/:code/members/:mid',roomAuth,admin,(req,res)=>{const m=req.room.members.find(x=>x.id===req.params.mid&&x.role!=='owner'&&!x.removed);if(!m)return res.status(404).json({error:'Member not found.'});if(req.body.username){const n=String(req.body.username).trim().replace(/\s+/g,' ').slice(0,24);if(n.length<2)return res.status(400).json({error:'Name needs at least 2 characters.'});const old=m.username;m.username=n;req.room.messages.filter(x=>x.userId===m.id).forEach(x=>x.username=n);audit(req.room,req.member,'renamed_member',m.id,`${old} → ${n}`);}save();io.to(req.room.code).emit('room:changed',cleanRoom(req.room));io.to(req.room.code).emit('messages:refresh',cleanRoom(req.room).messages);res.json({room:cleanRoom(req.room)});});
app.delete('/api/rooms/:code/members/:mid',roomAuth,admin,(req,res)=>{const m=req.room.members.find(x=>x.id===req.params.mid&&x.role!=='owner'&&!x.removed);if(!m)return res.status(404).json({error:'Member not found.'});m.removed=true;audit(req.room,req.member,'removed_member',m.id,`Removed ${m.username}`);save();io.to(req.room.code).emit('room:changed',cleanRoom(req.room));io.to(req.room.code).emit('messages:refresh',cleanRoom(req.room).messages);res.json({ok:true});});
app.patch('/api/rooms/:code/settings',roomAuth,admin,(req,res)=>{const old=req.room.name;req.room.name=String(req.body.name||req.room.name).trim().slice(0,40)||req.room.name;audit(req.room,req.member,'renamed_room',req.room.code,`${old} → ${req.room.name}`);save();io.to(req.room.code).emit('room:changed',cleanRoom(req.room));res.json({room:cleanRoom(req.room)});});
app.get('/api/rooms/:code/admin',roomAuth,admin,(req,res)=>res.json({messages:req.room.messages.slice(-500),audit:req.room.audit||[]}));
app.patch('/api/rooms/:code/messages/:mid/pin',roomAuth,admin,(req,res)=>{const m=req.room.messages.find(x=>x.id===req.params.mid);if(!m)return res.status(404).json({error:'Message not found.'});m.pinned=!m.pinned;audit(req.room,req.member,m.pinned?'pinned_message':'unpinned_message',m.id,`${m.pinned?'Pinned':'Unpinned'} message by ${m.username}`);save();io.to(req.room.code).emit('message:updated',m);res.json({message:m});});
app.post('/api/rooms/:code/messages/:mid/reactions',roomAuth,(req,res)=>{const m=req.room.messages.find(x=>x.id===req.params.mid);if(!m)return res.status(404).json({error:'Message not found.'});const emoji=String(req.body.emoji||'').slice(0,8);if(!['😂','😭','💀','❤️','🔥','👍','👀','🤡','🎉','🙌','🤣','🫡'].includes(emoji))return res.status(400).json({error:'Unsupported reaction.'});m.reactions=m.reactions||{};m.reactions[emoji]=m.reactions[emoji]||[];const idx=m.reactions[emoji].indexOf(req.member.id);if(idx>=0)m.reactions[emoji].splice(idx,1);else m.reactions[emoji].push(req.member.id);if(!m.reactions[emoji].length)delete m.reactions[emoji];save();io.to(req.room.code).emit('message:updated',m);res.json({message:m});});
app.patch('/api/rooms/:code/profile',roomAuth,(req,res)=>{const name=String(req.body.username||req.member.username).trim().replace(/\s+/g,' ').slice(0,24);if(name.length<2)return res.status(400).json({error:'Nickname needs at least 2 characters.'});const old=req.member.username;req.member.username=name;req.room.messages.filter(x=>x.userId===req.member.id).forEach(x=>x.username=name);if(req.body.avatar){const avatar=String(req.body.avatar);if(avatar.startsWith('https://ben10.fandom.com/wiki/Special:FilePath/'))req.member.avatar=avatar.slice(0,500);else req.member.avatar=avatar.slice(0,8);}audit(req.room,req.member,'updated_profile',req.member.id,`${old} updated their profile`);save();io.to(req.room.code).emit('room:changed',cleanRoom(req.room));io.to(req.room.code).emit('messages:refresh',cleanRoom(req.room).messages);res.json({room:cleanRoom(req.room),member:{id:req.member.id,username:req.member.username,avatar:req.member.avatar,role:req.member.role}});});
const storage=multer.diskStorage({destination:UP,filename:(_r,f,cb)=>cb(null,id()+path.extname(f.originalname).slice(0,8))});const upload=multer({storage,limits:{fileSize:200*1024*1024},fileFilter:(_r,f,cb)=>{const blocked=/\.(exe|msi|bat|cmd|com|scr|ps1|sh|dll)$/i.test(f.originalname);cb(blocked?new Error('That file type is blocked for safety.'):null,!blocked)}});
app.post('/api/rooms/:code/upload',roomAuth,upload.single('file'),(req,res)=>{if(!req.file)return res.status(400).json({error:'Choose a supported file (max 200 MB).'});res.json({attachment:{url:'/uploads/'+req.file.filename,name:path.basename(req.file.originalname),type:req.file.mimetype,size:req.file.size}});});
io.use((socket,next)=>{
  const creatorToken=socket.handshake.auth?.creatorToken;
  if(creatorToken&&creatorSessions.has(creatorToken)){socket.isCreator=true;return next();}
  const {code,token}=socket.handshake.auth||{};
  const room=db.rooms.find(r=>r.code===String(code||'').toUpperCase());
  const member=getMember(room,token);
  if(!room||!member||member.removed)return next(new Error('Room session expired'));
  socket.room=room;socket.member=member;next();
});
io.on('connection',s=>{
  if(s.isCreator){s.join('creator:monitor');s.emit('creator:connected',{ok:true});return;}
  s.join(s.room.code);s.member.online=true;save();io.to(s.room.code).emit('room:changed',cleanRoom(s.room));
  notifyCreator('member-online',{room:s.room.code,roomName:s.room.name,username:s.member.username});
  s.on('typing:start',()=>s.to(s.room.code).emit('typing:update',{id:s.member.id,username:s.member.username}));
  s.on('typing:stop',()=>s.to(s.room.code).emit('typing:update',{id:s.member.id,username:''}));
  s.on('call:join',()=>s.to(s.room.code).emit('call:peer-joined',{id:s.member.id,username:s.member.username}));
  s.on('call:signal',payload=>{if(payload&&payload.to&&payload.signal)s.to(s.room.code).emit('call:signal',{from:s.member.id,signal:payload.signal,to:payload.to});});
  s.on('call:leave',()=>s.to(s.room.code).emit('call:peer-left',{id:s.member.id}));
  s.on('disconnect',()=>{s.member.online=false;save();io.to(s.room.code).emit('room:changed',cleanRoom(s.room));notifyCreator('member-offline',{room:s.room.code,roomName:s.room.name,username:s.member.username});});
});

// Platform creator dashboard. Set CREATOR_PASSWORD in the hosting provider's environment.
app.post('/api/creator/login',(req,res)=>{
  const configured=process.env.CREATOR_PASSWORD;
  if(!configured)return res.status(503).json({error:'Creator dashboard is not configured. Add CREATOR_PASSWORD in Render Environment.'});
  const supplied=String(req.body.password||'');
  const a=Buffer.from(hash(supplied),'hex'),b=Buffer.from(hash(configured),'hex');
  if(a.length!==b.length||!crypto.timingSafeEqual(a,b))return res.status(401).json({error:'Incorrect creator password.'});
  const token=crypto.randomBytes(32).toString('hex');creatorSessions.set(token,Date.now());
  res.json({token});
});
app.post('/api/creator/logout',creatorAuth,(req,res)=>{const token=(req.headers.authorization||'').replace(/^Bearer\\s+/i,'');creatorSessions.delete(token);res.json({ok:true});});
app.get('/api/creator/rooms/:code',creatorAuth,(req,res)=>{
  const room=db.rooms.find(r=>r.code===String(req.params.code||'').toUpperCase());
  if(!room)return res.status(404).json({error:'Room not found.'});
  res.json({room:cleanRoom(room),messages:room.messages.slice(-1000),audit:room.audit||[]});
});
app.get('/api/creator/overview',creatorAuth,(req,res)=>{
  const rooms=db.rooms.map(r=>({code:r.code,name:r.name,createdAt:r.createdAt,members:r.members.filter(m=>!m.removed).map(m=>({id:m.id,username:m.username,role:m.role,online:!!m.online})),messageCount:r.messages.length,onlineCount:r.members.filter(m=>!m.removed&&m.online).length}));
  const messages=db.rooms.flatMap(r=>r.messages.map(m=>({ ...m,roomCode:r.code,roomName:r.name,archivedBody:m.originalBody||null }))).sort((a,b)=>new Date(b.createdAt)-new Date(a.createdAt)).slice(0,300);
  const activity=db.rooms.flatMap(r=>(r.audit||[]).map(a=>({...a,roomCode:r.code,roomName:r.name}))).sort((a,b)=>new Date(b.at)-new Date(a.at)).slice(0,200);
  res.json({rooms,totalMembers:rooms.reduce((n,r)=>n+r.members.length,0),onlineMembers:rooms.reduce((n,r)=>n+r.onlineCount,0),totalMessages:db.rooms.reduce((n,r)=>n+r.messages.length,0),messages,activity});
});
app.use((err,_req,res,_next)=>res.status(400).json({error:err.message||'Something went wrong.'}));
app.get('*',(_req,res)=>res.sendFile(path.join(__dirname,'public','index.html')));
server.listen(PORT,'0.0.0.0',()=>console.log(`WobbleChat ready on port ${PORT}`));
