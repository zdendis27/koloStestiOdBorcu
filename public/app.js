const $ = (id) => document.getElementById(id);                                                                                                                                     
                                                                                                                                                                                       
    const authBox = $('auth-box');                                                                                                                                                     
    const gameBox = $('game-box');                                                                                                                                                     
    const canvas = $('wheel');                                                                                                                                                         
    const ctx = canvas.getContext('2d');                                                                                                                                               
                                                                                                                                                                                       
    let segments = [];                                                                                                                                                                 
    let cost = 10;                                                                                                                                                                     
    let angle = 0;                                                                                                                                                                     
    let spinning = false;                                                                                                                                                              
                                                                                                                                                                                       
    const COLORS = ['#ff6b6b', '#ffd93d', '#6bcb77', '#4d96ff', '#c77dff', '#ff9f1c'];

// ---------- Zvuky (generované, bez souborů) ----------
let audioCtx;
function getAudio() {
  if (!audioCtx) audioCtx = new (window.AudioContext || window.webkitAudioContext)();
  if (audioCtx.state === 'suspended') audioCtx.resume();
  return audioCtx;
}

function tone(freq, start, dur, type = 'sine', vol = 0.15) {
  const a = getAudio();
  const o = a.createOscillator();
  const g = a.createGain();
  o.type = type;
  o.frequency.value = freq;
  g.gain.setValueAtTime(vol, a.currentTime + start);
  g.gain.exponentialRampToValueAtTime(0.001, a.currentTime + start + dur);
  o.connect(g);
  g.connect(a.destination);
  o.start(a.currentTime + start);
  o.stop(a.currentTime + start + dur);
}

function soundPay() { // cinknutí mincí při zaplacení
  tone(988, 0, 0.12, 'square', 0.1);
  tone(1319, 0.1, 0.25, 'square', 0.1);
}

function soundSpinStart(ms) { // cvakání kola, které zpomaluje
  let t = 0;
  let gap = 0.05;
  while (t < ms / 1000) {
    tone(600 + Math.random() * 80, t, 0.04, 'triangle', 0.08);
    t += gap;
    gap *= 1.045;
  }
}

function soundWin(big) {
  const notes = big ? [523, 659, 784, 1047, 1319] : [523, 659, 784];
  notes.forEach((f, i) => tone(f, i * 0.13, 0.3, 'triangle', 0.18));
}

function soundLose() {
  tone(392, 0, 0.3, 'sawtooth', 0.1);
  tone(330, 0.25, 0.3, 'sawtooth', 0.1);
  tone(262, 0.5, 0.5, 'sawtooth', 0.1);
}

// ---------- Maskot ----------
const mascot = $('mascot');
function setMascot(name, anim) {
  mascot.src = 'img/' + name + '.jpg';
  mascot.classList.remove('bounce', 'shake');
  if (anim) {
    void mascot.offsetWidth; // restart animace
    mascot.classList.add(anim);
  }
}
                                                                                                 
                                                                                                                                                                                       
    // ---------- API pomocník ----------                                                                                                                                              
    async function api(url, method = 'GET', body) {                                                                                                                                    
      const res = await fetch(url, {                                                                                                                                                   
        method,                                                                                                                                                                        
        headers: { 'Content-Type': 'application/json' },                                                                                                                               
        body: body ? JSON.stringify(body) : undefined,                                                                                                                                 
      });                                                                                                                                                                              
      const data = await res.json().catch(() => ({}));                                                                                                                                 
      if (!res.ok) throw new Error(data.error || 'Chyba serveru');                                                                                                                     
      return data;                                                                                                                                                                     
    }                                                                                                                                                                                  
                                                                                                                                                                                       
    // ---------- Kreslení kola ----------                                                                                                                                             
    function drawWheel() {                                                                                                                                                             
      const n = segments.length;                                                                                                                                                       
      const cx = canvas.width / 2;                                                                                                                                                     
      const cy = canvas.height / 2;                                                                                                                                                    
      const r = cx - 8;                                                                                                                                                                
      const step = (Math.PI * 2) / n;                                                                                                                                                  
                                                                                                                                                                                       
      ctx.clearRect(0, 0, canvas.width, canvas.height);                                                                                                                                
      ctx.save();                                                                                                                                                                      
      ctx.translate(cx, cy);                                                                                                                                                           
      ctx.rotate(angle);                                                                                                                                                               
                                                                                                                                                                                       
      for (let i = 0; i < n; i++) {                                                                                                                                                    
        const start = i * step - Math.PI / 2 - step / 2;                                                                                                                               
        ctx.beginPath();                                                                                                                                                               
        ctx.moveTo(0, 0);                                                                                                                                                              
        ctx.arc(0, 0, r, start, start + step);                                                                                                                                         
        ctx.closePath();                                                                                                                                                               
        ctx.fillStyle = COLORS[i % COLORS.length];                                                                                                                                     
        ctx.fill();                                                                                                                                                                    
        ctx.lineWidth = 4;                                                                                                                                                             
        ctx.strokeStyle = '#4a2c12';                                                                                                                                                   
        ctx.stroke();                                                                                                                                                                  
                                                                                                                                                                                       
        ctx.save();                                                                                                                                                                    
        ctx.rotate(start + step / 2);                                                                                                                                                  
        ctx.textAlign = 'right';                                                                                                                                                       
        ctx.fillStyle = '#4a2c12';                                                                                                                                                     
        ctx.font = 'bold 18px "Comic Sans MS", cursive';                                                                                                                               
        ctx.fillText(segments[i].label, r - 14, 6);                                                                                                                                    
        ctx.restore();                                                                                                                                                                 
      }                                                                                                                                                                                
                                                                                                                                                                                       
      ctx.beginPath();                                                                                                                                                                 
      ctx.arc(0, 0, 22, 0, Math.PI * 2);                                                                                                                                               
      ctx.fillStyle = '#fff6dc';                                                                                                                                                       
      ctx.fill();                                                                                                                                                                      
      ctx.lineWidth = 4;                                                                                                                                                               
      ctx.stroke();                                                                                                                                                                    
      ctx.restore();                                                                                                                                                                   
    }                                                                                                                                                                                  
                                                                                                                                                                                       
    // Otočí kolo tak, aby pod šipkou (nahoře) skončil segment s daným indexem                                                                                                         
    function spinTo(index) {                                                                                                                                                           
      return new Promise((resolve) => {                                                                                                                                                
        const n = segments.length;                                                                                                                                                     
        const step = (Math.PI * 2) / n;                                                                                                                                                
        const current = ((angle % (Math.PI * 2)) + Math.PI * 2) % (Math.PI * 2);                                                                                                       
        const target = (Math.PI * 2 - index * step) % (Math.PI * 2);                                                                                                                   
        let delta = target - current;                                                                                                                                                  
        if (delta < 0) delta += Math.PI * 2;                                                                                                                                           
        const total = Math.PI * 2 * 5 + delta; // 5 plných otáček navíc                                                                                                                
                                                                                                                                                                                       
        const startAngle = angle;                                                                                                                                                      
        const duration = 4000;                                                                                                                                                         
        const t0 = performance.now();                                                                                                                                                  
                                                                                                                                                                                       
        function frame(now) {                                                                                                                                                          
          const t = Math.min((now - t0) / duration, 1);                                                                                                                                
          const eased = 1 - Math.pow(1 - t, 3);                                                                                                                                        
          angle = startAngle + total * eased;                                                                                                                                          
          drawWheel();                                                                                                                                                                 
          if (t < 1) requestAnimationFrame(frame);                                                                                                                                     
          else resolve();                                                                                                                                                              
        }                                                                                                                                                                              
        requestAnimationFrame(frame);                                                                                                                                                  
      });                                                                                                                                                                              
    }                                                                                                                                                                                  
                                                                                                                                                                                       
    // ---------- UI ----------                                                                                                                                                        
    function showGame(user) {                                                                                                                                                          
      authBox.classList.add('hidden');                                                                                                                                                 
      gameBox.classList.remove('hidden');                                                                                                                                              
      $('user-name').textContent = user.username;                                                                                                                                      
      setBalance(user.balance);                                                                                                                                                        
    }                                                                                                                                                                                  
                                                                                                                                                                                       
    function showAuth() {
  setMascot('idle');                                                                                                                                                              
      gameBox.classList.add('hidden');                                                                                                                                                 
      authBox.classList.remove('hidden');                                                                                                                                              
      $('password').value = '';                                                                                                                                                        
    }                                                                                                                                                                                  
                                                                                                                                                                                       
    function setBalance(value) {                                                                                                                                                       
      $('balance').textContent = value;                                                                                                                                                
      $('btn-spin').disabled = spinning || value < cost;                                                                                                                               
    }                                                                                                                                                                                  
                                                                                                                                                                                       
    async function loadHistory() {                                                                                                                                                     
      const rows = await api('/api/spins');                                                                                                                                            
      $('history').innerHTML = rows                                                                                                                                                    
        .map(                                                                                                                                                                          
          (r) =>                                                                                                                                                                       
            `<tr><td>${r.created_at}</td><td>-${r.cost}</td><td>+${r.prize}</td><td>${r.label}</td></tr>`                                                                              
        )                                                                                                                                                                              
        .join('');                                                                                                                                                                     
    }                                                                                                                                                                                  
                                                                                                                                                                                       
    async function loadWheel() {                                                                                                                                                       
      const w = await api('/api/wheel');                                                                                                                                               
      segments = w.segments;                                                                                                                                                           
      cost = w.cost;                                                                                                                                                                   
      $('cost').textContent = cost;                                                                                                                                                    
      drawWheel();                                                                                                                                                                     
    }                                                                                                                                                                                  
                                                                                                                                                                                       
    // ---------- Akce ----------                                                                                                                                                      
    async function login(mode) {                                                                                                                                                       
      $('auth-error').textContent = '';                                                                                                                                                
      try {                                                                                                                                                                            
        const user = await api('/api/' + mode, 'POST', {                                                                                                                               
          username: $('username').value,                                                                                                                                               
          password: $('password').value,                                                                                                                                               
        });                                                                                                                                                                            
        showGame(user);                                                                                                                                                                
        await loadHistory();                                                                                                                                                           
      } catch (e) {                                                                                                                                                                    
        $('auth-error').textContent = e.message;                                                                                                                                       
      }                                                                                                                                                                                
    }                                                                                                                                                                                  
                                                                                                                                                                                       
    $('btn-login').onclick = () => login('login');                                                                                                                                     
    $('btn-register').onclick = () => login('register');                                                                                                                               
                                                                                                                                                                                       
    $('btn-logout').onclick = async () => {                                                                                                                                            
      await api('/api/logout', 'POST');                                                                                                                                                
      $('result').textContent = '';                                                                                                                                                    
      showAuth();                                                                                                                                                                      
    };                                                                                                                                                                                 
                                                                                                                                                                                       
    $('btn-spin').onclick = async () => {                                                                                                                                              
      if (spinning) return;                                                                                                                                                            
      spinning = true;                                                                                                                                                                 
      $('btn-spin').disabled = true;                                                                                                                                                   
      $('result').textContent = '';                                                                                                                                                    
      try {                                                                                                                                                                            
        const r = await api('/api/spin', 'POST'); // výsledek určuje server                                                                                                            
        soundPay();
        setMascot('spin', 'shake');
        setTimeout(() => soundSpinStart(4000), 250);
        await spinTo(r.index);
        if (r.prize >= 50) { soundWin(true); setMascot('jackpot', 'bounce'); }
        else if (r.prize > 0) { soundWin(false); setMascot('win', 'bounce'); }
        else { soundLose(); setMascot('lose'); }                                                                                                                                                         
        $('result').textContent =                                                                                                                                                      
          r.prize > 0 ? `🎉 Vyhráváš ${r.prize} coinů!` : '😢 Tentokrát nic';                                                                                                          
        spinning = false;                                                                                                                                                              
        setBalance(r.balance);                                                                                                                                                         
        await loadHistory();                                                                                                                                                           
      } catch (e) {                                                                                                                                                                    
        spinning = false;
    setMascot('idle');                                                                                                                                                              
        $('result').textContent = e.message;                                                                                                                                           
        setBalance(Number($('balance').textContent));                                                                                                                                  
      }                                                                                                                                                                                
    };                                                                                                                                                                                 
                                                                                                                                                                                       
    // ---------- Start: je uživatel už přihlášený? ----------                                                                                                                         
    (async function init() {                                                                                                                                                           
      await loadWheel();                                                                                                                                                               
      try {                                                                                                                                                                            
        const user = await api('/api/me');                                                                                                                                             
        showGame(user);                                                                                                                                                                
        await loadHistory();                                                                                                                                                           
      } catch {                                                                                                                                                                        
        showAuth();                                                                                                                                                                    
      }                                                                                                                                                                                
    })();