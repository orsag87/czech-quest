/* ============================================================================
   NATASHA'S CZECH QUEST — ENGINE (app.js)
   All learning logic lives here. Content lives in content.js.
   ========================================================================== */

const LEVELS = ["A1","A2","B1","B2","C1","C2"];
const LEARNER = "Natasha";
const LEVEL_NAMES = { A1:"beginner", A2:"elementary", B1:"intermediate", B2:"upper-intermediate", C1:"advanced", C2:"mastery" };
const LEVEL_COLOR = {
  A1:["#58CC02","#E5F8D2"], A2:["#1CB0F6","#DDF4FF"], B1:["#FF9600","#FFF0D5"],
  B2:["#CE82FF","#F5E4FF"], C1:["#FF4B4B","#FFE0E0"], C2:["#FFC800","#FFF5CC"]
};
const XP_PER_CORRECT = { A1:10, A2:15, B1:20, B2:25, C1:30, C2:35 };
const DAILY_GOAL_XP = 60;
const LEITNER_DAYS = [0, 1, 3, 7, 16, 35]; // interval by box (days)

/* ===== STATE ===== */
const DEFAULTS = {
  level:"A2", xp:0, streak:0, lastDate:null,
  stars:{}, recent:{}, miss:{}, seen:{},
  vocab:{},            // cz -> {en, box, due, reps, correct, wrong}
  bossPassed:{},       // level -> true
  badges:{},           // badgeId -> earned timestamp
  placed:false,        // has she done (or skipped) the placement test
  dayXp:0, dayKey:null, // daily-goal tracking
  freezes:2,           // streak freezes banked (a missed day auto-consumes one)
  lessonsDone:{},      // grammar-lesson id -> true (practiced)
  suit:"none",         // which Ježek outfit is worn
  mute:false           // sound effects off
};
let S = clone(DEFAULTS);
function clone(o){ return JSON.parse(JSON.stringify(o)); }
function load(){
  try{
    const r = localStorage.getItem("czQuestV2");
    if(r){ S = Object.assign(clone(DEFAULTS), JSON.parse(r)); return; }
    // migrate from v1 if present
    const old = localStorage.getItem("czQuest");
    if(old){ const o = JSON.parse(old); S = Object.assign(clone(DEFAULTS), o); S.placed = true; save(); }
  }catch(e){}
}
function save(){ try{ localStorage.setItem("czQuestV2", JSON.stringify(S)); }catch(e){} }

/* ===== BADGES ===== */
const BADGES = {
  first:      { icon:"🌱", name:"First steps",   desc:"Finished your first lesson" },
  streak3:    { icon:"🔥", name:"On a roll",      desc:"3-day streak" },
  streak7:    { icon:"⚡", name:"Unstoppable",    desc:"7-day streak" },
  perfect:    { icon:"💯", name:"Flawless",       desc:"A perfect 100% round" },
  words25:    { icon:"📚", name:"Word collector", desc:"25 words learned" },
  words100:   { icon:"🦉", name:"Vocabulary owl", desc:"100 words mastered" },
  boss:       { icon:"🏅", name:"Checkpoint!",    desc:"Passed a Boss checkpoint" },
  c1:         { icon:"👑", name:"Advanced",       desc:"Reached level C1" }
};
function award(id){
  if(S.badges[id]) return null;
  S.badges[id] = Date.now(); save();
  return BADGES[id];
}

/* ===== GLOSS / VOCAB INDEX (built once from all stories) ===== */
const GLOSS_RE = /\[([^|\]]+)\|([^\]]+)\]/g;
const VOCAB_INDEX = {};        // cz -> {en, level, kind}
const VOCAB_BY_LEVEL = {};     // level -> [cz, ...]

/* A gloss is a WORD if the Czech side is a single token, otherwise a PHRASE
   ("dívám na", "podle mého názoru"). Word review and word match are strictly
   words; phrases get their own review lane. */
function isPhrase(cz){ return /\s/.test((cz||"").trim()); }
function isWord(cz){ return !isPhrase(cz); }

/* Sentence-initial capitals are an artifact of where the word appeared in the
   story, not real orthography — and in match/review they leak the answer
   (capital lines up with capital). Strip them for DISPLAY only, on both sides,
   keeping genuine proper nouns and the English pronoun "I". */
const PROPER = new Set(["Vánoce","Ježíšek","Štědrý den","Karlův most","Pražský hrad",
  "Staroměstském náměstí","Pražané","Praha","Praze","Prahy","Čechy","Česko","Evropa"]);
function deCap(s){ return s ? s.charAt(0).toLowerCase()+s.slice(1) : s; }
function showCz(cz){ return PROPER.has(cz) ? cz : deCap(cz); }
function showEn(cz, en){
  if(PROPER.has(cz)) return en;
  const first = (en||"").split(/\s+/)[0] || "";
  if(first === "I" || first === "I'm" || first === "I'd" || first === "I've") return en;
  if(first.length>1 && first.slice(1) !== first.slice(1).toLowerCase()) return en;  // acronym / inner caps
  return deCap(en);
}

(function buildVocabIndex(){
  STORIES.forEach(s=>{
    let m; GLOSS_RE.lastIndex = 0;
    while((m = GLOSS_RE.exec(s.text))){
      const cz = m[1].trim(), en = m[2].trim();
      if(!VOCAB_INDEX[cz]){ VOCAB_INDEX[cz] = { en, level:s.level, kind: isPhrase(cz)?"phrase":"word" }; (VOCAB_BY_LEVEL[s.level] ||= []).push(cz); }
    }
  });
})();

/* ===== HELPERS ===== */
function applyLevelColor(){
  const c = LEVEL_COLOR[S.level] || LEVEL_COLOR.A2;
  document.documentElement.style.setProperty("--lvl", c[0]);
  document.documentElement.style.setProperty("--lvl-tint", c[1]);
  // darker shade for the 3D "button edge", and a readable text colour on top of the level colour
  const n=parseInt(c[0].slice(1),16), r=n>>16&255, g=n>>8&255, b=n&255;
  const dk=v=>Math.round(v*0.78).toString(16).padStart(2,"0");
  document.documentElement.style.setProperty("--lvl-dark", "#"+dk(r)+dk(g)+dk(b));
  const lin=v=>{ v/=255; return v<=0.03928 ? v/12.92 : Math.pow((v+0.055)/1.055,2.4); };
  const lum=0.2126*lin(r)+0.7152*lin(g)+0.0722*lin(b);
  document.documentElement.style.setProperty("--on-lvl", lum>0.5 ? "#3C3C3C" : "#FFFFFF");
}
function plainText(t){ return t.replace(GLOSS_RE, "$1"); }
function renderStory(t){ return t.replace(GLOSS_RE, (m,cz,en)=>`<span class="gloss">${cz}<span class="pop">${en}</span></span>`); }
function buildGlossary(t){
  const out=[], seen=new Set(); let m; GLOSS_RE.lastIndex=0;
  while((m=GLOSS_RE.exec(t))){ const cz=m[1].trim(); if(!seen.has(cz.toLowerCase())){ seen.add(cz.toLowerCase()); out.push([cz, m[2].trim()]); } }
  return out;
}
function starString(n){ let s=""; for(let i=0;i<3;i++) s += i<n ? "★" : '<span class="off">★</span>'; return s; }
/* Accent-insensitive: strips diacritics so "vysetril" still matches "vyšetřil".
   The feedback still SHOWS the correctly-accented answer, so she learns the spelling. */
function norm(s){ return (s||"").toLowerCase().trim().normalize("NFD").replace(/[̀-ͯ]/g,"").replace(/[.,!?;:„“"]/g,"").replace(/\s+/g," "); }
function todayKey(){ return new Date().toDateString(); }
function daysBetween(aStr,bStr){ const a=new Date(aStr); a.setHours(0,0,0,0); const b=new Date(bStr); b.setHours(0,0,0,0); return Math.round((b-a)/864e5); }
/* Advance the daily streak for ANY completed activity (story/review/match/boss/practice).
   A missed day auto-consumes a banked freeze instead of resetting; earns a freeze every 7 days. */
function markActivity(){
  const today=todayKey();
  if(S.lastDate===today){ S._streakEvent="same"; return; }   // already counted today
  if(!S.lastDate){ S.streak=1; S.lastDate=today; S._streakEvent="up"; return; }
  const gap=daysBetween(S.lastDate, today);
  if(gap<=0){ S._streakEvent="same"; return; }               // clock oddity
  if(gap===1){ S.streak++; S._streakEvent="up"; }
  else {
    const missed=gap-1;
    if((S.freezes||0)>=missed){ S.freezes-=missed; S.streak++; S._streakEvent="froze"; }
    else { S.streak=1; S._streakEvent="reset"; }
  }
  S.lastDate=today;
  if(S.streak>0 && S.streak%7===0) S.freezes=Math.min((S.freezes||0)+1, 3); // earn a freeze weekly (cap 3)
}
function levelIdx(l){ return LEVELS.indexOf(l); }
function storiesAt(l){ return STORIES.filter(s=>s.level===l).sort((a,b)=>(a.diff||0)-(b.diff||0)); }
function lessonsAt(l){ return (window.LESSONS||[]).filter(x=>x.level===l).sort((a,b)=>(a.diff||0)-(b.diff||0)); }
function langBank(l){ const out=[]; lessonsAt(l).forEach(x=>(x.practice||[]).forEach(q=>out.push(q))); return out; }
const VIEWS = ["home","reading","quiz","lesson","results","placement","match"];
function show(id){ clearFooterFb(); document.body.classList.toggle("onhome", id==="home"); VIEWS.forEach(v=>document.getElementById(v).classList.toggle("hidden", v!==id)); }

/* ===== VOCAB / SRS ===== */
function enrollWord(cz, box){
  const info = VOCAB_INDEX[cz]; if(!info) return;
  if(!S.vocab[cz]){ S.vocab[cz] = { en:info.en, box:box||0, due:Date.now()+LEITNER_DAYS[box||0]*864e5, reps:0, correct:0, wrong:0, added:Date.now() }; }
}
function reviewWord(cz, correct){
  const v = S.vocab[cz]; if(!v) return;
  v.reps++;
  if(correct){ v.correct++; v.box = Math.min(v.box+1, 5); }
  else { v.wrong++; v.box = Math.max(v.box-1, 0); }
  v.due = Date.now() + (correct ? LEITNER_DAYS[v.box]*864e5 : 6*36e5); // wrong -> ~6h
}
function dueAll(){ const now=Date.now(); return Object.keys(S.vocab).filter(cz=>S.vocab[cz].due<=now); }
/* Word review is strictly WORDS. Phrases live in their own review lane so a
   "word review" never quizzes a five-word sentence. */
function dueWords(){ return dueAll().filter(isWord); }
function duePhrases(){ return dueAll().filter(isPhrase); }
function vocabStats(){
  const keys=Object.keys(S.vocab); let learning=0, mastered=0;
  keys.forEach(cz=>{ if(S.vocab[cz].box>=4) mastered++; else learning++; });
  return { total:keys.length, learning, mastered };
}
/* Build a multiple-choice question for a vocab item.
   - Distractors are drawn from the SAME kind (word vs phrase), so a one-word
     question never sits next to a five-word option that gives itself away.
   - Options render through showEn(), so capitalisation is not a matching clue.
   - Safe for words she hasn't enrolled yet (targeted practice generates these). */
function vocabQuestion(cz){
  const v = S.vocab[cz], info = VOCAB_INDEX[cz] || {};
  const rawEn = (v && v.en) || info.en || "";
  if(!rawEn) return null;
  const kind = isPhrase(cz) ? "phrase" : "word";
  const correct = showEn(cz, rawEn);
  const used = new Set([norm(correct)]);
  const pool = Object.keys(VOCAB_INDEX).filter(w => w!==cz && VOCAB_INDEX[w].kind===kind);
  const distractors=[];
  while(distractors.length<2 && pool.length){
    const w = pool.splice(Math.floor(Math.random()*pool.length),1)[0];
    const d = showEn(w, VOCAB_INDEX[w].en);
    if(!used.has(norm(d))){ distractors.push(d); used.add(norm(d)); }
  }
  if(!distractors.length) return null;
  const opts = shuffle([correct, ...distractors]);
  return { q:`Co znamená „${showCz(cz)}"?`, opts, a:opts.indexOf(correct), skill:"vocab-daily", _vocab:cz };
}
function shuffle(a){ a=a.slice(); for(let i=a.length-1;i>0;i--){ const j=Math.floor(Math.random()*(i+1)); [a[i],a[j]]=[a[j],a[i]]; } return a; }

/* ===== FEEDBACK BANNER, SOUND, OUTFITS (v3 skin) ===== */
function clearFooterFb(){
  const f=document.getElementById("footer"); if(!f) return;
  f.classList.remove("fb-ok","fb-no"); document.body.classList.remove("fb");
  const m=document.getElementById("footerMsg"); if(m) m.innerHTML="";
}
function footerFb(ok, html){
  const f=document.getElementById("footer");
  f.classList.remove("fb-ok","fb-no"); void f.offsetWidth; f.classList.add(ok?"fb-ok":"fb-no");
  document.getElementById("footerMsg").innerHTML=html;
  document.body.classList.add("fb");
}
let _ac=null;
function sfx(kind){
  if(S.mute) return;
  try{
    _ac=_ac||new (window.AudioContext||window.webkitAudioContext)();
    if(_ac.state==="suspended") _ac.resume();
    const t=_ac.currentTime;
    const seq = kind==="ok"  ? [[659,0],[880,.09]]
              : kind==="no"  ? [[196,0],[147,.13]]
              : kind==="win" ? [[523,0],[659,.1],[784,.2],[1047,.32]]
              : [];
    seq.forEach(([f,d])=>{
      const o=_ac.createOscillator(), g=_ac.createGain();
      o.type = kind==="no" ? "sawtooth" : "triangle"; o.frequency.value=f;
      g.gain.setValueAtTime(0.0001,t+d); g.gain.exponentialRampToValueAtTime(kind==="no"?0.10:0.18,t+d+0.015); g.gain.exponentialRampToValueAtTime(0.0001,t+d+0.24);
      o.connect(g); g.connect(_ac.destination); o.start(t+d); o.stop(t+d+0.26);
    });
  }catch(e){}
}
const SUITS = [
  { id:"none",    icon:"🦔", name:"Classic",     need:null },
  { id:"scarf",   icon:"🧣", name:"Scarf",       need:"streak3", hint:"3-day streak" },
  { id:"glasses", icon:"🤓", name:"Specs",       need:"words25", hint:"25 words learned" },
  { id:"party",   icon:"🥳", name:"Party hat",   need:"perfect", hint:"a perfect round" },
  { id:"crown",   icon:"👑", name:"Crown",       need:"boss",    hint:"pass a Boss checkpoint" }
];
function suitUnlocked(s){ return !s.need || !!S.badges[s.need]; }
function applySuit(){
  const el=document.getElementById("mascot"); if(!el) return;
  const cur=SUITS.find(x=>x.id===S.suit);
  el.setAttribute("data-suit", cur && suitUnlocked(cur) ? cur.id : "none");
}
function renderSuitRow(){
  document.getElementById("suitRow").innerHTML = SUITS.map(s=>{
    const ok=suitUnlocked(s);
    return `<button class="suitbtn ${s.id===S.suit?'sel':''} ${ok?'':'locked'}" ${ok?`onclick="pickSuit('${s.id}')"`:'disabled'} title="${ok?s.name:'Unlock: '+s.hint}"><span class="i">${ok?s.icon:'🔒'}</span><span class="n">${ok?s.name:s.hint}</span></button>`;
  }).join("");
  document.getElementById("muteBtn").textContent = S.mute ? "🔇 Sounds off" : "🔊 Sounds on";
}
function pickSuit(id){ S.suit=id; save(); applySuit(); renderSuitRow(); mascot("happy","Líbí se mi to! 😄"); }
function toggleMute(){ S.mute=!S.mute; save(); renderSuitRow(); if(!S.mute) sfx("ok"); }

/* ===== MASCOT ===== */
let mascotTimer=null;
function mascot(mood, text, sticky){
  const el=document.getElementById("mascot"), bubble=document.getElementById("mascotBubble");
  if(!el) return;
  el.setAttribute("data-mood", mood||"idle");
  if(text){ bubble.textContent=text; bubble.classList.add("show"); }
  else bubble.classList.remove("show");
  el.classList.remove("pop"); void el.offsetWidth; el.classList.add("pop");
  clearTimeout(mascotTimer);
  if(text && !sticky) mascotTimer=setTimeout(()=>{ bubble.classList.remove("show"); el.setAttribute("data-mood","idle"); }, 3200);
}

/* ===== CONFETTI (no deps) ===== */
function confetti(){
  const c=document.getElementById("fx"); if(!c) return;
  const ctx=c.getContext("2d"); c.width=innerWidth; c.height=innerHeight;
  const cols=["#58CC02","#1CB0F6","#FF9600","#CE82FF","#FF4B4B","#FFC800"];
  const N=130, P=[];
  for(let i=0;i<N;i++) P.push({x:Math.random()*c.width, y:-20-Math.random()*c.height*0.3, r:5+Math.random()*7, c:cols[i%cols.length], vy:2+Math.random()*4, vx:-2+Math.random()*4, a:Math.random()*6.28, va:-0.2+Math.random()*0.4});
  let frames=0;
  c.classList.add("show");
  (function tick(){
    ctx.clearRect(0,0,c.width,c.height); frames++;
    P.forEach(p=>{ p.x+=p.vx; p.y+=p.vy; p.a+=p.va; p.vy+=0.04;
      ctx.save(); ctx.translate(p.x,p.y); ctx.rotate(p.a); ctx.fillStyle=p.c;
      ctx.fillRect(-p.r/2,-p.r/2,p.r,p.r*0.6); ctx.restore(); });
    if(frames<160) requestAnimationFrame(tick);
    else { ctx.clearRect(0,0,c.width,c.height); c.classList.remove("show"); }
  })();
}

/* ===== HUD + HOME ===== */
function rollDay(){ if(S.dayKey!==todayKey()){ S.dayKey=todayKey(); S.dayXp=0; } }
function dailyRing(){
  rollDay();
  const pct=Math.min(1, S.dayXp/DAILY_GOAL_XP);
  const r=13, circ=2*Math.PI*r, off=circ*(1-pct);
  return `<svg class="ring" viewBox="0 0 32 32" aria-hidden="true">
    <circle cx="16" cy="16" r="${r}" class="ring-bg"></circle>
    <circle cx="16" cy="16" r="${r}" class="ring-fg" style="stroke-dasharray:${circ};stroke-dashoffset:${off}"></circle>
    <text x="16" y="20" text-anchor="middle" class="ring-t">${pct>=1?"✓":Math.round(pct*100)}</text></svg>`;
}
function renderHud(){
  applyLevelColor();
  document.getElementById("hudLevel").textContent = S.level+" ⚙";
  document.getElementById("hudStreak").innerHTML = `🔥 ${S.streak}<small>${S.streak===1?"den":"dnů"}</small>`;
  document.getElementById("hudXp").innerHTML = `★ ${S.xp}<small>XP</small>`;
  document.getElementById("hudGoal").innerHTML = dailyRing();
  applySuit();
}
function strongRounds(){ return (S.recent[S.level]||[]).filter(a=>a>=0.85).length; }
function weakSkills(){ return Object.keys(S.miss).filter(k=>S.miss[k]>=2); }
function levelComplete(l){ const ss=storiesAt(l); return ss.length>0 && ss.every(s=>S.stars.hasOwnProperty(s.id)); }
function bossAvailable(){
  const l=S.level;
  if(S.bossPassed[l]) return false;
  if(levelIdx(l)>=LEVELS.length-1) return false;        // no boss past top
  const ss=storiesAt(l); if(ss.length<2) return false;
  const done=ss.filter(s=>S.stars.hasOwnProperty(s.id)).length;
  return done>=Math.min(3, ss.length);                  // unlock after 3 (or all) done
}

function renderHome(){
  renderHud();
  const hour=new Date().getHours();
  const greet = hour<11?"Dobré ráno" : hour<18?"Ahoj" : "Dobrý večer";
  const doneToday = S.lastDate===todayKey();
  let sub;
  if(doneToday) sub = S.streak>0 ? `Day ${S.streak} done today — nice work. 🔥` : "Nice work today!";
  else if(S.streak>0) sub = `Keep your ${S.streak}-day streak alive today, ${LEARNER}! 🔥`;
  else sub = S.xp>0 ? "Welcome back — let's keep learning Czech." : "Let's learn some Czech together.";
  const freezeLine = (S.freezes>0 && !doneToday && S.streak>0)
    ? `<div class="sub" style="margin-top:3px">🛡️ ${S.freezes} streak freeze${S.freezes>1?'s':''} banked — one missed day won't break it.</div>` : "";
  document.getElementById("welcome").innerHTML = `<div class="hi">${greet}, ${LEARNER} 👋</div><div class="sub">${sub}</div>${freezeLine}`;

  // dynamic cards: SRS review, weak spots, boss
  let cards="";
  // Gate on the COMBINED due count, then show each lane that has anything in it.
  // Gating each lane at 4 independently would hide BOTH cards for splits like
  // 3 words + 3 phrases — 6 items due and no way to review any of them, which is
  // a regression on the single-pool behaviour this replaced.
  const due=dueWords(), duePh=duePhrases();
  if(due.length + duePh.length >= 4){
    if(due.length){
      cards += `<div class="review srs"><h3>🧠 Slovíčka na opakování · Word review</h3><div class="desc">${due.length} single word${due.length>1?"s are":" is"} due — a quick spaced-repetition round keeps them locked in.</div><button class="btn small" style="background:var(--sage)" onclick="startSrs()">Opakovat (${Math.min(due.length,8)}) · Review</button></div>`;
    }
    if(duePh.length){
      cards += `<div class="review srs"><h3>🗣️ Fráze na opakování · Phrase review</h3><div class="desc">${duePh.length} phrase${duePh.length>1?"s and set expressions are":" is"} due — these are learned as whole units, not word by word.</div><button class="btn small" style="background:var(--sage)" onclick="startPhraseReview()">Opakovat (${Math.min(duePh.length,8)}) · Review</button></div>`;
    }
  }
  if(bossAvailable()){
    const nxt=LEVELS[levelIdx(S.level)+1];
    cards += `<div class="review boss"><h3>🏆 Boss checkpoint · ${S.level}</h3><div class="desc">You've done the ${S.level} stories. Pass this mixed challenge (80%+) to certify ${S.level} and unlock ${nxt}.</div><button class="btn small bossbtn" onclick="startBoss()">Přijmout výzvu · Take the challenge</button></div>`;
  }
  const weak=weakSkills();
  if(weak.length){
    cards += `<div class="review"><h3>🎯 Slabá místa · Review</h3><div class="desc">Things to shore up, based on what's been missed. Each one opens a lesson and then a real drill — get 70%+ and it clears off this list.</div>${
      weak.map(k=>{
        const cnt=practiceSet(k, PRACTICE_N).length;   // pure — enrollment happens in startPractice
        return `<div class="weakrow"><div class="wn">${SKILLS[k].name}<small>missed ${S.miss[k]}× · ${cnt} cvičení ready</small></div><button class="btn small" style="background:var(--gold)" onclick="openLesson('${k}')">Procvičit</button></div>`;
      }).join("")
    }</div>`;
  }
  document.getElementById("reviewBox").innerHTML = cards;

  // always-available practice: word match
  document.getElementById("practiceBox").innerHTML = matchAvailable()
    ? `<div class="review practice"><h3>🃏 Spojování slovíček · Word match</h3><div class="desc">Quick recap — match recent Czech words to their English. Jump in anytime.</div><button class="btn small" style="background:var(--lvl)" onclick="startMatch()">Hrát · Play</button></div>`
    : "";

  // level card
  document.getElementById("lvlTitle").textContent = `Úroveň ${S.level} · ${LEVEL_NAMES[S.level]}`;
  const idx=levelIdx(S.level), top=idx>=LEVELS.length-1;
  document.getElementById("lvlGoal").textContent = top ? "nejvyšší úroveň" : "boss + 3× 85 % → výš";
  const sr=Math.min(strongRounds(),3); let dots="";
  for(let i=0;i<3;i++) dots+=`<div class="dot ${i<sr?'on':''}"></div>`;
  document.getElementById("lvlDots").innerHTML = dots;
  document.getElementById("lvlHint").textContent = top
    ? "Top level — keep her sharp; reviews and boss rounds keep it challenging."
    : `Strong rounds: ${sr}/3. Ace the Boss checkpoint or score 85%+ three times to reach ${LEVELS[idx+1]}.`;

  // vocab mastery strip
  const vs=vocabStats();
  document.getElementById("vocabStrip").innerHTML = vs.total
    ? `<div class="vstrip"><span>📖 Slovíčka</span><b>${vs.total}</b> learned · <b>${vs.mastered}</b> mastered · <b>${vs.learning}</b> learning</div>` : "";

  // badges
  const earned=Object.keys(S.badges);
  document.getElementById("badgeStrip").innerHTML = earned.length
    ? `<div class="sechead" style="margin-top:6px">Odznaky · Badges</div><div class="badges">${earned.map(id=>`<div class="badge" title="${BADGES[id].desc}">${BADGES[id].icon}<span>${BADGES[id].name}</span></div>`).join("")}</div>` : "";

  // grammar lessons (Language Lab) — only where lessons exist for this level
  const lessons=lessonsAt(S.level);
  document.getElementById("lessonSec").innerHTML = lessons.length
    ? `<div class="sechead">Lekce · Grammar &amp; language</div>` + lessons.map(l=>{
        const done=!!S.lessonsDone[l.id];
        return `<div class="story-card ${done?'done':''}" onclick="openGrammarLesson('${l.id}')"><div class="story-num">${done?'✓':'📘'}</div><div class="story-meta"><div class="t">${l.title}</div><div class="e">${l.titleEn}</div></div></div>`;
      }).join("")
    : "";

  // story list
  const list=storiesAt(S.level);
  document.getElementById("storyList").innerHTML = list.map((s,i)=>{
    const st=S.stars[s.id]||0, done=S.stars.hasOwnProperty(s.id);
    return `<div class="story-card ${done?'done':''}" onclick="openStory('${s.id}')"><div class="story-num">${done?'✓':i+1}</div><div class="story-meta"><div class="t">${s.titleCz}</div><div class="e">${s.titleEn}</div></div><div class="stars">${starString(st)}</div></div>`;
  }).join("");

  document.getElementById("footer").classList.add("hidden");
  mascot("idle","");
}
function goHome(){ if(window.speechSynthesis) speechSynthesis.cancel(); mode="story"; show("home"); renderHome(); window.scrollTo(0,0); }

/* ===== READING ===== */
let current=null, mode="story", practiceSkill=null;
function openStory(id){
  mode="story";
  current=STORIES.find(s=>s.id===id);
  document.getElementById("rTitle").textContent=current.titleCz;
  document.getElementById("rSub").textContent=current.titleEn;
  document.getElementById("rBody").innerHTML=renderReadingBody(current.text);
  document.getElementById("rGloss").innerHTML=buildGlossary(current.text).map(([cz,en])=>`<div class="gi"><span class="cz">${cz}</span><span class="en">${en}</span><button class="gsp" aria-label="Přehrát výslovnost">🔊</button></div>`).join("");
  document.querySelectorAll("#rGloss .gi").forEach(row=>{ const cz=row.querySelector(".cz").textContent; row.onclick=()=>speakWord(cz); });
  bindGlosses(); show("reading"); resetPlayer();
  const f=document.getElementById("footer"); f.classList.remove("hidden");
  const b=document.getElementById("footerBtn"); b.textContent="Spustit kvíz · Start quiz"; b.onclick=startQuiz;
  document.getElementById("reading").scrollTop=0;
  mascot("read","Klepni na slova 👇");
}
function bindGlosses(){
  document.querySelectorAll("#rBody .gloss").forEach(g=>{
    g.onclick=(e)=>{
      const wasActive=g.classList.contains("active");
      document.querySelectorAll(".gloss.active").forEach(x=>x.classList.remove("active"));
      if(!wasActive){
        g.classList.add("active");
        const cz=g.firstChild.textContent.trim(); enrollWord(cz,1); save();
        if(g.dataset.i) wIndex=+g.dataset.i;   // tapping a word moves the player cursor there
        highlightWord(wIndex); speakWord(cz);
      }
      e.stopPropagation();
    };
  });
}
document.body.addEventListener("click",()=>document.querySelectorAll(".gloss.active").forEach(x=>x.classList.remove("active")));

/* ---- Read-aloud: word-by-word player (⏮ ▶/⏸ ⏭) ---- */
let words=[], wIndex=0, playing=false, playRate=1;
function czVoice(){ return ("speechSynthesis" in window) ? speechSynthesis.getVoices().find(v=>v.lang&&v.lang.toLowerCase().startsWith("cs")) : null; }
/* tokenize story into words (glosses stay one tappable token); build words[] for TTS */
function renderReadingBody(text){
  words=[]; let html=""; const re=/(\[[^|\]]+\|[^\]]+\])|(\s+)|([^\s\[]+)/g; let m;
  while((m=re.exec(text))){
    if(m[1]){ const g=/\[([^|\]]+)\|([^\]]+)\]/.exec(m[1]); const i=words.length; words.push(g[1]);
      html+=`<span class="gloss wtok" data-i="${i}">${g[1]}<span class="pop">${g[2]}</span></span>`; }
    else if(m[2]){ html+=m[2]; }
    else { const i=words.length; words.push(m[3]); html+=`<span class="wtok" data-i="${i}">${m[3]}</span>`; }
  }
  return html;
}
function playerText(w){ return (w||"").replace(/[„“”"»«()\[\]{}.,!?;:—–…]/g," ").replace(/\s+/g," ").trim(); }
function highlightWord(i){
  document.querySelectorAll("#rBody .wtok.speaking").forEach(x=>x.classList.remove("speaking"));
  const el=document.querySelector(`#rBody .wtok[data-i="${i}"]`);
  if(el){ el.classList.add("speaking"); el.scrollIntoView({block:"center"}); }
}
function updatePlayerUI(){ const b=document.getElementById("ppBtn"); if(b) b.textContent = playing ? "⏸" : "▶"; }
function speakIndex(i, auto){
  if(i<0 || i>=words.length){ playing=false; updatePlayerUI(); return; }
  wIndex=i; highlightWord(i);
  if(!("speechSynthesis" in window)) return;
  speechSynthesis.cancel();
  const t=playerText(words[i]);
  if(!t){ if(auto && playing && i<words.length-1) speakIndex(i+1, true); return; }
  const u=new SpeechSynthesisUtterance(t); u.lang="cs-CZ"; u.rate=playRate;
  const v=czVoice(); if(v) u.voice=v;
  u.onend=()=>{ if(auto && playing){ if(wIndex<words.length-1) speakIndex(wIndex+1, true); else { playing=false; updatePlayerUI(); } } };
  speechSynthesis.speak(u);
}
function playPause(){
  const tip=document.getElementById("rTip");
  if(!("speechSynthesis" in window)){ if(tip) tip.textContent="Read-aloud isn't supported here."; return; }
  if(!czVoice() && tip) tip.textContent="No Czech voice on this device yet — add one in Settings ▸ Accessibility ▸ Spoken Content for correct pronunciation.";
  if(!words.length) return;
  if(playing){ playing=false; speechSynthesis.cancel(); updatePlayerUI(); }
  else { playing=true; updatePlayerUI(); speakIndex(wIndex, true); }
}
function stepWord(d){
  if(!words.length) return;
  const wasPlaying=playing;
  if(window.speechSynthesis) speechSynthesis.cancel();
  const i=Math.max(0, Math.min(words.length-1, wIndex + d));
  playing=wasPlaying; updatePlayerUI();
  speakIndex(i, wasPlaying);   // if it was playing, keep rolling from the new word
}
function toggleSlow(){
  playRate = (playRate===1) ? 0.6 : 1;
  const b=document.getElementById("slowBtn"); if(b) b.textContent = (playRate===1) ? "🐢 Pomalu" : "🐇 Norm.";
  if(playing) speakIndex(wIndex, true);
}
function resetPlayer(){
  playing=false; wIndex=0;
  if(window.speechSynthesis) speechSynthesis.cancel();
  document.querySelectorAll("#rBody .wtok.speaking").forEach(x=>x.classList.remove("speaking"));
  updatePlayerUI();
}
function speakWord(w){
  if(!("speechSynthesis" in window) || !w) return;
  playing=false; updatePlayerUI(); speechSynthesis.cancel();
  const u=new SpeechSynthesisUtterance(playerText(w)); u.lang="cs-CZ"; u.rate=Math.min(playRate,0.9);
  const v=czVoice(); if(v) u.voice=v;
  speechSynthesis.speak(u);
}
if("speechSynthesis" in window) speechSynthesis.onvoiceschanged=()=>{};

/* ===== QUIZ ENGINE (shared by story / practice / srs / placement / boss) ===== */
let qIndex=0, qCorrect=0, qLocked=false, qResults=[];
function startQuiz(){ if(window.speechSynthesis) speechSynthesis.cancel(); qIndex=0; qCorrect=0; qResults=[]; show("quiz"); document.getElementById("footer").classList.add("hidden"); renderQuestion(); }
function renderQuestion(){
  qLocked=false;
  const item=current.quiz[qIndex], total=current.quiz.length;
  let bars=""; for(let i=0;i<total;i++) bars+=`<div class="qbar ${i<=qIndex?'on':''}"></div>`;
  document.getElementById("qProgress").innerHTML=bars;
  document.getElementById("qCount").textContent=`OTÁZKA ${qIndex+1} / ${total}`;
  document.getElementById("qText").textContent=item.q;
  const fb=document.getElementById("qFeedback"); fb.textContent=""; fb.className="qfeedback";
  document.getElementById("qExplain").innerHTML="";
  if(item.type==="fill"){
    document.getElementById("qOpts").innerHTML=`<input id="fillIn" class="fill" autocomplete="off" autocapitalize="none" autocorrect="off" spellcheck="false" placeholder="napiš slovo…"><button class="btn" style="margin-top:12px" onclick="submitFill()">Zkontrolovat · Check</button>`;
    const inp=document.getElementById("fillIn"); inp.addEventListener("keydown",e=>{ if(e.key==="Enter") submitFill(); }); setTimeout(()=>inp.focus(),100);
  } else {
    document.getElementById("qOpts").innerHTML=item.opts.map((o,i)=>`<button class="opt" onclick="answer(${i})">${o}</button>`).join("");
  }
  document.getElementById("quiz").scrollTop=0;
}
function record(item, correct){
  qResults.push({ skill:item.skill||"comprehension", correct, vocab:item._vocab||null });
  if(correct) qCorrect++;
  if(item._vocab) reviewWord(item._vocab, correct);
}
function afterAnswer(item, correct){
  const ex=document.getElementById("qExplain");
  if(item.explain && (item.trick || !correct)) ex.innerHTML=`<div class="explain-box">💡 ${item.explain}</div>`;
  else if(item.trick) ex.innerHTML=`<div class="explain-box">💡 Trick question — nicely handled.</div>`;
  const f=document.getElementById("footer"); f.classList.remove("hidden");
  const b=document.getElementById("footerBtn");
  if(correct) footerFb(true, pick(["Správně! ✓","Skvělé! ✓","Přesně tak! ✓","Výborně! ✓"]));
  else if(item.type==="fill") footerFb(false, `Správná odpověď:<small>${item.a[0]}</small>`);
  else footerFb(false, `Skoro!<small>Správná odpověď je zelená.</small>`);
  if(qIndex<current.quiz.length-1){ b.textContent="Pokračovat · Continue"; b.onclick=nextQuestion; }
  else { b.textContent="Hotovo · Finish"; b.onclick=finishQuiz; }
}
function answer(i){
  if(qLocked) return; qLocked=true;
  const item=current.quiz[qIndex];
  document.querySelectorAll("#qOpts .opt").forEach((b,bi)=>{ b.disabled=true; if(bi===item.a) b.classList.add("correct"); if(bi===i&&i!==item.a) b.classList.add("wrong"); });
  const ok=i===item.a, fb=document.getElementById("qFeedback");
  if(ok){ fb.textContent="Správně! ✓"; fb.className="qfeedback ok"; mascot("happy", pick(["Skvělé!","Výborně!","Super!","Přesně tak!"])); sfx("ok"); }
  else { fb.textContent="Skoro — správně je zelená."; fb.className="qfeedback no"; mascot("sad","To nevadí 💪"); sfx("no"); }
  record(item,ok); afterAnswer(item,ok); save();
}
function submitFill(){
  if(qLocked) return; qLocked=true;
  const item=current.quiz[qIndex], inp=document.getElementById("fillIn");
  const ok=item.a.map(norm).includes(norm(inp.value));
  inp.disabled=true; inp.classList.add(ok?"ok":"bad");
  document.querySelector("#qOpts .btn").disabled=true;
  const fb=document.getElementById("qFeedback");
  if(ok){ fb.textContent="Správně! ✓"; fb.className="qfeedback ok"; mascot("happy","Přesně!"); sfx("ok"); }
  else { fb.textContent=`Skoro — správně: „${item.a[0]}"`; fb.className="qfeedback no"; mascot("sad","Příště to vyjde 💪"); sfx("no"); }
  record(item,ok); afterAnswer(item,ok); save();
}
function nextQuestion(){ qIndex++; document.getElementById("footer").classList.add("hidden"); clearFooterFb(); renderQuestion(); }
function pick(a){ return a[Math.floor(Math.random()*a.length)]; }

/* ===== FINISH / RESULTS ===== */
function finishQuiz(){
  const total=current.quiz.length, acc=qCorrect/total;
  qResults.forEach(r=>{ S.seen[r.skill]=(S.seen[r.skill]||0)+1; if(!r.correct) S.miss[r.skill]=(S.miss[r.skill]||0)+1; });

  if(mode==="srs"){
    S.xp+=qCorrect*10; bumpDay(qCorrect*10); markActivity(); save();
    renderResults({ acc, stars:acc>=1?3:acc>=0.66?2:acc>=0.33?1:0, gained:qCorrect*10, special:"srs" });
    return;
  }
  if(mode==="grammar"){
    const gained=qCorrect*12; S.xp+=gained; bumpDay(gained); markActivity();
    if(currentLessonId) S.lessonsDone[currentLessonId]=true;
    save();
    renderResults({ acc, stars:acc>=1?3:acc>=0.66?2:acc>=0.33?1:0, gained, special:"grammar" });
    return;
  }
  if(mode==="practice"){
    S.xp+=qCorrect*10; bumpDay(qCorrect*10); markActivity();
    if(acc>=0.7) delete S.miss[practiceSkill]; else S.miss[practiceSkill]=2;
    save();
    renderResults({ acc, stars:acc>=1?3:acc>=0.66?2:acc>=0.33?1:0, gained:qCorrect*10, special:"practice" });
    return;
  }
  if(mode==="boss"){
    const passed=acc>=0.8;
    let gained=qCorrect*XP_PER_CORRECT[S.level]+ (passed?100:0); S.xp+=gained; bumpDay(gained); markActivity();
    let move=null, prev=S.level;
    if(passed){
      S.bossPassed[S.level]=true;
      const idx=levelIdx(S.level);
      if(idx<LEVELS.length-1){ S.level=LEVELS[idx+1]; S.recent[S.level]=[]; move="up"; }
      award("boss");
    }
    save();
    renderResults({ acc, stars:passed?3:1, gained, move, prevLevel:prev, special:passed?"boss-pass":"boss-fail" });
    return;
  }

  // ---- normal story round ----
  const stars=acc>=1?3:acc>=0.66?2:acc>=0.33?1:0;
  let gained=qCorrect*XP_PER_CORRECT[S.level]; if(acc>=1) gained+=25; S.xp+=gained; bumpDay(gained);
  const firstEver=!Object.keys(S.stars).length;
  S.stars[current.id]=Math.max(S.stars[current.id]||0, stars);
  // enroll this story's words into SRS (she has now studied them)
  buildGlossary(current.text).forEach(([cz])=>enrollWord(cz,1));
  // streak
  markActivity();
  // rolling avg + gentle auto-level
  const lvl=S.level; (S.recent[lvl] ||= []).push(acc); if(S.recent[lvl].length>3) S.recent[lvl].shift();
  let move=null; const idx=levelIdx(lvl);
  if(S.recent[lvl].length>=3){
    const avg=S.recent[lvl].reduce((a,b)=>a+b,0)/S.recent[lvl].length;
    if(avg>=0.85 && idx<LEVELS.length-1){ S.level=LEVELS[idx+1]; S.recent[S.level]=[]; move="up"; }
    else if(avg<0.45 && idx>0){ S.level=LEVELS[idx-1]; S.recent[S.level]=[]; move="down"; }
  }
  // badges
  const newBadges=[];
  if(firstEver){ const b=award("first"); if(b) newBadges.push(b); }
  if(acc>=1){ const b=award("perfect"); if(b) newBadges.push(b); }
  if(S.streak>=3){ const b=award("streak3"); if(b) newBadges.push(b); }
  if(S.streak>=7){ const b=award("streak7"); if(b) newBadges.push(b); }
  const vs=vocabStats();
  if(vs.total>=25){ const b=award("words25"); if(b) newBadges.push(b); }
  if(vs.mastered>=100){ const b=award("words100"); if(b) newBadges.push(b); }
  if(levelIdx(S.level)>=levelIdx("C1")){ const b=award("c1"); if(b) newBadges.push(b); }

  const missedNow=qResults.filter(r=>!r.correct).map(r=>r.skill);
  const topMissed=missedNow.length?missedNow[0]:null;
  save();
  renderResults({ acc, stars, gained, move, prevLevel:lvl, topMissed, newBadges });
}
function bumpDay(x){ rollDay(); S.dayXp+=x; }

function renderResults({acc,stars,gained,move,prevLevel,topMissed,newBadges,special}){
  applyLevelColor(); renderHud();
  const pct=Math.round(acc*100);
  const ring=stars===3?"🏆":stars===2?"🎉":stars===1?"👍":"📖";
  let banner="";
  if(special==="boss-pass") banner=`<div class="banner up">🏅 Checkpoint passed, ${LEARNER}! You've officially certified ${prevLevel} — welcome to ${S.level}.</div>`;
  if(special==="boss-fail") banner=`<div class="banner down">So close! You need 80% to clear the checkpoint. Review a little and try again — you've got this.</div>`;
  if(move==="up" && special!=="boss-pass") banner=`<div class="banner up">⬆ Level up, ${LEARNER}! Moving from ${prevLevel} to ${S.level}.</div>`;
  if(move==="down") banner=`<div class="banner down">↺ No worries, ${LEARNER} — easing back to ${S.level} to lock in the basics.</div>`;

  let lesson="";
  if(topMissed && SKILLS[topMissed]) lesson=`<div class="lessoncall"><h4>📘 Quick lesson · ${SKILLS[topMissed].name}</h4><p>${SKILLS[topMissed].lesson}</p><button class="btn small" style="background:var(--gold)" onclick="openLesson('${topMissed}')">Procvičit toto · Practice this</button></div>`;

  let badgeHtml="";
  if(newBadges && newBadges.length) badgeHtml=`<div class="newbadges">${newBadges.map(b=>`<div class="nb">${b.icon}<span>${b.name}</span></div>`).join("")}</div>`;

  const msgs=[`Zkus to znovu, ${LEARNER} — every read makes the next one click.`,`Dobrý začátek, ${LEARNER}! Review the glossary and run it again.`,`Pěkně, ${LEARNER}! Strong comprehension.`,`Výborně, ${LEARNER}! Perfect round. 🎉`];
  let headline = special==="srs" ? `Opakování hotovo, ${LEARNER}!`
              : special==="practice" ? `Procvičování hotovo, ${LEARNER}!`
              : special==="match" ? `Spojování hotovo, ${LEARNER}!`
              : special==="grammar" ? `Lekce hotová, ${LEARNER}!`
              : msgs[stars];
  const freezeBanner = S._streakEvent==="froze" ? `<div class="banner up">🛡️ Streak saved, ${LEARNER}! A banked freeze covered a missed day — you're still on a ${S.streak}-day streak 🔥.</div>` : "";

  const unlockedSuits = (newBadges||[]).map(b=>SUITS.find(s=>s.need && BADGES[s.need]===b)).filter(Boolean);
  const unlockHtml = unlockedSuits.length ? `<div class="unlock">🦔 New outfit for Ježek: ${unlockedSuits.map(s=>s.icon+" "+s.name).join(", ")} — pick it in ⚙ Settings.</div>` : "";
  document.getElementById("results").innerHTML=`<div class="result"><div class="ring">${ring}</div><h1>${pct}%</h1><div class="bigstars">${starString(stars)}</div><p>${headline}</p>${banner}${freezeBanner}${badgeHtml}${unlockHtml}${lesson}<div class="rewards"><div class="reward"><div class="v" style="color:var(--gold)">+${gained}</div><div class="l">XP</div></div><div class="reward"><div class="v">🔥 ${S.streak}</div><div class="l">streak</div></div></div></div>`;
  show("results");
  const f=document.getElementById("footer"); f.classList.remove("hidden");
  const b=document.getElementById("footerBtn"); b.textContent="Domů · Home"; b.onclick=goHome;

  if(stars===3 || special==="boss-pass" || move==="up"){ confetti(); sfx("win"); mascot("celebrate", special==="boss-pass"?"Šampión! 🏅":"Skvělá práce! 🎉"); }
  else if(stars>=2){ mascot("happy","Dobře! 👏"); }
  else mascot("idle","");
}

/* ===== SKILL LESSON + TARGETED PRACTICE =====
   The weak-spot ("Slabá místa") review used to dead-end: it showed an
   explanation and then, for any skill with no story questions tagged to it,
   offered nothing to actually DO. Seven of the eighteen skills (translation,
   prepositions, aspect, future, comparatives, reflexives, relative) were in
   exactly that state — their exercises live in the Language Lab, which this
   screen never looked at. practiceSet() now guarantees a real drill for every
   skill, from three sources in order of preference. */
const PRACTICE_N = 6;

/* Source 1: every question in the app tagged with this skill — story quizzes
   AND Language Lab practice banks. */
function skillPool(skill){
  const pool=[];
  STORIES.forEach(s=>s.quiz.forEach(q=>{ if((q.skill||"comprehension")===skill) pool.push(q); }));
  (window.LESSONS||[]).forEach(l=>(l.practice||[]).forEach(q=>{ if((q.skill||"")===skill) pool.push(q); }));
  return pool;
}
/* Language Lab lessons that actually teach this skill — used to show the full
   teaching card under the mini-lesson instead of just a one-line blurb. */
function lessonsForSkill(skill){
  return (window.LESSONS||[]).filter(l=>(l.practice||[]).some(q=>(q.skill||"")===skill));
}
/* Source 2 (vocab-* skills): the words from the stories that carry this skill's
   questions — so "Food vocabulary" drills food words, not random ones. */
function skillWords(skill){
  const out=[], seen=new Set();
  STORIES.forEach(s=>{
    if(!s.quiz.some(q=>(q.skill||"comprehension")===skill)) return;
    buildGlossary(s.text).forEach(([cz])=>{
      if(isWord(cz) && VOCAB_INDEX[cz] && !seen.has(cz)){ seen.add(cz); out.push(cz); }
    });
  });
  return out;
}
/* Build the actual drill. Never returns an empty set for a skill that has any
   content behind it at all. */
function practiceSet(skill, n){
  n = n || PRACTICE_N;
  const pool = shuffle(skillPool(skill)).slice(0, n);
  // PURE: generates questions only. Enrollment is a side effect and must not
  // happen here — renderHome() calls this just to show a count, and enrolling
  // there would grow her vocabulary every time the home screen painted.
  const addWords = list => {
    for(const w of list){
      if(pool.length>=n) break;
      const q = vocabQuestion(w);
      if(q) pool.push(q);
    }
  };
  // Only vocabulary skills get topped up with generated word questions — padding a
  // grammar drill with a random vocab item would take it off-target.
  if(pool.length<n && skill.indexOf("vocab")===0) addWords(shuffle(skillWords(skill)));
  if(!pool.length) addWords(shuffle(Object.keys(S.vocab).filter(isWord)));   // last resort: never dead-end
  return shuffle(pool);
}

function openLesson(skill){
  practiceSkill=skill;
  document.getElementById("lessonTitle").textContent=SKILLS[skill].name;
  document.getElementById("lessonSub").textContent="Mini-lekce · Mini-lesson";
  let body = SKILLS[skill].lesson;
  const full = lessonsForSkill(skill);
  if(full.length){
    body += full.map(l=>`<div class="fulllesson"><h4>📗 Celá lekce · ${l.title} <small>${l.titleEn} · ${l.level}</small></h4>${l.body}</div>`).join("");
  }
  document.getElementById("lessonBody").innerHTML = body;
  show("lesson");
  const f=document.getElementById("footer"); f.classList.remove("hidden");
  const b=document.getElementById("footerBtn");
  const pool=practiceSet(skill, PRACTICE_N);
  if(pool.length){
    b.textContent=`Procvičit (${pool.length} otázek) · Practice`;
    b.onclick=()=>startPractice(skill, pool);
  } else {
    b.textContent="Domů · Home"; b.onclick=goHome;
  }
  document.getElementById("lesson").scrollTop=0;
  mascot("idle","");
}
function startPractice(skill, pool){
  mode="practice"; practiceSkill=skill;
  const quiz = (pool && pool.length) ? pool : practiceSet(skill, PRACTICE_N);
  if(!quiz.length){ goHome(); return; }
  // Enrol any generated word she hasn't met yet, at box 1 — same as reading a
  // story does. Box 0 would make it due immediately and flood her word review.
  quiz.forEach(q=>{ if(q._vocab) enrollWord(q._vocab, 1); });
  save();
  current={ titleCz:"Procvičování", titleEn:SKILLS[skill].name, quiz };
  startQuiz();
}

/* ===== SRS REVIEW SESSIONS (words and phrases kept separate) ===== */
function startVocabSession(keys, titleCz, titleEn){
  const quiz = shuffle(keys).slice(0,8).map(vocabQuestion).filter(Boolean);
  if(!quiz.length){ goHome(); return; }
  mode="srs";
  current={ titleCz, titleEn, quiz };
  startQuiz();
}
function startSrs(){ startVocabSession(dueWords(), "Opakování slovíček", "Word review"); }
function startPhraseReview(){ startVocabSession(duePhrases(), "Opakování frází", "Phrase review"); }

/* ===== WORD MATCH (tap-to-match vocab recap) =====
   6 Czech buttons on the left, 6 English on the right (each column independently
   shuffled). Tap a Czech word then its English match. Correct = both lock green and
   the word gets a spaced-repetition credit. Pulls her most-recently-learned words first. */
let matchBoards=[], matchBoardIdx=0, matchPairs=[], matchLeft=[], matchRight=[],
    selL=null, selR=null, matchLock=false, matchedThisBoard=0,
    matchClean=0, matchTotal=0, matchDirty=new Set();

function matchEnFor(cz){ return (S.vocab[cz]&&S.vocab[cz].en) || (VOCAB_INDEX[cz]&&VOCAB_INDEX[cz].en) || ""; }
function recentVocab(limit){
  // WORDS ONLY (phrases have their own review lane), most-recently-learned first;
  // top up from the current level's stories if she's new
  let keys=Object.keys(S.vocab).filter(cz=>isWord(cz) && matchEnFor(cz));
  keys.sort((a,b)=>(S.vocab[b].added||0)-(S.vocab[a].added||0) || (S.vocab[a].due-S.vocab[b].due));
  let pool=keys.slice(0,limit);
  if(pool.length<6){
    const seen=new Set(pool);
    storiesAt(S.level).forEach(s=>buildGlossary(s.text).forEach(([cz])=>{ if(isWord(cz)&&!seen.has(cz)&&VOCAB_INDEX[cz]){ seen.add(cz); pool.push(cz); } }));
    pool=pool.slice(0,Math.max(6,limit));
  }
  return pool;
}
function matchAvailable(){ return recentVocab(18).length>=4; }

function startMatch(){
  if(window.speechSynthesis) speechSynthesis.cancel();
  mode="match";
  const pool=shuffle(recentVocab(18));
  if(pool.length<4){ goHome(); return; }
  matchBoards=[]; for(let i=0;i<pool.length;i+=6) matchBoards.push(pool.slice(i,i+6));
  // don't leave a lonely 1-word final board
  if(matchBoards.length>1 && matchBoards[matchBoards.length-1].length===1){
    matchBoards[matchBoards.length-2]=matchBoards[matchBoards.length-2].concat(matchBoards.pop());
  }
  matchBoardIdx=0; matchClean=0; matchTotal=0;
  show("match"); document.getElementById("footer").classList.add("hidden");
  renderMatchBoard();
  mascot("idle","");
}
function renderMatchBoard(){
  matchLock=false; selL=null; selR=null; matchedThisBoard=0; matchDirty=new Set();
  // Display through showCz/showEn so a capital on one side never lines up with a
  // capital on the other — matching has to be done on meaning, not on shape.
  matchPairs=matchBoards[matchBoardIdx].map(cz=>({cz, en:showEn(cz, matchEnFor(cz))}));
  matchLeft=shuffle(matchPairs.map(p=>p.cz));
  matchRight=shuffle(matchPairs.map(p=>p.en));
  document.getElementById("match").innerHTML=`
    <div class="topnav"><button class="back" onclick="goHome()">‹ Zpět</button></div>
    <div class="qcount" id="mCount"></div>
    <div class="mtip">Spoj slovo s překladem · Tap a Czech word, then its English match.</div>
    <div class="cols">
      <div class="mcol cz">${matchLeft.map((cz,i)=>`<button class="mbtn" id="L${i}" onclick="matchTap('L',${i})">${showCz(cz)}</button>`).join("")}</div>
      <div class="mcol en">${matchRight.map((en,i)=>`<button class="mbtn" id="R${i}" onclick="matchTap('R',${i})">${en}</button>`).join("")}</div>
    </div>`;
  updateMatchCount();
  document.getElementById("match").scrollTop=0;
}
function updateMatchCount(){
  document.getElementById("mCount").textContent=`KOLO ${matchBoardIdx+1}/${matchBoards.length} · ${matchedThisBoard}/${matchPairs.length}`;
}
function matchTap(side,i){
  if(matchLock) return;
  const btn=document.getElementById(side+i);
  if(!btn || btn.classList.contains("matched")) return;
  if(side==="L"){ if(selL!=null) document.getElementById("L"+selL).classList.remove("sel"); selL=i; }
  else { if(selR!=null) document.getElementById("R"+selR).classList.remove("sel"); selR=i; }
  btn.classList.add("sel");
  if(selL!=null && selR!=null) evalMatch();
}
function evalMatch(){
  const cz=matchLeft[selL], en=matchRight[selR];
  const lb=document.getElementById("L"+selL), rb=document.getElementById("R"+selR);
  if(showEn(cz, matchEnFor(cz))===en){
    lb.classList.remove("sel"); rb.classList.remove("sel");
    lb.classList.add("matched"); rb.classList.add("matched");
    const wasDirty=matchDirty.has(cz);
    reviewWord(cz, !wasDirty);            // clean match advances SRS; messy one re-queues sooner
    matchTotal++; if(!wasDirty) matchClean++;
    matchedThisBoard++; selL=null; selR=null;
    save(); updateMatchCount();
    mascot("happy", pick(["✓","Super!","Přesně!","Bravo!"])); sfx("ok");
    if(matchedThisBoard>=matchPairs.length){ matchLock=true; setTimeout(nextMatchBoard,650); }
  } else {
    matchLock=true; matchDirty.add(cz);
    lb.classList.add("bad"); rb.classList.add("bad");
    mascot("sad","Zkus to znovu"); sfx("no");
    const sl=selL, sr=selR;
    setTimeout(()=>{
      const a=document.getElementById("L"+sl), b=document.getElementById("R"+sr);
      if(a) a.classList.remove("bad","sel"); if(b) b.classList.remove("bad","sel");
      selL=null; selR=null; matchLock=false;
    },600);
  }
}
function nextMatchBoard(){
  matchBoardIdx++;
  if(matchBoardIdx>=matchBoards.length){ finishMatch(); return; }
  renderMatchBoard();
}
function finishMatch(){
  const acc = matchTotal ? matchClean/matchTotal : 1;
  const stars = acc>=1?3:acc>=0.66?2:acc>=0.33?1:0;
  const gained = matchTotal*8;
  S.xp+=gained; bumpDay(gained); markActivity(); save();
  renderResults({ acc, stars, gained, special:"match" });
}

/* ===== BOSS CHECKPOINT ===== */
function startBoss(){
  mode="boss";
  const lvl=S.level;
  // Prefer real LANGUAGE questions (grammar/usage/translation) from the level's
  // lessons — this is what makes a boss test comprehension, not story recall.
  let lang=shuffle(langBank(lvl));
  let story=[]; storiesAt(lvl).forEach(s=>s.quiz.forEach(q=>story.push(q))); story=shuffle(story);
  let pool;
  if(lang.length>=5){
    // mostly language questions + a couple story items for variety
    pool=lang.slice(0,6).concat(story.slice(0,2));
  } else {
    // no lessons at this level yet → fall back to stories (+ a taste of next level)
    pool=story.slice();
    const nxt=LEVELS[levelIdx(lvl)+1];
    if(nxt) storiesAt(nxt).forEach(s=>s.quiz.slice(0,1).forEach(q=>pool.push(q)));
    pool=pool.concat(lang);
  }
  pool=shuffle(pool).slice(0, Math.min(8, pool.length));
  current={ titleCz:"Boss checkpoint", titleEn:`Level ${lvl} challenge`, quiz:pool };
  mascot("think","Ukaž, co umíš! 💪", true);
  startQuiz();
}

/* ===== GRAMMAR LESSONS (Language Lab) ===== */
let currentLessonId=null;
function openGrammarLesson(id){
  const l=(window.LESSONS||[]).find(x=>x.id===id); if(!l) return;
  document.getElementById("lessonTitle").textContent=l.title;
  document.getElementById("lessonSub").textContent=`${l.titleEn} · Lekce`;
  document.getElementById("lessonBody").innerHTML=l.body;
  show("lesson");
  const f=document.getElementById("footer"); f.classList.remove("hidden");
  const b=document.getElementById("footerBtn");
  const n=(l.practice||[]).length;
  b.textContent = n ? `Procvičit (${Math.min(n,6)}) · Practice` : "Domů · Home";
  b.onclick = n ? ()=>startGrammarPractice(id) : goHome;
  document.getElementById("lesson").scrollTop=0;
  mascot("idle","");
}
function startGrammarPractice(id){
  const l=(window.LESSONS||[]).find(x=>x.id===id); if(!l) return;
  mode="grammar"; currentLessonId=id;
  current={ titleCz:l.title, titleEn:l.titleEn, quiz:shuffle((l.practice||[]).slice()).slice(0,6) };
  startQuiz();
}

/* ===== PLACEMENT TEST ===== */
let placeIdx=0, placeScore={}, placeQs=[];
function buildPlacement(){
  // Self-contained vocabulary questions of increasing level. Comprehension
  // questions can't be used here (they'd reference an unread story), so we test
  // "what does this word mean?" with level-graded vocab — a clean difficulty signal.
  const order=["A1","A2","B1","B1","B2","B2","C1","C1"];
  const qs=[], used=new Set();
  order.forEach(l=>{
    const words=shuffle((VOCAB_BY_LEVEL[l]||[]).filter(w=>!used.has(w)));
    let chosen=null;
    for(const w of words){ if((VOCAB_INDEX[w].en||"").length){ chosen=w; break; } }
    if(!chosen) return;
    used.add(chosen);
    const correct=VOCAB_INDEX[chosen].en;
    const pool=Object.keys(VOCAB_INDEX).filter(x=>x!==chosen && VOCAB_INDEX[x].en!==correct);
    const distractors=[]; const seen=new Set([correct]);
    while(distractors.length<2 && pool.length){
      const x=pool.splice(Math.floor(Math.random()*pool.length),1)[0];
      if(!seen.has(VOCAB_INDEX[x].en)){ distractors.push(VOCAB_INDEX[x].en); seen.add(VOCAB_INDEX[x].en); }
    }
    const opts=shuffle([correct,...distractors]);
    qs.push({ q:`Co znamená „${chosen}"?`, opts, a:opts.indexOf(correct), _level:l });
  });
  return qs;
}
function openPlacement(){
  placeQs=buildPlacement(); placeIdx=0; placeScore={};
  show("placement"); document.getElementById("footer").classList.add("hidden");
  renderPlacement();
}
function renderPlacement(){
  const wrap=document.getElementById("placement");
  if(placeIdx>=placeQs.length){ finishPlacement(); return; }
  const q=placeQs[placeIdx], total=placeQs.length;
  wrap.innerHTML=`
    <div class="placeintro ${placeIdx===0?'':'hidden'}"></div>
    <div class="qcount">RYCHLÝ TEST · ${placeIdx+1} / ${total}</div>
    <div class="qtext">${q.q}</div>
    <div id="pOpts">${q.opts.map((o,i)=>`<button class="opt" onclick="placeAnswer(${i})">${o}</button>`).join("")}</div>
    <div class="qfeedback" id="pFb"></div>`;
  wrap.scrollTop=0;
}
function placeAnswer(i){
  const q=placeQs[placeIdx]; const ok=i===q.a;
  placeScore[q._level]=(placeScore[q._level]||0); if(ok) placeScore[q._level]++;
  document.querySelectorAll("#pOpts .opt").forEach((b,bi)=>{ b.disabled=true; if(bi===q.a) b.classList.add("correct"); if(bi===i&&i!==q.a) b.classList.add("wrong"); });
  setTimeout(()=>{ placeIdx++; renderPlacement(); }, 650);
}
function finishPlacement(){
  // Walk levels upward; she "clears" a level only by getting ALL its questions
  // right. Stop at the first level she doesn't fully clear, and place her there.
  // This avoids over-placing a lucky guesser (one fluked C1 answer no longer
  // vaults her to C1). The adaptive engine bumps her up quickly if under-placed.
  const total={}; placeQs.forEach(q=>{ total[q._level]=(total[q._level]||0)+1; });
  let best="A1";
  for(const l of ["A1","A2","B1","B2","C1"]){
    if(!total[l]) continue;
    if((placeScore[l]||0) >= total[l]) best=l;  // cleared every question at this level
    else break;                                  // first stumble → stop here
  }
  S.level=best; S.placed=true; save();
  mascot("celebrate",`Začneme na úrovni ${best}! 🎯`, true);
  confetti();
  goHome();
}
function skipPlacement(){ S.placed=true; save(); closeSettings(); goHome(); }

/* ===== SETTINGS ===== */
function openSettings(){
  document.getElementById("lvlPicker").innerHTML=LEVELS.map(l=>`<div class="lvlbtn ${l===S.level?'sel':''}" data-l="${l}" onclick="pickLevel('${l}')">${l}</div>`).join("");
  renderBackupBox(); renderSuitRow();
  document.getElementById("scrim").classList.add("show");
}
function closeSettings(){ document.getElementById("scrim").classList.remove("show"); }
function pickLevel(l){ S.level=l; save(); document.querySelectorAll(".lvlbtn").forEach(b=>b.classList.toggle("sel",b.dataset.l===l)); renderHome(); }
function startPlacementFromSettings(){ closeSettings(); openPlacement(); }
function resetAll(){ if(!confirm("Reset all of "+LEARNER+"'s progress?")) return; S=clone(DEFAULTS); save(); closeSettings(); location.reload(); }
document.getElementById("scrim").addEventListener("click",e=>{ if(e.target.id==="scrim") closeSettings(); });

/* ===== BACKUP / RESTORE PROGRESS =====
   Progress already saves automatically to this device (localStorage). This adds a
   manual backup code she can save/move to another device — insurance, no backend. */
function b64encodeUTF8(str){ return btoa(unescape(encodeURIComponent(str))); }
function b64decodeUTF8(b64){ return decodeURIComponent(escape(atob(b64))); }

function renderBackupBox(){
  const box=document.getElementById("backupBox"); if(!box) return;
  box.innerHTML=`
    <div class="rem-h">💾 Postup · Save &amp; restore progress</div>
    <p class="rem-note">Her progress saves automatically on this device. Use this to back it up, or move it to another phone or computer.</p>
    <button class="btn ghost small" onclick="exportProgress()">⬆︎ Zálohovat · Back up (get code)</button>
    <div id="backupCodeWrap" style="margin-top:8px"></div>
    <details class="rem-restore">
      <summary>⬇︎ Obnovit ze zálohy · Restore from a code</summary>
      <textarea class="rem-code" id="restoreInput" placeholder="Paste a backup code here…"></textarea>
      <button class="btn small" style="background:var(--lvl)" onclick="importProgress()">Obnovit · Restore</button>
      <span id="restoreMsg" class="rem-copied"></span>
    </details>`;
}
function exportProgress(){
  const code=b64encodeUTF8(JSON.stringify(S));
  document.getElementById("backupCodeWrap").innerHTML=`
    <textarea class="rem-code" id="backupCode" readonly>${code}</textarea>
    <button class="btn small" style="background:var(--lvl)" onclick="copyBackupCode()">📋 Kopírovat · Copy</button>
    <span id="backupCopied" class="rem-copied"></span>
    <p class="rem-note" style="margin-top:8px">Keep this safe — email it to yourself or save it in Notes. Paste it under “Restore” on any device to bring this progress back.</p>`;
}
function copyBackupCode(){
  const t=document.getElementById("backupCode"); t.select();
  const done=()=>{ document.getElementById("backupCopied").textContent=" ✓ zkopírováno"; };
  if(navigator.clipboard) navigator.clipboard.writeText(t.value).then(done, ()=>{ try{document.execCommand("copy");}catch(_){}; done(); });
  else { try{document.execCommand("copy");}catch(_){}; done(); }
}
function importProgress(){
  const msg=document.getElementById("restoreMsg");
  const v=(document.getElementById("restoreInput").value||"").trim();
  if(!v){ msg.style.color="var(--red)"; msg.textContent=" paste a code first"; return; }
  try{
    const obj=JSON.parse(b64decodeUTF8(v));
    if(!obj || typeof obj!=="object" || !("xp" in obj) || !("level" in obj)) throw new Error("invalid");
    S=Object.assign(clone(DEFAULTS), obj); save();
    msg.style.color="var(--green)"; msg.textContent=" ✓ restored — reloading…";
    setTimeout(()=>location.reload(), 800);
  }catch(e){ msg.style.color="var(--red)"; msg.textContent=" that code didn't work — copy the whole thing"; }
}

/* ===== BOOT ===== */
load();
if(!S.placed){
  // first-ever open: offer placement
  document.getElementById("welcome").innerHTML="";
  openPlacementWelcome();
} else {
  renderHome();
}
function openPlacementWelcome(){
  show("placement");
  document.getElementById("footer").classList.add("hidden");
  document.getElementById("placement").innerHTML=`
    <div class="welcomebig">
      <div class="mole-hi">🦔</div>
      <h1>Ahoj ${LEARNER}! 👋</h1>
      <p>Vítej ve své češtině. Let's find your level with 8 quick questions — no pressure, it just decides where to start.</p>
      <button class="btn" onclick="openPlacement()">Začít rychlý test · Start</button>
      <button class="btn ghost" style="margin-top:10px" onclick="skipPlacement()">Přeskočit · Skip (start at A2)</button>
    </div>`;
}
