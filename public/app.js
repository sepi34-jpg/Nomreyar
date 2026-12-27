
const $=s=>document.querySelector(s);
const state={user:null,tab:"overview",classes:[],subjects:[],students:[],grades:[],exams:[],teachers:[],studentDashboard:null};
const esc=s=>String(s??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));

const CLASS_ACCENTS={"خیام":"blue","فردوسی":"turquoise","حافظ":"purple","مولانا":"violet"};
function accentFor(name,i=0){return CLASS_ACCENTS[name]||["blue","turquoise","purple","violet"][i%4];}
function classCard(name,i=0,interactive=false){
  const accent=accentFor(name,i);
  const tag=interactive?"button":"div";
  const cls="class-card"+(interactive?" is-clickable":"");
  return "<"+tag+(interactive?' type="button"':"")+' class="'+cls+'" data-accent="'+accent+'" data-class="'+esc(name)+'"'+(interactive?' data-jump-class="'+esc(name)+'"':"")+'>'+
    (interactive?'<span class="card-jump-hint">مشاهده نمرات</span>':"")+
    '<div class="card-stage"><canvas class="spiral-canvas" aria-hidden="true"></canvas><div class="spiral-fallback" aria-hidden="true"><i></i><i></i><i></i><b></b></div></div>'+
    '<div class="card-body"><span class="card-kicker">کلاس</span><strong>'+esc(name)+'</strong><span class="card-meta">پایه هشتم</span></div>'+
    "</"+tag+">";
}
function toFaDigitsText(text){return String(text).replace(/[0-9]/g,d=>"۰۱۲۳۴۵۶۷۸۹"[d]);}
function persianize(root){
  if(!root||root.nodeType!==1)return;
  if(root.matches&&root.matches("input,textarea,script,style,noscript,.no-fa-digits"))return;
  const skip=/^(SCRIPT|STYLE|TEXTAREA|INPUT|NOSCRIPT)$/;
  const walker=document.createTreeWalker(root,NodeFilter.SHOW_TEXT,{acceptNode:n=>(!skip.test(n.parentNode?.nodeName||"")&&!/no-fa-digits/.test(n.parentNode?.className||"")&&/[0-9]/.test(n.nodeValue))?NodeFilter.FILTER_ACCEPT:NodeFilter.FILTER_REJECT});
  const list=[];while(walker.nextNode())list.push(walker.currentNode);
  list.forEach(n=>{n.nodeValue=toFaDigitsText(n.nodeValue);});
}
function goTab(tab){
  state.tab=tab;
  document.querySelectorAll("#nav button").forEach(x=>x.classList.toggle("active",x.dataset.tab===tab));
  render();
  try{window.scrollTo({top:0,behavior:"smooth"});}catch{}
}
const faDigits=s=>String(s??"").replace(/[۰-۹]/g,d=>"۰۱۲۳۴۵۶۷۸۹".indexOf(d)).replace(/[٠-٩]/g,d=>"٠١٢٣٤٥٦٧٨٩".indexOf(d));
const studentCodeInput=$("#student-code");
if(studentCodeInput)studentCodeInput.addEventListener("input",()=>{const digits=studentCodeInput.value.replace(/[^0-9۰-۹٠-٩]/g,"").slice(0,5);if(studentCodeInput.value!==digits)studentCodeInput.value=digits;});
function jalaliParts(date){
 const d=date instanceof Date?date:new Date(String(date).slice(0,10)+"T12:00:00Z");
 const p=new Intl.DateTimeFormat("en-US-u-ca-persian-nu-latn",{year:"numeric",month:"numeric",day:"numeric",timeZone:"UTC"}).formatToParts(d),v={};
 p.forEach(x=>{if(x.type!=="literal")v[x.type]=Number(x.value);});
 return {y:v.year,m:v.month,d:v.day};
}
function toJalali(iso){
 if(!iso)return "";
 const p=jalaliParts(iso);
 return [p.y,String(p.m).padStart(2,"0"),String(p.d).padStart(2,"0")].join("/").replace(/[0-9]/g,d=>"۰۱۲۳۴۵۶۷۸۹"[d]);
}
function jalaliToISO(value){
 const raw=faDigits(value).trim().replace(/[.-]/g,"/");
 const m=raw.match(/^(\d{4})\/(\d{1,2})\/(\d{1,2})$/);
 if(!m)throw new Error("تاریخ را به شکل شمسی سال/ماه/روز وارد کنید؛ نمونه: ۱۴۰۵/۰۸/۰۲");
 const jy=+m[1],jm=+m[2],jd=+m[3];
 if(jm<1||jm>12||jd<1||jd>(jm<=6?31:jm<=11?30:30))throw new Error("روز یا ماه تاریخ شمسی معتبر نیست.");
 const start=Date.UTC(jy+621,2,18);
 for(let i=0;i<370;i++){
  const dt=new Date(start+i*86400000),p=jalaliParts(dt);
  if(p.y===jy&&p.m===jm&&p.d===jd)return dt.toISOString().slice(0,10);
 }
 throw new Error("تبدیل تاریخ شمسی انجام نشد؛ تاریخ را بررسی کنید.");
}
let chartSeq=0;
function lineChart(title,items){
 const data=items.filter(x=>Number.isFinite(Number(x.value))).sort((a,b)=>String(a.sort||a.label).localeCompare(String(b.sort||b.label)));
 if(!data.length)return '<div class="empty">هنوز نمره‌ای برای نمایش نمودار ثبت نشده است.</div>';
 const W=720,H=260,L=46,R=22,T=22,B=52,iw=W-L-R,ih=H-T-B,id="lc"+(++chartSeq);
 const pts=data.map((x,i)=>({x:L+(data.length===1?iw/2:i*iw/(data.length-1)),y:T+ih-(Math.max(0,Math.min(20,Number(x.value)))/20)*ih,...x}));
 const line=pts.map((p,i)=>(i?"L":"M")+p.x.toFixed(1)+" "+p.y.toFixed(1)).join(" ");
 const baseY=(T+ih).toFixed(1);
 const area=line+" L"+pts[pts.length-1].x.toFixed(1)+" "+baseY+" L"+pts[0].x.toFixed(1)+" "+baseY+" Z";
 const grid=[0,5,10,15,20].map(v=>{const y=T+ih-(v/20)*ih;return '<line x1="'+L+'" y1="'+y+'" x2="'+(W-R)+'" y2="'+y+'" stroke="rgba(126,156,255,.16)" stroke-dasharray="4 7"/><text x="'+(L-10)+'" y="'+(y+4)+'" text-anchor="end" font-size="11" fill="#8296c4">'+v+'</text>';}).join("");
 const step=data.length>8?Math.ceil(data.length/7):1;
 const marks=pts.map((p,i)=>{const show=i%step===0||i===pts.length-1;return '<circle cx="'+p.x.toFixed(1)+'" cy="'+p.y.toFixed(1)+'" r="9" fill="rgba(59,160,255,.15)"/><circle cx="'+p.x.toFixed(1)+'" cy="'+p.y.toFixed(1)+'" r="4.2" fill="#061431" stroke="#5fe3ff" stroke-width="2.4"><title>'+esc(p.label)+': '+Number(p.value).toFixed(2)+'</title></circle>'+(show?'<text x="'+p.x.toFixed(1)+'" y="'+(H-22)+'" text-anchor="middle" font-size="10.5" fill="#93a6d2">'+esc(String(p.label).slice(0,12))+'</text>':"");}).join("");
 return '<div class="panel line-panel"><h3>'+esc(title)+'</h3><div class="line-scroll"><svg viewBox="0 0 '+W+' '+H+'" role="img" aria-label="'+esc(title)+'"><defs><linearGradient id="'+id+'g" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#3b82ff"/><stop offset=".55" stop-color="#22e0d0"/><stop offset="1" stop-color="#a877ff"/></linearGradient><linearGradient id="'+id+'a" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#4b8dff" stop-opacity=".42"/><stop offset="1" stop-color="#4b8dff" stop-opacity="0"/></linearGradient></defs>'+grid+'<path d="'+area+'" fill="url(#'+id+'a)"/><path d="'+line+'" fill="none" stroke="url(#'+id+'g)" stroke-width="3.2" stroke-linecap="round" stroke-linejoin="round"/>'+marks+'</svg></div></div>';
}

const api=async(path,opts={})=>{
  let response;
  try{response=await fetch("/api/"+path,{...opts,headers:{"Content-Type":"application/json",...(opts.headers||{})},credentials:"same-origin",cache:"no-store"});}
  catch(err){if(err&&err.name==="AbortError")throw err;throw new Error("ارتباط با سرور برقرار نشد؛ اتصال اینترنت را بررسی کنید.");}
  const type=response.headers.get("content-type")||"";
  const data=type.includes("application/json")?await response.json().catch(()=>({error:"پاسخ JSON نامعتبر از سرور"})):{error:"سرور پاسخ غیرقابل‌خواندن فرستاد."};
  if(!response.ok)throw new Error(data.error||("خطای سرور ("+response.status+")"));
  return data;
};
function notify(message,type="success"){
  let node=$("#toast");if(!node){node=document.createElement("div");node.id="toast";node.className="toast";document.body.appendChild(node);}
  node.textContent=message;node.dataset.type=type;node.classList.add("show");
  clearTimeout(notify.timer);notify.timer=setTimeout(()=>node.classList.remove("show"),3800);
}
function setBusy(button,busy,label="در حال انجام..."){
  if(!button)return;
  if(busy){button.dataset.oldText=button.textContent;button.textContent=label;button.disabled=true;}
  else{button.textContent=button.dataset.oldText||button.textContent;button.disabled=false;}
}
async function startStudent(){
 const d=await api("student/dashboard");state.studentDashboard=d;
 $("#loginbox").classList.add("hidden");$("#app").classList.add("hidden");$("#userbar").classList.remove("hidden");$("#username").textContent=d.student.name+" · "+d.student.className;
 $("#student-portal")?.remove();
 const portal=document.createElement("section");portal.id="student-portal";portal.className="wrap student-portal";
portal.innerHTML='<div class="portal-head"><div class="portal-title"><span class="portal-avatar" aria-hidden="true"><svg viewBox="0 0 24 24" fill="none" stroke="#fff" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M20 21a8 8 0 0 0-16 0"/><circle cx="12" cy="8" r="4"/></svg></span><div><h2 style="margin:0;font-size:1.3rem">پنل دانش‌آموز</h2><p class="muted" style="margin:0">سوابق و عملکرد تحصیلی شما</p></div></div><span class="portal-badge"><i class="pulse-dot"></i>'+esc(d.student.name+" · "+d.student.className)+'</span></div><div class="stats"><div class="stat"><small>معدل کل</small><strong>'+Number(d.average||0).toFixed(2)+'</strong></div><div class="stat"><small>رتبه کلاس</small><strong>'+(d.classRank||"—")+'</strong></div><div class="stat"><small>رتبه مدرسه</small><strong>'+(d.schoolRank||"—")+'</strong></div><div class="stat"><small>تعداد نمرات</small><strong>'+d.grades.length+'</strong></div></div><div class="panel"><h3>میانگین هر درس</h3><div id="student-subjects"></div><h3 style="margin-top:18px">سوابق نمرات</h3><div id="student-grades"></div></div><div class="panel ai-student-panel"><h3>دستیار تحلیلی هوش مصنوعی (AI)</h3><p class="muted">تحلیل فردی، نقاط قوت و ضعف، روند پیشرفت و توصیه‌های آموزشی بر اساس نمرات واقعی شما. این بخش فقط درباره عملکرد تحصیلی شما تحلیل می‌کند.</p><div id="student-ai-body"></div></div>';
 $("#app").insertAdjacentElement("afterend",portal);
 $("#student-subjects").innerHTML=d.subjectAverages.length?d.subjectAverages.map(x=>'<div class="barrow"><div><span>'+esc(x.subject)+'</span><strong>'+Number(x.average).toFixed(2)+'</strong></div><div class="bartrack"><div class="barfill" style="width:'+Math.max(0,Math.min(100,Number(x.average)*5))+'%"></div></div></div>').join(""):'<p class="empty">هنوز نمره‌ای ثبت نشده است.</p>';
 $("#student-grades").innerHTML=table(["درس","نوع ارزیابی","آزمون","نمره","تاریخ"],d.grades.slice().sort((x,y)=>String(y.examDate).localeCompare(String(x.examDate))).map(x=>'<tr><td>'+esc(x.subject)+'</td><td>'+esc(x.assessmentType)+'</td><td>'+esc(x.examName)+'</td><td><strong>'+esc(x.score)+'</strong></td><td>'+esc(x.examDate?toJalali(x.examDate):"—")+'</td></tr>'));
 if(window.AIApp&&$("#student-ai-body"))window.AIApp.mountStudent($("#student-ai-body"),{api,esc,notify,lineChart,toJalali,table});
}
async function load(){
  const [c,s,st,g,e]=await Promise.all([api("classes"),api("subjects"),api("students"),api("grades"),api("exams")]);
  state.classes=(c.items||[]).map(x=>x.name);
  state.subjects=s.items||[];state.students=st.items||[];state.grades=g.items||[];state.exams=e.items||[];
  if(state.user.role==="admin"){const t=await api("teachers");state.teachers=t.items||[];}
  $("#s-students").textContent=state.students.length;
  $("#s-grades").textContent=state.grades.length;
  $("#s-classes").textContent=state.classes.length;
}
async function start(){
  if(state.user.role==="student"){await startStudent();return;}
  await load();
  $("#loginbox").classList.add("hidden");$("#app").classList.remove("hidden");$("#userbar").classList.remove("hidden");
  $("#username").textContent=state.user.name||state.user.email;
  $("#s-role").textContent=state.user.role==="admin"?"مدیر":"معلم";
  document.querySelectorAll(".adminonly").forEach(x=>x.classList.toggle("hidden",state.user.role!=="admin"));
  render();
}
$("#staff-choice").onclick=()=>{$("#loginform").classList.remove("hidden");$("#studentloginform").classList.add("hidden");$("#staff-choice").classList.add("hidden");$("#student-choice").classList.add("hidden");};
$("#student-choice").onclick=()=>{$("#studentloginform").classList.remove("hidden");$("#loginform").classList.add("hidden");$("#staff-choice").classList.add("hidden");$("#student-choice").classList.add("hidden");};
$("#back-choice").onclick=$("#back-student").onclick=()=>{$("#loginform").classList.add("hidden");$("#studentloginform").classList.add("hidden");$("#staff-choice").classList.remove("hidden");$("#student-choice").classList.remove("hidden");$("#loginerror").textContent="";$("#studentloginerror").textContent="";};
$("#studentloginform").onsubmit=async e=>{e.preventDefault();const b=e.submitter;setBusy(b,true,"در حال ورود...");$("#studentloginerror").textContent="";try{const code=faDigits($("#student-code").value).replace(/\D/g,"");if(code.length!==5)throw new Error("کد دانش‌آموزی باید دقیقاً پنج رقم باشد.");const r=await api("student/login",{method:"POST",body:JSON.stringify({code})});state.user=r.user;await start();}catch(err){$("#studentloginerror").textContent=err.message;}finally{setBusy(b,false);}};
$("#toggle-password").onclick=()=>{
  const p=$("#password"),b=$("#toggle-password"),show=p.type==="password";
  p.type=show?"text":"password";b.textContent=show?"◎":"◉";
  b.setAttribute("aria-label",show?"پنهان کردن رمز عبور":"نمایش رمز عبور");
  b.setAttribute("title",show?"پنهان کردن رمز عبور":"نمایش رمز عبور");b.setAttribute("aria-pressed",String(show));
};
$("#loginform").onsubmit=async e=>{
  e.preventDefault();const button=e.submitter||e.target.querySelector("button[type=submit],button");
  setBusy(button,true,"در حال ورود...");$("#loginerror").textContent="در حال بررسی اطلاعات ورود...";
  try{
    const result=await api("login",{method:"POST",body:JSON.stringify({email:$("#email").value.trim(),password:$("#password").value})});
    state.user=result.user;await start();$("#loginerror").textContent="";
  }catch(error){state.user=null;$("#app").classList.add("hidden");$("#userbar").classList.add("hidden");$("#loginbox").classList.remove("hidden");$("#loginerror").textContent=error.message;}
  finally{setBusy(button,false);}
};
$("#logout").onclick=async()=>{
  const button=$("#logout");setBusy(button,true,"...");
  try{await api("logout",{method:"POST"});}catch{}
  location.reload();
};
$("#nav").onclick=e=>{
  const button=e.target.closest("button[data-tab]");if(!button||button.classList.contains("hidden"))return;
  state.tab=button.dataset.tab;document.querySelectorAll("#nav button").forEach(x=>x.classList.toggle("active",x===button));render();
};
function selectField(label,items,name=label,required=true,selected=""){
  return '<div class="field"><label>'+esc(label)+'</label><select name="'+esc(name)+'" '+(required?"required":"")+'><option value="">'+(required?"انتخاب کنید":"بدون انتخاب")+'</option>'+items.map(x=>'<option value="'+esc(x.value??x)+'" '+((x.value??x)===selected?"selected":"")+'>'+esc(x.label??x)+'</option>').join("")+'</select></div>';
}
function textField(label,name,value="",type="text",attrs=""){
  return '<div class="field"><label>'+esc(label)+'</label><input name="'+esc(name)+'" type="'+type+'" value="'+esc(value)+'" '+attrs+'></div>';
}
function table(headers,rows,empty="اطلاعاتی ثبت نشده است."){
  return '<div class="tablewrap"><table><thead><tr>'+headers.map(x=>'<th>'+x+'</th>').join("")+'</tr></thead><tbody>'+(rows.length?rows.join(""):'<tr><td class="empty" colspan="'+headers.length+'">'+esc(empty)+'</td></tr>')+'</tbody></table></div>';
}
function modal(title,body,save,saveLabel="ذخیره"){
  $("#modalroot").innerHTML='<div class="modalback"><form class="modal" id="modalform"><h3>'+esc(title)+'</h3>'+body+'<div class="actions"><button class="btn ghost" type="button" id="cancel">انصراف</button><button class="btn" type="submit" id="save">'+esc(saveLabel)+'</button></div></form></div>';
  $("#cancel").onclick=()=>$("#modalroot").innerHTML="";
  $("#modalform").onsubmit=async e=>{
    e.preventDefault();const button=$("#save");setBusy(button,true,"در حال ذخیره...");
    try{await save($("#modalform"));$("#modalroot").innerHTML="";await load();render();notify("عملیات با موفقیت انجام شد.");}
    catch(error){notify(error.message,"error");}
    finally{if($("#save"))setBusy($("#save"),false);}
  };
}
function filteredStudents(){
  const q=($("#student-search")?.value||"").trim().toLocaleLowerCase("fa");
  const cl=$("#student-class")?.value||"";
  return state.students.filter(s=>(!cl||s.className===cl)&&(!q||[s.name,s.firstName,s.lastName,s.code].some(v=>String(v||"").toLocaleLowerCase("fa").includes(q))));
}
function studentRows(items){
  return items.map(s=>'<tr><td>'+esc(s.name)+'</td><td>'+esc(s.className)+'</td><td><span class="pill">'+esc(s.code)+'</span></td><td>'+(state.user.role==="admin"?'<button class="btn small ghost" data-edit-student="'+esc(s.id)+'">ویرایش</button> <button class="btn small danger" data-delete-student="'+esc(s.id)+'">حذف</button>':"—")+'</td></tr>');
}
function openStudentForm(student=null){
  const isEdit=!!student;
  modal(isEdit?"ویرایش دانش‌آموز":"افزودن دانش‌آموز",
    textField("نام","first",student?.firstName||"","text",'required maxlength="60"')+
    textField("نام خانوادگی","last",student?.lastName||"","text",'required maxlength="60"')+
    selectField("کلاس",state.classes,"className",true,student?.className||"")+
    (isEdit?'<p class="muted">کد دانش‌آموزی تغییر نمی‌کند: '+esc(student.code)+'</p>':'<p class="muted">کد دانش‌آموزی پنج‌رقمی به‌صورت خودکار ساخته می‌شود.</p>'),
    async form=>{
      const data={firstName:form.elements.first.value,lastName:form.elements.last.value,className:form.elements.className.value};
      if(!data.firstName.trim()||!data.lastName.trim())throw new Error("نام و نام خانوادگی اجباری است.");
      await api(isEdit?"students/"+student.id:"students",{method:isEdit?"PATCH":"POST",body:JSON.stringify(data)});
    });
}
function renderStudents(){
  $("#page-actions").innerHTML=state.user.role==="admin"?'<button class="btn" id="addstudent">+ افزودن دانش‌آموز</button>':"";
  $("#page").innerHTML='<div class="filters"><input id="student-search" placeholder="جست‌وجوی نام، نام خانوادگی یا کد..." aria-label="جست‌وجوی دانش‌آموز"><select id="student-class"><option value="">همه کلاس‌ها</option>'+state.classes.map(c=>'<option value="'+esc(c)+'">'+esc(c)+'</option>').join("")+'</select></div><div id="student-table"></div>';
  const draw=()=>$("#student-table").innerHTML=table(["نام و نام خانوادگی","کلاس","کد دانش‌آموزی","عملیات"],studentRows(filteredStudents()),"دانش‌آموزی پیدا نشد.");
  $("#student-search").oninput=draw;$("#student-class").onchange=draw;draw();
  $("#addstudent")?.addEventListener("click",()=>openStudentForm());
  $("#student-table").onclick=async e=>{
    const edit=e.target.closest("[data-edit-student]"),del=e.target.closest("[data-delete-student]");
    if(edit){const s=state.students.find(x=>x.id===edit.dataset.editStudent);if(s)openStudentForm(s);}
    if(del){
      const s=state.students.find(x=>x.id===del.dataset.deleteStudent);
      if(!s||!confirm("آیا از حذف قطعی دانش‌آموز «"+s.name+"» مطمئن هستید؟ این کار قابل بازگشت نیست. سوابق نمرات قبلی او حفظ می‌شوند."))return;
      del.disabled=true;del.textContent="در حال حذف...";
      try{
        const result=await api("students/"+encodeURIComponent(s.id),{method:"DELETE"});
        if(!result.deleted)throw new Error(result.message||"حذف دانش‌آموز تأیید نشد.");
        state.students=state.students.filter(x=>x.id!==s.id);
        await load();render();notify("دانش‌آموز حذف شد؛ سوابق نمرات قبلی حفظ شدند.");
      }catch(error){notify(error.message,"error");del.disabled=false;del.textContent="حذف";}
    }
  };
}
function gradeRow(g,admin){
  const canEdit=admin||g.recordedBy===state.user.email;
  return '<tr>'+(admin?'<td><input type="checkbox" class="grade-check" value="'+esc(g.id)+'" aria-label="انتخاب نمره"></td>':"")+
    '<td>'+esc(g.studentName)+'</td><td>'+esc(g.className)+'</td><td>'+esc(g.subject)+(g.scienceBranch?' · '+esc(g.scienceBranch):"")+'</td><td>'+esc(g.score)+'</td><td>'+esc(g.assessmentType||"—")+'</td><td>'+esc(g.examName)+'</td><td>'+(canEdit?'<button class="btn small ghost" data-edit-grade="'+esc(g.id)+'">ویرایش</button>':"—")+(admin?' <button class="btn small danger" data-void-grade="'+esc(g.id)+'">حذف</button>':"")+'</td></tr>';
}
function gradeFilters(){
  const cl=$("#grade-class")?.value||"",sub=$("#grade-subject")?.value||"",student=$("#grade-student")?.value||"";
  return state.grades.filter(g=>(!cl||g.className===cl)&&(!sub||g.subject===sub)&&(!student||g.studentCode===student));
}

function openGradeForm(grade=null){
 const edit=!!grade;
 const studentPicker=edit?"":'<div class="field"><label>جست‌وجوی دانش‌آموز</label><input name="studentSearch" type="search" placeholder="نام یا نام خانوادگی را بنویسید..." autocomplete="off"></div><div class="field"><label>انتخاب دانش‌آموز از فهرست</label><select name="studentCode" required><option value="">ابتدا جست‌وجو یا انتخاب کنید</option>'+state.students.map(s=>'<option value="'+esc(s.code)+'">'+esc(s.name+" · "+s.className)+'</option>').join("")+'</select></div>';
 const body=(edit?'<p class="muted">'+esc(grade.studentName)+' · '+esc(grade.className)+' · '+esc(grade.subject)+'</p>':'<p class="muted">می‌توانید نام دانش‌آموز را جست‌وجو کنید یا از فهرست انتخاب کنید.</p>'+selectField("درس",state.subjects.map(s=>s.name),"subject"))+
 studentPicker+
 textField("نمره از ۲۰","score",grade?.score??"","number",'required min="0" max="20" step="0.01"')+
 textField("نام آزمون","examName",grade?.examName||"","text",'required maxlength="120"')+
 selectField("نوع ارزیابی",["مستمر","آزمون کتبی","آزمون شفاهی","فعالیت کلاسی","پروژه","امتحان پایانی"],"assessmentType",true,grade?.assessmentType||"آزمون کتبی")+
 (edit?textField("ضریب","coefficient",grade.coefficient||1,"number",'required min="0.1" max="100" step="0.1"'):textField("ضریب","coefficient","1","number",'required min="0.1" max="100" step="0.1"'))+
 textField("تاریخ آزمون (شمسی)","examDate",toJalali(grade?.examDate||new Date().toISOString().slice(0,10)),"text",'required inputmode="numeric" placeholder="۱۴۰۵/۰۸/۰۲"')+
 '<div class="field"><label>شاخه علوم (فقط برای علوم تجربی)</label><select name="scienceBranch"><option value="">ندارد</option>'+["زیست‌شناسی","فیزیک","شیمی","زمین‌شناسی"].map(x=>'<option '+(x===(grade?.scienceBranch||"")?"selected":"")+'>'+x+'</option>').join("")+'</select></div>';
 modal(edit?"ویرایش نمره":"ثبت نمره",body,async form=>{
  const data={score:Number(form.elements.score.value),examName:form.elements.examName.value,assessmentType:form.elements.assessmentType.value,coefficient:Number(form.elements.coefficient.value||grade?.coefficient||1),examDate:jalaliToISO(form.elements.examDate.value),scienceBranch:form.elements.scienceBranch.value};
  if(!Number.isFinite(data.score)||data.score<0||data.score>20)throw new Error("نمره باید بین ۰ تا ۲۰ باشد.");
  if(edit)await api("grades/"+grade.id,{method:"PATCH",body:JSON.stringify(data)});
  else{
   const st=state.students.find(x=>x.code===form.elements.studentCode.value);
   if(!st)throw new Error("دانش‌آموز انتخاب‌شده معتبر نیست.");
   data.studentCode=st.code;data.studentName=st.name;data.className=st.className;data.subject=form.elements.subject.value;
   await api("grades",{method:"POST",body:JSON.stringify(data)});
  }
 });
 if(!edit){
  const search=document.querySelector('#modalroot input[name="studentSearch"]');
  const select=document.querySelector('#modalroot select[name="studentCode"]');
  search?.addEventListener("input",()=>{
   const q=search.value.trim().toLocaleLowerCase("fa");
   const matches=state.students.filter(s=>(s.name+" "+s.className+" "+s.code).toLocaleLowerCase("fa").includes(q));
   const previous=select.value;
   select.innerHTML='<option value="">'+(matches.length?"دانش‌آموز را انتخاب کنید":"نتیجه‌ای پیدا نشد")+'</option>'+matches.map(s=>'<option value="'+esc(s.code)+'">'+esc(s.name+" · "+s.className)+'</option>').join("");
   if(matches.some(s=>s.code===previous))select.value=previous;
  });
 }
}
function renderGrades(){
  const admin=state.user.role==="admin";
  $("#page-actions").innerHTML='<button class="btn" id="addgrade">+ ثبت نمره</button>'+(admin?' <button class="btn danger" id="resetgrades">ریست نمرات انتخاب‌شده</button>':"");
  $("#page").innerHTML='<div class="filters"><select id="grade-class"><option value="">همه کلاس‌ها</option>'+state.classes.map(c=>'<option>'+esc(c)+'</option>').join("")+'</select><select id="grade-subject"><option value="">همه درس‌ها</option>'+state.subjects.map(s=>'<option>'+esc(s.name)+'</option>').join("")+'</select><select id="grade-student"><option value="">همه دانش‌آموزان</option>'+state.students.map(s=>'<option value="'+esc(s.code)+'">'+esc(s.name+" · "+s.className)+'</option>').join("")+'</select></div><div id="grades-table"></div>';
  const draw=()=>$("#grades-table").innerHTML=table([...(admin?["انتخاب"] : []),"دانش‌آموز","کلاس","درس","نمره","نوع ارزیابی","آزمون","عملیات"],gradeFilters().map(g=>gradeRow(g,admin)),"نمره‌ای پیدا نشد.");
  ["grade-class","grade-subject","grade-student"].forEach(id=>$("#"+id).onchange=draw);draw();
  $("#addgrade").onclick=()=>openGradeForm();
  $("#grades-table").onclick=async e=>{
    const edit=e.target.closest("[data-edit-grade]"),del=e.target.closest("[data-void-grade]");
    if(edit){const g=state.grades.find(x=>x.id===edit.dataset.editGrade);if(g)openGradeForm(g);}
    if(del){const g=state.grades.find(x=>x.id===del.dataset.voidGrade);if(!g||!confirm("این نمره باطل شود؟ از میانگین و گزارش فعال کنار می‌رود ولی سابقه آن حفظ می‌شود."))return;
      try{await api("grades/"+g.id,{method:"DELETE"});await load();render();notify("نمره باطل شد.");}catch(error){notify(error.message,"error");}}
  };
  $("#resetgrades")?.addEventListener("click",()=>{
    const ids=[...document.querySelectorAll(".grade-check:checked")].map(x=>x.value);
    if(!ids.length){notify("ابتدا حداقل یک نمره را انتخاب کنید.","error");return;}
    if(ids.length>500){notify("در هر مرحله حداکثر ۵۰۰ نمره قابل ریست است.","error");return;}
    modal("تأیید ریست انتخابی نمرات",'<p>تعداد نمرات انتخاب‌شده: <b>'+ids.length+'</b></p>'+textField("رمز مدیر","password","","password",'required autocomplete="current-password"')+textField('برای تأیید، عبارت «باطل کردن» را وارد کنید',"confirmText","","text",'required autocomplete="off"')+'<p class="muted">این عملیات نمره‌ها را باطل می‌کند؛ اطلاعات دانش‌آموزان و سوابق حذف نمی‌شوند.</p>',async form=>{
      await api("grades/reset",{method:"POST",body:JSON.stringify({ids,password:form.elements.password.value,confirmText:form.elements.confirmText.value})});
    },"باطل کردن نمرات");
  });
}

function weightedAverage(items){
 const valid=items.filter(g=>Number.isFinite(Number(g.score))&&Number.isFinite(Number(g.coefficient))&&Number(g.coefficient)>0);
 const total=valid.reduce((n,g)=>n+Number(g.coefficient),0);
 return total?valid.reduce((n,g)=>n+Number(g.score)*Number(g.coefficient),0)/total:null;
}
function rankingTable(title,items){
  const rows=items.slice().sort((a,b)=>b.value-a.value).slice(0,10).map((x,i)=>'<tr><td>'+(i+1)+'</td><td>'+esc(x.name)+'</td><td>'+esc(x.className)+'</td><td>'+x.value.toFixed(2)+'</td></tr>');
  return '<div class="panel" style="margin-top:12px"><h4>'+esc(title)+'</h4>'+table(["رتبه","دانش‌آموز","کلاس","معدل"],rows,"هنوز نمره‌ای برای رتبه‌بندی ثبت نشده است.")+'</div>';
 }
 function renderAnalytics(){
 $("#page-actions").innerHTML="";
 $("#page").innerHTML='<div class="filters"><select id="analytics-class"><option value="">همه کلاس‌ها</option>'+state.classes.map(c=>'<option>'+esc(c)+'</option>').join("")+'</select><select id="analytics-subject"><option value="">همه درس‌ها</option>'+state.subjects.map(s=>'<option>'+esc(s.name)+'</option>').join("")+'</select><select id="analytics-student"><option value="">انتخاب دانش‌آموز برای نمودار پیشرفت</option>'+state.students.map(s=>'<option value="'+esc(s.code)+'">'+esc(s.name+" · "+s.className)+'</option>').join("")+'</select></div><div id="analytics-content"></div>';
 const draw=()=>{
  const cl=$("#analytics-class").value,sub=$("#analytics-subject").value,studentCode=$("#analytics-student").value;
  const grades=state.grades.filter(g=>(!cl||g.className===cl)&&(!sub||g.subject===sub));
  const avg=weightedAverage(grades),scoredCodes=new Set(grades.map(g=>g.studentCode));
  const students=state.students.filter(s=>!cl||s.className===cl);
  const withGrades=students.filter(s=>scoredCodes.has(s.code)).length,without=students.length-withGrades;
  const best=grades.filter(g=>Number.isFinite(Number(g.score))).sort((a,b)=>Number(b.score)-Number(a.score))[0]||null;
  const worst=grades.filter(g=>Number.isFinite(Number(g.score))).sort((a,b)=>Number(a.score)-Number(b.score))[0]||null;
  const classA=state.classes.filter(x=>!cl||x===cl).map(name=>({name,value:weightedAverage(grades.filter(g=>g.className===name))})).filter(x=>x.value!==null);
  const subjects=state.subjects.filter(x=>!sub||x.name===sub).map(x=>({name:x.name,value:weightedAverage(grades.filter(g=>g.subject===x.name))})).filter(x=>x.value!==null);
  const studentA=students.map(s=>({name:s.name,className:s.className,code:s.code,value:weightedAverage(grades.filter(g=>g.studentCode===s.code)),count:grades.filter(g=>g.studentCode===s.code).length})).sort((a,b)=>(b.value??-1)-(a.value??-1));
  const studentSubjectRows=students.flatMap(s=>state.subjects.filter(x=>!sub||x.name===sub).map(x=>{
   const list=grades.filter(g=>g.studentCode===s.code&&g.subject===x.name),value=weightedAverage(list);
   return value===null?null:'<tr><td>'+esc(s.name)+'</td><td>'+esc(s.className)+'</td><td>'+esc(x.name)+'</td><td>'+value.toFixed(2)+'</td><td>'+list.length+'</td></tr>';
  }).filter(Boolean));
  const selected=state.students.find(s=>s.code===studentCode);
  const individualCharts=selected?state.subjects.filter(x=>!sub||x.name===sub).map(x=>{
   const list=state.grades.filter(g=>g.studentCode===selected.code&&g.subject===x.name).sort((a,b)=>String(a.examDate||"").localeCompare(String(b.examDate||"")));
   return list.length?lineChart(x.name,list.map((g,i)=>({label:g.examDate?toJalali(g.examDate):"نمره "+(i+1),sort:(g.examDate||"")+"-"+String(i).padStart(3,"0"),value:Number(g.score)}))):"";
  }).join(""):'<div class="empty">برای مشاهده نمودار پیشرفت، یک دانش‌آموز را انتخاب کنید.</div>';
  const overall=state.students.map(s=>({name:s.name,className:s.className,value:weightedAverage(state.grades.filter(g=>g.studentCode===s.code))})).filter(x=>x.value!==null);
   const examGroups=new Map();
   state.grades.forEach(g=>{const k=[g.examName||"بدون نام آزمون",g.subject||"",g.examDate||""].join("||");if(!examGroups.has(k))examGroups.set(k,[]);examGroups.get(k).push(g);});
   const examRanking=[...examGroups.entries()].map(([key,list])=>{
    const [name,subject,date]=key.split("||");
    const ranked=state.students.map(s=>({name:s.name,className:s.className,value:weightedAverage(list.filter(g=>g.studentCode===s.code))})).filter(x=>x.value!==null);
    return '<div class="panel" style="margin-top:16px"><h3>رتبه‌بندی آزمون: '+esc(name)+'</h3><p class="muted">'+esc(subject||"همه درس‌ها")+(date?" · "+esc(toJalali(date)):"")+'</p>'+rankingTable("۱۰ نفر برتر مدرسه",ranked)+state.classes.map(cls=>rankingTable("۱۰ نفر برتر کلاس "+cls,ranked.filter(x=>x.className===cls))).join("")+'</div>';
   }).join("");
   const rankings='<section class="panel" style="margin-top:16px"><h3>رتبه‌بندی معدل کلی</h3><p class="muted">بر اساس میانگین وزنی تمام نمرات ثبت‌شده.</p>'+rankingTable("۱۰ دانش‌آموز برتر کل مدرسه",overall)+state.classes.map(cls=>rankingTable("۱۰ دانش‌آموز برتر کلاس "+cls,overall.filter(x=>x.className===cls))).join("")+'</section><section class="panel" style="margin-top:16px"><h3>رتبه‌بندی آزمون‌ها</h3><p class="muted">برای هر آزمون، ۱۰ نفر برتر مدرسه و ۱۰ نفر برتر هر کلاس.</p>'+(examRanking||'<div class="empty">هنوز آزمونی نمره‌گذاری نشده است.</div>')+'</section>';
   $("#analytics-content").innerHTML=rankings+'<div class="stats"><div class="stat"><small>میانگین وزنی</small><strong>'+(avg===null?"—":avg.toFixed(2)+" / ۲۰")+'</strong></div><div class="stat"><small>دانش‌آموز دارای نمره</small><strong>'+withGrades+'</strong></div><div class="stat"><small>بدون نمره</small><strong>'+without+'</strong></div><div class="stat"><small>بالاترین / پایین‌ترین</small><strong>'+(best===null?"—":Number(best.score).toFixed(2)+" / "+Number(worst.score).toFixed(2))+'</strong><small>'+(best?esc(best.studentName):"")+(worst?" · "+esc(worst.studentName):"")+'</small></div></div>'+'<div class="panel" style="margin-top:14px"><h3>میانگین‌گیر و نمودار کل کلاس</h3><p class="muted">'+(cl?"کلاس "+esc(cl):"مجموع همه کلاس‌ها")+' · میانگین با درنظرگرفتن ضریب نمره‌ها محاسبه می‌شود.</p><div class="stats"><div class="stat"><small>میانگین کل کلاس</small><strong>'+(avg===null?"—":avg.toFixed(2)+" از ۲۰")+'</strong></div><div class="stat"><small>تعداد دانش‌آموزان کلاس</small><strong>'+students.length+'</strong></div><div class="stat"><small>دانش‌آموزان دارای نمره</small><strong>'+withGrades+'</strong></div></div>'+lineChart("نمودار میانگین دانش‌آموزان کلاس",studentA.filter(x=>x.value!==null).map(x=>({label:x.name,value:x.value})))+lineChart("میانگین درس‌های کلاس",subjects.map(x=>({label:x.name,value:x.value})))+'</div>'+lineChart("میانگین کلاس‌ها",classA.map(x=>({label:x.name,value:x.value})))+lineChart("مقایسه میانگین درس‌ها",subjects.map(x=>({label:x.name,value:x.value})))+lineChart("میانگین کلی دانش‌آموزان",studentA.filter(x=>x.value!==null).map(x=>({label:x.name,value:x.value})))+'<div class="panel" style="margin-top:14px"><h3>پیشرفت درسی دانش‌آموز</h3><p class="muted">'+(selected?esc(selected.name+" · "+selected.className):"هنوز دانش‌آموزی انتخاب نشده است")+'</p>'+individualCharts+'</div><div class="panel" style="margin-top:14px"><h3>میانگین هر دانش‌آموز در هر درس</h3>'+table(["دانش‌آموز","کلاس","درس","میانگین","تعداد نمره"],studentSubjectRows,"برای این فیلتر نمره‌ای وجود ندارد.")+'</div>';
 };
 ["analytics-class","analytics-subject","analytics-student"].forEach(id=>$("#"+id).onchange=draw);draw();
}
function renderExams(){
  $("#page-actions").innerHTML=state.user.role==="admin"?'<button class="btn" id="addexam">+ تعریف آزمون</button>':"";
  $("#page").innerHTML=table(["نام آزمون","کلاس","درس","نوع","شاخه علوم","تاریخ","ضریب"],state.exams.map(x=>'<tr><td>'+esc(x.name)+'</td><td>'+esc(x.className)+'</td><td>'+esc(x.subject)+'</td><td>'+esc(x.assessmentType)+'</td><td>'+esc(x.scienceBranch||"—")+'</td><td>'+esc(x.examDate)+'</td><td>'+esc(x.coefficient)+'</td></tr>'));
  $("#addexam")?.addEventListener("click",()=>modal("تعریف آزمون",textField("نام آزمون","name","","text",'required maxlength="120"')+selectField("کلاس",state.classes,"className")+selectField("درس",state.subjects.map(s=>s.name),"subject")+selectField("نوع آزمون",["مستمر","آزمون کتبی","آزمون شفاهی","فعالیت کلاسی","پروژه","امتحان پایانی"],"assessmentType")+selectField("شاخه علوم",["زیست‌شناسی","فیزیک","شیمی","زمین‌شناسی"],"scienceBranch",false)+textField("تاریخ","examDate",new Date().toISOString().slice(0,10),"date") +textField("ضریب","coefficient","1","number",'required min="0.1" max="100" step="0.1"')+textField("توضیحات","description"),async form=>{
    await api("exams",{method:"POST",body:JSON.stringify({name:form.elements.name.value,className:form.elements.className.value,subject:form.elements.subject.value,assessmentType:form.elements.assessmentType.value,scienceBranch:form.elements.scienceBranch.value,examDate:form.elements.examDate.value,coefficient:Number(form.elements.coefficient.value),description:form.elements.description.value})});
  }));
}
function renderTeachers(){
  $("#page-actions").innerHTML='<button class="btn" id="addteacher">+ افزودن معلم</button>';
  $("#page").innerHTML=table(["نام","ایمیل","کلاس‌های مجاز","درس‌های مجاز","وضعیت"],state.teachers.map(t=>'<tr><td>'+esc(t.name)+'</td><td>'+esc(t.email)+'</td><td>'+esc(t.classes.join("، "))+'</td><td>'+esc(t.subjects.join("، "))+'</td><td>'+(t.active?"فعال":"غیرفعال")+'</td></tr>'));
  $("#addteacher").onclick=()=>modal("ایجاد حساب معلم",textField("نام معلم","name","","text",'required maxlength="80"')+textField("ایمیل","email","","email","required")+textField("رمز اولیه (حداقل ۸ کاراکتر)","password","","password",'required minlength="8"')+'<div class="field"><label>کلاس‌های مجاز (انتخاب چندگانه)</label><select name="classes" multiple size="4" required>'+state.classes.map(x=>'<option value="'+esc(x)+'">'+esc(x)+'</option>').join("")+'</select></div><div class="field"><label>درس‌های مجاز (انتخاب چندگانه)</label><select name="subjects" multiple size="8" required>'+state.subjects.map(x=>'<option value="'+esc(x.name)+'">'+esc(x.name)+'</option>').join("")+'</select></div>',async form=>{
    const classes=[...form.elements.classes.selectedOptions].map(x=>x.value),subjects=[...form.elements.subjects.selectedOptions].map(x=>x.value);
    await api("teachers",{method:"POST",body:JSON.stringify({name:form.elements.name.value,email:form.elements.email.value,password:form.elements.password.value,classes,subjects})});
  });
}
function renderReportCard(){
 $("#page-actions").innerHTML='<button class="btn" id="download-report">دریافت تصویر کارنامه</button>';
 const list=state.subjects.filter(s=>s.category!=="زیرشاخه علوم");
 $("#page").innerHTML='<div class="panel"><div class="filters"><select id="report-student"><option value="">انتخاب دانش‌آموز</option>'+state.students.map(s=>'<option value="'+esc(s.code)+'">'+esc(s.name+' · '+s.className)+'</option>').join("")+'</select></div><p class="muted">کارنامه با نمرات ثبت‌شده ساخته می‌شود. تصویر فقط روی دستگاه شما تولید و دانلود می‌شود و روی هاست ذخیره نمی‌شود.</p><div style="overflow:auto;text-align:center"><canvas id="report-canvas" width="1024" height="1448" style="width:min(100%,720px);height:auto;border-radius:12px;border:1px solid #d8deea;background:#fff"></canvas></div></div>';
 const canvas=$("#report-canvas"),ctx=canvas.getContext("2d");
 const draw=()=>{
  const code=$("#report-student").value,s=state.students.find(x=>x.code===code);
  ctx.clearRect(0,0,1024,1448);
  const bg=ctx.createLinearGradient(0,0,1024,1448);bg.addColorStop(0,"#f9fbff");bg.addColorStop(1,"#e9f0ff");ctx.fillStyle=bg;ctx.fillRect(0,0,1024,1448);
  ctx.strokeStyle="#c18a24";ctx.lineWidth=12;ctx.strokeRect(20,20,984,1408);ctx.strokeStyle="#10254b";ctx.lineWidth=4;ctx.strokeRect(34,34,956,1380);
  ctx.textAlign="center";ctx.fillStyle="#10254b";ctx.font="bold 34px Vazirmatn,Tahoma";ctx.fillText("کارنامه تحصیلی",512,105);
  ctx.font="bold 22px Vazirmatn,Tahoma";ctx.fillText("مدرسه هدف برتر · دوره متوسطه",512,148);
  ctx.font="18px Vazirmatn,Tahoma";ctx.fillText("سال تحصیلی ۱۴۰۵–۱۴۰۶",512,184);
  ctx.textAlign="right";ctx.font="bold 21px Vazirmatn,Tahoma";ctx.fillText("نام دانش‌آموز: "+(s?s.name:"—"),950,248);ctx.fillText("کلاس: "+(s?s.className:"—"),480,248);
  ctx.font="16px Vazirmatn,Tahoma";ctx.fillStyle="#46536b";ctx.fillText("کد دانش‌آموزی: "+(s?s.code:"—"),950,285);
  const top=330,headerH=58,rowH=Math.min(49,760/Math.max(list.length,1)),cols=[940,690,490,290,70],widths=[0,250,200,200,220];
  ctx.fillStyle="#10254b";ctx.fillRect(48,top,928,headerH);ctx.fillStyle="#fff";ctx.font="bold 18px Vazirmatn,Tahoma";ctx.textAlign="center";
  ["ردیف","نام درس","نمره مستمر","نمره پایانی","معدل درس"].forEach((t,i)=>ctx.fillText(t,(cols[i]+(i===0?0:cols[i-1]))/2,top+37));
  const grades=s?state.grades.filter(g=>g.studentCode===s.code):[];
  const avgFor=arr=>{let sum=0,w=0;arr.forEach(g=>{const v=Number(g.score),k=Number(g.coefficient)||1;if(Number.isFinite(v)){sum+=v*k;w+=k;}});return w?sum/w:null;};
  list.forEach((sub,i)=>{
   const y=top+headerH+i*rowH;ctx.fillStyle=i%2?"#edf2fb":"#fff";ctx.fillRect(48,y,928,rowH);ctx.strokeStyle="#aab8cf";ctx.lineWidth=1;ctx.strokeRect(48,y,928,rowH);
   const gs=grades.filter(g=>g.subject===sub.name),cont=gs.filter(g=>/مستمر|فعالیت کلاسی/i.test(g.assessmentType||"")),finals=gs.filter(g=>/پایانی|کتبی|امتحان/i.test(g.assessmentType||""));
   const vals=[String(i+1),sub.name,avgFor(cont),avgFor(finals),avgFor(gs)];
   ctx.fillStyle="#172b50";ctx.font="bold 17px Vazirmatn,Tahoma";ctx.textAlign="center";
   const centers=[940,800,590,390,160];vals.forEach((v,j)=>ctx.fillText(j<2?v:(v===null?"—":v.toFixed(2)),centers[j],y+rowH/2+7));
  });
  const tableEnd=top+headerH+list.length*rowH+22,overall=avgFor(grades),same=state.students.filter(st=>!s||st.className===s.className).map(st=>({code:st.code,avg:avgFor(state.grades.filter(g=>g.studentCode===st.code))})).filter(x=>x.avg!==null).sort((a,b)=>b.avg-a.avg),rank=s?same.findIndex(x=>x.code===s.code)+1:0;
  const boxY=Math.min(tableEnd,1120);
  ctx.fillStyle="#10254b";ctx.font="bold 20px Vazirmatn,Tahoma";ctx.textAlign="center";
  const summary=[["معدل کل",overall===null?"—":overall.toFixed(2)+" از ۲۰"],["رتبه در کلاس",rank?rank+" از "+same.length:"—"],["وضعیت قبولی",overall===null?"بدون نمره":overall>=10?"قبول":"نیازمند بررسی"]];
  summary.forEach((x,i)=>{const x0=60+i*305;ctx.fillStyle="#fff";ctx.strokeStyle="#c18a24";ctx.lineWidth=4;ctx.fillRect(x0,boxY,285,105);ctx.strokeRect(x0,boxY,285,105);ctx.fillStyle="#10254b";ctx.fillText(x[0],x0+142,boxY+35);ctx.font="bold 23px Vazirmatn,Tahoma";ctx.fillText(x[1],x0+142,boxY+75);ctx.font="bold 20px Vazirmatn,Tahoma";});
  ctx.fillStyle="#10254b";ctx.textAlign="right";ctx.font="bold 20px Vazirmatn,Tahoma";ctx.fillText("توضیحات:",950,Math.min(boxY+165,1320));ctx.strokeStyle="#9eacc1";ctx.beginPath();ctx.moveTo(70,Math.min(boxY+205,1360));ctx.lineTo(950,Math.min(boxY+205,1360));ctx.stroke();
  ctx.font="bold 19px Vazirmatn,Tahoma";ctx.textAlign="center";ctx.fillText("امضای مدیر مدرسه",760,Math.min(boxY+270,1400));ctx.fillText("امضای معلم",260,Math.min(boxY+270,1400));
  if(!s){ctx.fillStyle="#66758d";ctx.font="24px Vazirmatn,Tahoma";ctx.fillText("برای مشاهده کارنامه، یک دانش‌آموز انتخاب کنید",512,800);}
 };
 $("#report-student").onchange=draw;draw();
 $("#download-report").onclick=()=>{if(!$("#report-student").value){notify("ابتدا دانش‌آموز را انتخاب کنید.","error");return;}const a=document.createElement("a");a.download="کارنامه-"+($("#report-student").selectedOptions[0]?.textContent||"دانش‌آموز")+".png";a.href=canvas.toDataURL("image/png");a.click();};
}
function renderAI(){
  $("#page-actions").innerHTML="";
  if(window.AIApp)window.AIApp.render($("#page"),{api,esc,notify,lineChart,toJalali,table});
  else $("#page").innerHTML='<div class="empty">بخش هوش مصنوعی بارگذاری نشد.</div>';
}
function render(){
  const titles={overview:"نمای کلی",students:"مدیریت دانش‌آموزان",grades:"ثبت و مدیریت نمرات",exams:"آزمون‌ها",analytics:"میانگین‌گیر و نمودار",ai:"هوش مصنوعی (AI)",report:"کارنامه‌ساز",teachers:"مدیریت معلمان",classes:"کلاس‌ها و درس‌ها"};
  $("#page").onclick=null;$("#page-title").textContent=titles[state.tab]||"نمره‌یار";$("#page-actions").innerHTML="";
  if(state.tab==="ai")return renderAI();
  if(state.tab==="overview"){
    const cls=state.classes,admin=state.user&&state.user.role==="admin";
    $("#page").innerHTML='<section class="panel overview-hero"><h3 class="welcome-title">به نمره‌یار خوش آمدید</h3><p class="muted">کلاس و درس را انتخاب کنید، دانش‌آموزان را مدیریت کنید و نمره‌ها را ثبت کنید.</p><p class="muted">اطلاعات از Airtable دریافت می‌شود و پس از ثبت، دائمی خواهد بود.</p></section>'+
      (cls.length?'<div class="class-deck overview-deck" aria-label="کلاس‌های فعال">'+cls.map((x,i)=>classCard(x,i,true)).join("")+'</div>':'')+
      '<div class="panel"><h3>دسترسی سریع</h3><div class="quick-grid">'+
        '<button type="button" class="quick-card" data-goto="students">مدیریت دانش‌آموزان<small>جست‌وجو، ویرایش و افزودن دانش‌آموز</small><b>رفتن ←</b></button>'+
        (admin?'<button type="button" class="quick-card" data-goto="teachers">مدیریت معلمان<small>ایجاد حساب و تعیین دسترسی معلمان</small><b>رفتن ←</b></button>':'')+
        '<button type="button" class="quick-card" data-goto="grades">ثبت و مشاهده نمرات<small>ثبت نمره با ضریب، تاریخ شمسی و شاخه علوم</small><b>رفتن ←</b></button>'+
        '<button type="button" class="quick-card" data-goto="analytics">میانگین‌گیر و نمودار<small>میانگین وزنی، رتبه‌بندی و نمودار پیشرفت</small><b>رفتن ←</b></button>'+
        '<button type="button" class="quick-card ai-quick" data-goto="ai">هوش مصنوعی (AI)<small>تحلیل نمرات، نقاط قوت و ضعف و توصیه‌های آموزشی با Gemini</small><b>رفتن ←</b></button>'+
        '<button type="button" class="quick-card" data-goto="report">کارنامه‌ساز<small>ساخت و دانلود تصویر کارنامه</small><b>رفتن ←</b></button>'+
      '</div></div>'+
      '<div class="panel"><h3>کلاس‌های فعال</h3>'+(cls.length?cls.map(x=>'<span class="pill">'+esc(x)+'</span>').join(""):'<p class="muted">فهرست کلاس‌ها از Airtable دریافت نشد.</p>')+'<p class="muted" style="margin-top:10px">هیچ نام یا نمره فرضی ساخته نشده است؛ همه اطلاعات از Airtable خوانده می‌شود.</p></div>';
    $("#page").onclick=e=>{
      const jump=e.target.closest("[data-jump-class]");
      if(jump){
        const name=jump.dataset.jumpClass;
        goTab("grades");
        const sel=$("#grade-class");
        if(sel){sel.value=name;sel.dispatchEvent(new Event("change"));}
        return;
      }
      const go=e.target.closest("[data-goto]");
      if(go)goTab(go.dataset.goto);
    };
    return;
  }
  if(state.tab==="students")return renderStudents();
  if(state.tab==="grades")return renderGrades();
  if(state.tab==="analytics")return renderAnalytics();
   if(state.tab==="report")return renderReportCard();
  if(state.tab==="exams")return renderExams();
  if(state.tab==="teachers")return renderTeachers();
  if(state.tab==="classes"){
    $("#page").innerHTML='<div class="panel"><h3>کلاس‌های فعال</h3>'+state.classes.map(x=>'<span class="pill">'+esc(x)+'</span> ').join("")+'<h3>درس‌های فعال</h3>'+table(["نام درس","گروه","درس مادر"],state.subjects.map(x=>'<tr><td>'+esc(x.name)+'</td><td>'+esc(x.category||"عمومی")+'</td><td>'+esc(x.parentSubject||"—")+'</td></tr>'))+'</div>';return;
  }
}
// همیشه صفحه ورود نمایش داده شود؛ نشست قبلی خودکار وارد پنل نمی‌شود.
state.user=null;
$("#app").classList.add("hidden");
$("#student-portal")?.remove();
$("#userbar").classList.add("hidden");
$("#loginbox").classList.remove("hidden");
api("logout",{method:"POST"}).catch(()=>{});

// تبدیل ارقام لاتین متون نمایشی به ارقام فارسی، بدون دست‌زدن به مقادیر فرم‌ها و کدها
const faObserver=new MutationObserver(muts=>{
  for(const m of muts){
    for(const n of m.addedNodes){
      if(n.nodeType===1)persianize(n);
      else if(n.nodeType===3&&n.parentNode){
        const tag=n.parentNode.nodeName||"";
        if(!/^(SCRIPT|STYLE|TEXTAREA|INPUT|NOSCRIPT)$/.test(tag)&&!/no-fa-digits/.test(n.parentNode.className||"")&&/[0-9]/.test(n.nodeValue))n.nodeValue=toFaDigitsText(n.nodeValue);
      }
    }
  }
});
faObserver.observe(document.body,{childList:true,subtree:true});
persianize(document.body);
