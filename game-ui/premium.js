(() => {
  // [fiara, loko ambony, loko ambany, lalana(t) → x,y (%)]
  const S = {
    aviad:['✈️','#ff4d6d','#19040a',t=>[5+85*t,85-70*t*t]], jetav:['🛩️','#ffb020','#1c0e00',t=>[-10+120*t,60-25*t]],
    skyme:['🪂','#38d6ff','#032038',t=>[50+12*Math.sin(t*12),-5+75*t]], oriz:['🛸','#54f0a8','#02160e',t=>[50+35*Math.sin(t*19),85-70*t]],
    protex:['🛡️','#6d8bff','#050820',()=>[50,45]], splix:['🌀','#c96bff','#130420',t=>[50+40*(1-t)*Math.cos(t*25),45+30*(1-t)*Math.sin(t*25)]],
    rocketa:['🚀','#ff7a3d','#160400',t=>[50,95-100*t*t*t]], balona:['🎈','#ff72c6','#2a0820',t=>[50+15*Math.sin(t*7),90-65*t]],
    helika:['🚁','#c6e84a','#0e1403',t=>[t<.5?50:50+100*(t-.5)**2*3,80-80*Math.min(t,.5)]], kintana:['🌟','#ffe14d','#04051a',t=>[10+80*t,75-150*t*(1-t)-20*t]]
  };
  if (typeof intro === 'function') {
    const base = intro;
    let run = 0;
    intro = id => {
      const g = S[id];
      if (!g) return base(id);
      const c = document.createElement('canvas'), x = c.getContext('2d'), me = ++run, start = performance.now();
      document.getElementById('takeoff')?.remove();
      c.id = 'takeoff'; c.width = innerWidth; c.height = innerHeight;
      document.body.append(c);
      const draw = now => {
        if (me !== run) return;
        const t = Math.min((now - start) / 5000, 1), W = c.width, H = c.height, bg = x.createLinearGradient(0, 0, 0, H);
        bg.addColorStop(0, g[2]); bg.addColorStop(1, g[1] + '99');
        x.fillStyle = g[2]; x.fillRect(0, 0, W, H); x.fillStyle = bg; x.fillRect(0, 0, W, H);
        x.strokeStyle = g[1]; x.fillStyle = g[1]; x.lineWidth = 3; x.textAlign = 'center';
        // décor manokana
        for (let i = 0; i < 24; i++) {
          const px = (i * 97) % W, py = (i * 173 + t * H * 1.5) % H;
          x.globalAlpha = .35; x.beginPath();
          if (id === 'protex' || id === 'splix') x.arc(W / 2, H * .45, (i * 30 + t * 200) % 420, id === 'splix' ? i : 0, (id === 'splix' ? i : 0) + (id === 'splix' ? 2 : 7));
          else if (id === 'jetav' || id === 'oriz') { const q = (i * 131 + t * W * 3) % W; x.moveTo(W - q, py); x.lineTo(W - q + 60, py); }
          else if (id === 'rocketa' || id === 'aviad') { x.moveTo(px, py); x.lineTo(px, py + 40); }
          else x.arc(px, py, id === 'kintana' ? 2 : 6 + i % 20, 0, 7);
          x.stroke();
        }
        x.globalAlpha = 1;
        const [a, b] = g[3](t);
        x.font = '72px serif'; x.fillText(g[0], W * a / 100, H * b / 100);
        x.font = '700 34px system-ui'; x.fillStyle = '#fff';
        x.fillText(GAMES[id][0], W / 2, H * .12);
        x.fillText(String(Math.max(1, Math.ceil(5 - t * 5))), W / 2, H * .92);
        if (t < 1) requestAnimationFrame(draw); else c.remove();
      };
      requestAnimationFrame(draw);
    };
  }
  // Chat
  const form = document.getElementById('say'), input = form?.querySelector('input');
  if (!input) return;
  const bar = document.createElement('div'); bar.id = 'quick';
  ['👍','🔥','😂','🚀','🎉','Bonne chance !'].forEach(v => {
    const b = document.createElement('button'); b.type = 'button'; b.textContent = v;
    b.onclick = () => { input.value = (input.value + v).slice(0, 120); input.focus(); };
    bar.append(b);
  });
  form.before(bar);
})();
