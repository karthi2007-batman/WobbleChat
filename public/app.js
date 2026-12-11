const $ = s => document.querySelector(s);
const $$ = s => [...document.querySelectorAll(s)];
let me = null, socket = null, messages = [], users = [], pendingAttachment = null, authMode = "login";
const escapeHTML = s => String(s ?? "").replace(/[&<>"']/g, c => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const toast = (message, error=false) => { const el=$("#toast"); el.textContent=message; el.classList.toggle("toast-error",error); el.classList.add("show"); setTimeout(()=>el.classList.remove("show"),2600); };
async function api(url, options={}) {
  const opts={...options,headers:{...(options.body && !(options.body instanceof FormData)?{"Content-Type":"application/json"}:{}),...(options.headers||{})}};
  const r=await fetch(url,opts); const data=await r.json().catch(()=>({}));
  if(!r.ok) throw new Error(data.error||"Request failed"); return data;
}
function setAuthMode(mode){authMode=mode;$$(".tab").forEach(t=>t.classList.toggle("active",t.dataset.tab===mode));$("#authSubmit").innerHTML=mode==="login"?'Let\\'s wobble in <span>↗</span>':'Create my account <span>✳</span>';$("#authHint").textContent=mode==="login"?"New here? Your comedy nickname is waiting.":"We'll invent a ridiculous nickname for you. You can change it later with the creator's help.";$("#password").autocomplete=mode==="login"?"current-password":"new-password";}
$$(".tab").forEach(t=>t.addEventListener("click",()=>setAuthMode(t.dataset.tab)));
$("#authForm").addEventListener("submit",async e=>{e.preventDefault();try{const data=await api(`/api/auth/${authMode}`,{method:"POST",body:JSON.stringify({email:$("#email").value,password:$("#password").value})});startApp(data.user);}catch(err){toast(err.message,true);}});
async function boot(){try{const d=await api("/api/me");startApp(d.user);}catch{$("#authScreen").classList.remove("hidden");}}
async function startApp(user){
 me=user; $("#authScreen").classList.add("hidden");$("#app").classList.remove("hidden");
 $("#myName").textContent=me.username;$("#myAvatar").textContent=me.avatar;$("#topAvatar").textContent=me.avatar;$("#myRole").textContent=me.role==="admin"?"CREATOR / ADMIN":"MEMBER";
 $("#adminOpen").classList.toggle("hidden",me.role!=="admin");
 $("#todayLabel").textContent=new Date().toLocaleDateString(undefined,{weekday:"short",month:"short",day:"numeric"}).toUpperCase();
 try{const d=await api("/api/messages");messages=d.messages;users=d.users;renderAll();}catch(e){toast(e.message,true);}
 if(socket)socket.disconnect();socket=io();
 socket.on("connect_error",()=>toast("Live connection unavailable. Refresh to reconnect.",true));
 socket.on("message:new",m=>{if(!messages.some(x=>x.id===m.id))messages.push(m);renderMessages();updateStats();});
 socket.on("message:updated",m=>{messages=messages.map(x=>x.id===m.id?m:x);renderMessages();});
 socket.on("message:deleted",d=>{messages=messages.filter(x=>x.id!==d.id);renderMessages();updateStats();});
 socket.on("messages:refresh",async()=>{const d=await api("/api/messages");messages=d.messages;renderAll();});
 socket.on("presence:update",list=>{users=list;renderPeople();updateStats();});
 socket.on("users:updated",list=>{users=list;renderPeople();updateStats();});
}
function renderAll(){renderPeople();renderMessages();updateStats();}
function renderPeople(){$("#peopleList").innerHTML=users.map(u=>`<div class="person"><div class="avatar">${escapeHTML(u.avatar)}</div><span>${escapeHTML(u.username)}</span><i class="presence ${u.online?"":"off"}"></i></div>`).join("");$("#onlineCount").textContent=`${users.filter(u=>u.online).length} online`;}
function attachmentHTML(a){if(!a)return "";const url=escapeHTML(a.url),name=escapeHTML(a.name),type=a.type||"";if(type.startsWith("image/"))return `<a class="attachment" href="${url}" target="_blank" rel="noopener"><img src="${url}" alt="${name}"></a>`;if(type.startsWith("video/"))return `<video class="attachment" src="${url}" controls></video>`;if(type.startsWith("audio/"))return `<audio class="attachment" src="${url}" controls></audio>`;return `<div class="attachment"><a href="${url}" target="_blank" rel="noopener">📎 ${name}</a></div>`;}
function renderMessages(){
 const box=$("#messages");if(!messages.length){box.innerHTML='<div class="empty-state"><div>🛸</div><h3>It\\'s suspiciously quiet in here.</h3><p>Be the first to make some noise.</p></div>';return;}
 box.innerHTML=messages.map(m=>{const mine=m.userId===me.id,canEdit=mine||me.role==="admin";return `<article class="message ${mine?"mine":""}" data-id="${m.id}"><div class="avatar">${escapeHTML(m.avatar||"🤪")}</div><div class="msg-content"><div class="msg-meta"><b>${escapeHTML(m.username)}</b><time>${new Date(m.createdAt).toLocaleTimeString([],{hour:"2-digit",minute:"2-digit"})}${m.editedAt?" · edited":""}${m.editedByAdmin?" · creator edit":""}</time></div><div class="msg-bubble">${escapeHTML(m.body).replace(/\n/g,"<br>")}${attachmentHTML(m.attachment)}</div>${canEdit?`<div class="msg-actions"><button data-action="edit">EDIT</button><button data-action="delete">DELETE</button></div>`:""}</div></article>`;}).join("");
 box.scrollTop=box.scrollHeight;
}
function updateStats(){$("#memberCount").textContent=users.length;const today=new Date().toDateString();$("#todayMessages").textContent=messages.filter(m=>new Date(m.createdAt).toDateString()===today).length;}
$("#composer").addEventListener("submit",async e=>{e.preventDefault();const body=$("#messageInput").value.trim();if(!body&&!pendingAttachment)return;try{await api("/api/messages",{method:"POST",body:JSON.stringify({body,attachment:pendingAttachment})});$("#messageInput").value="";$("#messageInput").style.height="auto";pendingAttachment=null;$("#fileInput").value="";$("#attachmentName").textContent="";}catch(err){toast(err.message,true);}});
$("#messageInput").addEventListener("keydown",e=>{if(e.key==="Enter"&&!e.shiftKey){e.preventDefault();$("#composer").requestSubmit();}});
$("#messageInput").addEventListener("input",e=>{e.target.style.height="auto";e.target.style.height=Math.min(e.target.scrollHeight,110)+"px";});
$("#fileInput").addEventListener("change",async e=>{const file=e.target.files[0];if(!file)return;$("#attachmentName").textContent="Uploading "+file.name+"…";const fd=new FormData();fd.append("file",file);try{const d=await api("/api/upload",{method:"POST",body:fd});pendingAttachment=d.file;$("#attachmentName").textContent="📎 "+file.name;}catch(err){toast(err.message,true);$("#attachmentName").textContent="";e.target.value="";}});
$("#messages").addEventListener("click",async e=>{const btn=e.target.closest("button[data-action]");if(!btn)return;const article=btn.closest(".message"),m=messages.find(x=>x.id===article.dataset.id);if(!m)return;try{if(btn.dataset.action==="edit"){const next=prompt("Edit this message:",m.body);if(next===null)return;await api(`/api/messages/${m.id}`,{method:"PATCH",body:JSON.stringify({body:next})});}else if(confirm("Delete this message?"))await api(`/api/messages/${m.id}`,{method:"DELETE"});}catch(err){toast(err.message,true);}});
$("#logoutBtn").addEventListener("click",async()=>{if(socket)socket.disconnect();await api("/api/auth/logout",{method:"POST"});location.reload();});
$("#adminOpen").addEventListener("click",openAdmin);$("#adminClose").addEventListener("click",()=>$("#adminModal").classList.add("hidden"));
$$(".admin-tab").forEach(t=>t.addEventListener("click",()=>{$$(".admin-tab").forEach(x=>x.classList.toggle("active",x===t));$$(".admin-panel").forEach(p=>p.classList.toggle("hidden",p.id!==t.dataset.panel));}));
async function openAdmin(){try{const d=await api("/api/admin/overview");drawAdmin(d);$("#adminModal").classList.remove("hidden");}catch(e){toast(e.message,true);}}
function drawAdmin(d){
 $("#members").innerHTML=d.users.filter(u=>u.role!=="admin").map(u=>`<div class="admin-row"><div class="avatar">${escapeHTML(u.avatar)}</div><div class="admin-row-main"><b>${escapeHTML(u.username)}</b><small>${u.online?"Online":"Offline"} · ${u.id.slice(0,8)}</small></div><input aria-label="New nickname" id="rename-${u.id}" value="${escapeHTML(u.username)}" maxlength="24"><button class="small-btn" data-rename="${u.id}">Rename</button><button class="small-btn" data-disable="${u.id}" data-disabled="${u.disabled}">${u.disabled?"Enable":"Disable"}</button><button class="small-btn danger" data-remove="${u.id}">Remove</button></div>`).join("")||"<p>No members yet.</p>";
 $("#messagesPanel").innerHTML=d.messages.map(m=>`<div class="admin-row"><div class="admin-row-main"><b>${escapeHTML(m.username)} · ${new Date(m.createdAt).toLocaleString()}</b><small>${escapeHTML(m.body||"[attachment]")}</small></div><button class="small-btn" data-editmsg="${m.id}">Edit</button><button class="small-btn danger" data-delmsg="${m.id}">Delete</button></div>`).join("")||"<p>No messages yet.</p>";
 $("#audit").innerHTML=d.audit.map(a=>`<div class="audit-item"><b>${escapeHTML(a.action)}</b> · ${escapeHTML(a.actor)}<small>${escapeHTML(a.detail)} · ${new Date(a.at).toLocaleString()}</small></div>`).join("")||"<p>No creator actions recorded yet.</p>";
}
$("#adminModal").addEventListener("click",async e=>{const b=e.target.closest("button");if(!b)return;try{
 if(b.dataset.rename){const username=$(`#rename-${b.dataset.rename}`).value;await api(`/api/admin/users/${b.dataset.rename}`,{method:"PATCH",body:JSON.stringify({username})});toast("Nickname updated.");}
 if(b.dataset.disable){await api(`/api/admin/users/${b.dataset.disable}`,{method:"PATCH",body:JSON.stringify({disabled:b.dataset.disabled!=="true"})});toast("Member status updated.");}
 if(b.dataset.remove&&confirm("Remove this member and all their messages? This cannot be undone.")){await api(`/api/admin/users/${b.dataset.remove}`,{method:"DELETE"});toast("Member removed.");}
 if(b.dataset.editmsg){const m=messages.find(x=>x.id===b.dataset.editmsg)||null;const current=m?.body||prompt("Enter the replacement message:","");if(current===null)return;const next=prompt("Edit message text:",current);if(next===null)return;await api(`/api/messages/${b.dataset.editmsg}`,{method:"PATCH",body:JSON.stringify({body:next})});toast("Message edited.");}
 if(b.dataset.delmsg&&confirm("Delete this message permanently?")){await api(`/api/messages/${b.dataset.delmsg}`,{method:"DELETE"});toast("Message deleted.");}
 if(b.dataset.rename||b.dataset.disable||b.dataset.remove||b.dataset.editmsg||b.dataset.delmsg){const d=await api("/api/admin/overview");drawAdmin(d);const u=await api("/api/messages");users=u.users;messages=u.messages;renderAll();}
 }catch(err){toast(err.message,true);}});
boot();
