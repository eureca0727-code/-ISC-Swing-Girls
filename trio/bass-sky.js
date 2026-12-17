// Audio gestures add energy; rapid plucks never restart or erase existing motion.
const BassSky = {
  ctx: null, bursts: [], energy: 0, lastFrame: 0, lastBurst: -Infinity, burstIndex: 0,
  cloudTravel: 0, hue: 0, mode: null, dayHits: [], birds: [], lastBird: -Infinity,
  start() {
    const canvas = document.getElementById('bass-sky-layer');
    canvas.width = 1152; canvas.height = 768;
    this.ctx = canvas.getContext('2d');
    this.lastFrame = 0; this.renderCost = 0; this.frameInterval = 1000 / 30;
  },
  pluck(string, velocity, now) {
    this.energy = Math.min(1, this.energy + .14 + velocity * .12);
    this.hue = string % 4;
    if (song === 'bebop') {
      this.dayHits.push({at:now, string:string%4, strength:velocity});
      this.dayHits=this.dayHits.slice(-32);
      if(now-this.lastBird>700){this.lastBird=now;this.birds.push({at:now,y:70+(string%4)*27,color:['#fff0cb','#ffd3ae','#c7e9f1','#efd7f5'][string%4]});this.birds=this.birds.slice(-8);}
    }
    if (song !== 'bebop' && now - this.lastBurst > 420) {
      this.spawnBurst(now, velocity);
    }
  },
  spawnBurst(now, strength) {
    const i=this.burstIndex++;
    // Visit the full skyline independently of which note is played.
    const positions=[[125,145],[290,100],[455,150],[610,115],[780,150],[940,115],[1090,155],[1210,115],[690,180]];
    const [baseX,baseY]=positions[(i*4)%positions.length];
    const x=baseX+(Math.random()-.5)*65, y=baseY+(Math.random()-.5)*24;
    this.lastBurst=now;
    this.bursts.push({at:now,x,y,kind:i%4,strength,hue:(i*137.508+38)%360,seed:Math.random()*6});
    this.bursts=this.bursts.slice(-8);
  },
  draw(now) {
    if (!this.ctx) return;
    if (this.lastFrame && now - this.lastFrame < this.frameInterval - 2) return;
    const started = performance.now();
    const ctx = this.ctx;
    const dt = Math.min(.1, Math.max(0, (now - (this.lastFrame || now)) / 1000));
    this.lastFrame = now;
    if (this.mode !== song) { ctx.clearRect(0,0,1536,1024); this.bursts=[]; this.mode=song; }
    this.energy *= Math.exp(-dt / 16);
    this.cloudTravel += dt * (3 + this.energy * 15);
    // 밤: 폭죽도 남은 빛도 없으면 한 번 지우고 쉼 (큰 캔버스를 매번 칠하지 않게)
    if (song !== 'bebop' && !this.bursts.length && this.energy < .02) {
      if (!this.resting) { ctx.clearRect(0, 0, ctx.canvas.width, ctx.canvas.height); this.resting = true; }
      return;
    }
    this.resting = false;
    ctx.clearRect(0, 0, ctx.canvas.width, ctx.canvas.height);
    ctx.save();
    ctx.scale(ctx.canvas.width / 1536, ctx.canvas.height / 1024);
    this.prepareSkyMask();
    if (song === 'bebop') this.drawDay(ctx, now);
    else this.drawNight(ctx, now);
    if (this.skyMask) {
      ctx.globalCompositeOperation='destination-in';
      ctx.drawImage(this.skyMask,0,0);
    }
    ctx.restore();
    this.renderCost = this.renderCost * .9 + (performance.now() - started) * .1;
    // Keep input/audio responsive on slower machines without removing any effects.
    this.frameInterval = this.renderCost > 12 ? 1000 / 15 : this.renderCost > 6 ? 1000 / 20 : 1000 / 30;
  },
  prepareSkyMask() {
    if (this.maskSong === song) return;
    const art = song === 'bebop' ? CityStage.bebopArtwork : CityStage.artwork;
    if (!art?.canvas) return;
    const mask=document.createElement('canvas');mask.width=1536;mask.height=1024;
    const c=mask.getContext('2d');c.drawImage(art.canvas,0,0,1536,1024);
    const pixels=c.getImageData(0,0,1536,1024), data=pixels.data;
    const seen=new Uint8Array(1536*1024), queue=new Int32Array(1536*1024);let head=0,tail=0;
    const visit=(i)=>{if(i<0||i>=seen.length||seen[i])return;seen[i]=1;const k=i*4;
      if(data[k+2]>data[k]*1.13 && data[k+2]>data[k+1]*1.02)queue[tail++]=i;};
    for(let x=0;x<1536;x++)visit(x);
    const alpha=new Uint8Array(seen.length);
    while(head<tail){const i=queue[head++];alpha[i]=255;if(i%1536)visit(i-1);if(i%1536<1535)visit(i+1);visit(i-1536);visit(i+1536);}
    for(let i=0;i<alpha.length;i++){data[i*4]=data[i*4+1]=data[i*4+2]=255;data[i*4+3]=alpha[i];}
    c.putImageData(pixels,0,0);this.skyMask=mask;this.maskSong=song;
  },
  drawDay(ctx, now) {
    const e = this.energy;
    this.dayHits=this.dayHits.filter(hit=>now-hit.at<3000);
    const pulses=[0,0,0,0];
    for(const hit of this.dayHits){const age=(now-hit.at)/1000;
      pulses[hit.string]+=Math.sin(Math.min(1,age/.18)*Math.PI/2)*Math.exp(-age*1.7)*hit.strength;}
    for(let i=0;i<4;i++)pulses[i]=Math.min(1.8,pulses[i]);
    // Clouds remain visible at rest, and drift further as playing accumulates.
    const sunX=880, sunY=90;
    const halo=ctx.createRadialGradient(sunX,sunY,18,sunX,sunY,130+e*40);
    halo.addColorStop(0,`rgba(255,233,160,${.25+e*.45})`);halo.addColorStop(1,'rgba(255,224,135,0)');
    ctx.fillStyle=halo;ctx.fillRect(0,0,1536,1024);
    ctx.fillStyle=`rgba(255,235,174,${.6+e*.35})`;
    ctx.beginPath();ctx.arc(sunX,sunY,27+e*8+pulses[3]*20,0,Math.PI*2);ctx.fill();
    ctx.save();ctx.translate(sunX,sunY);ctx.rotate(now/9000);
    ctx.strokeStyle=`rgba(255,239,180,${.25+pulses[3]*.35})`;ctx.lineWidth=3;
    for(let i=0;i<12;i++){const a=i*Math.PI/6;ctx.beginPath();ctx.moveTo(Math.cos(a)*48,Math.sin(a)*48);ctx.lineTo(Math.cos(a)*(63+pulses[3]*20),Math.sin(a)*(63+pulses[3]*20));ctx.stroke();}ctx.restore();
    for(let i=0;i<3;i++) {
      const x=-120+((i*550+this.cloudTravel) % 1800), y=60+(i%2)*65;
      ctx.save();ctx.translate(x,y);ctx.scale(1+e*.1+pulses[i]*.38,1+e*.06+pulses[i]*.28);
      ctx.translate(0,-pulses[i]*12);
      ctx.fillStyle=['#fff0d2','#ffe9d9','#fff6e1'][i];ctx.globalAlpha=Math.min(1,.8+pulses[i]*.12);
      ctx.beginPath();
      ctx.moveTo(-75,18);ctx.bezierCurveTo(-110,14,-90,-8,-60,-7);
      ctx.bezierCurveTo(-65,-38,-10,-43,3,-18);
      ctx.bezierCurveTo(21,-30,51,-18,48,-3);
      ctx.bezierCurveTo(85,-12,102,13,77,21);
      ctx.bezierCurveTo(25,30,-35,28,-75,18);ctx.fill();ctx.restore();
    }
    this.birds=this.birds.filter(b=>now-b.at<11000);
    for(const bird of this.birds){
      const t=(now-bird.at)/1000,x=-50+t*155,y=bird.y+Math.sin(t*2)*12;
      ctx.save();ctx.translate(x,y);ctx.fillStyle=bird.color;
      ctx.beginPath();ctx.ellipse(0,0,12,7,0,0,Math.PI*2);ctx.fill();
      ctx.beginPath();ctx.arc(10,-4,6,0,Math.PI*2);ctx.fill();
      ctx.strokeStyle=bird.color;ctx.lineWidth=5;ctx.lineCap='round';
      ctx.beginPath();ctx.moveTo(-4,-2);ctx.quadraticCurveTo(-14,-15-Math.sin(t*12)*10,-22,-7-Math.sin(t*12)*13);ctx.stroke();
      ctx.fillStyle='#df9b43';ctx.beginPath();ctx.moveTo(15,-5);ctx.lineTo(23,-2);ctx.lineTo(15,0);ctx.fill();
      ctx.fillStyle='#273344';ctx.beginPath();ctx.arc(12,-6,1.5,0,Math.PI*2);ctx.fill();ctx.restore();
    }
  },
  drawNight(ctx, now) {
    if(this.energy>.18 && now-this.lastBurst>950)this.spawnBurst(now, .5+this.energy*.4);
    // Broad colour wash builds slowly under delicate gold/lilac fireworks.
    const wash=ctx.createRadialGradient(700,90,10,700,90,600);
    wash.addColorStop(0,`rgba(110,75,180,${this.energy*.32})`);wash.addColorStop(1,'rgba(55,45,130,0)');
    ctx.fillStyle=wash;ctx.fillRect(0,0,1536,1024);
    this.bursts=this.bursts.filter(b=>now-b.at<5800);
    ctx.globalCompositeOperation='screen';
    for(const b of this.bursts) {
      const age=(now-b.at)/1000;
      // A rising spark opens into a layered chrysanthemum, then falls under gravity.
      const launch=.65;
      if(age<launch){
        const y=330-(330-b.y)*age/launch;
        const trail=ctx.createLinearGradient(b.x,y,b.x,y+70);
        trail.addColorStop(0,'rgba(255,232,166,.95)');trail.addColorStop(1,'rgba(255,211,140,0)');
        ctx.strokeStyle=trail;ctx.lineWidth=2;ctx.beginPath();ctx.moveTo(b.x,y);ctx.lineTo(b.x,y+70);ctx.stroke();continue;
      }
      const t=age-launch, fade=Math.pow(Math.max(0,1-t/5.15),1.2);
      // A short bloom lights the whole burst; three depths keep its centre alive.
      const glow=ctx.createRadialGradient(b.x,b.y,0,b.x,b.y,90+t*10);
      glow.addColorStop(0,`hsla(${b.hue},95%,85%,${Math.exp(-t*4)*.55})`);
      glow.addColorStop(1,`hsla(${b.hue},90%,65%,0)`);
      ctx.fillStyle=glow;ctx.fillRect(b.x-150,b.y-150,300,300);
      // 입자를 하나씩 그리면 폭죽 8개 × 168개 = 프레임마다 수천 번 그리기 → 느린 PC에서 끊김.
      // 같은 색끼리 한 경로(Path2D)로 모아서 폭죽 하나당 10번 정도만 그림 (모양은 그대로)
      const count=168, tail=b.kind===3?.65:.38, gravity=b.kind===3?17:11;
      const trails=[new Path2D(),new Path2D(),new Path2D()];
      const dots=[[new Path2D(),new Path2D()],[new Path2D(),new Path2D()],[new Path2D(),new Path2D()]];
      const halos=new Path2D();
      if (!b.particles) b.particles = Array.from({length:count}, (_,i) => {
        const angle=i*2.3999632297+b.seed;
        const noise=Math.sin(i*127.1+b.seed*31.7)*43758.5453;
        return {cos:Math.cos(angle),sin:Math.sin(angle),speed:(28+104*Math.sqrt(noise-Math.floor(noise)))*(.8+b.strength*.3)*(b.kind===3?.9:1)};
      });
      const steps=Array.from({length:5},(_,j)=>{const at=j===4?t:Math.max(0,t-(1-j/4)*tail);return {distance:1-Math.exp(-at*1.05),fall:at*at*gravity};});
      for(let i=0;i<count;i++) {
        const layer=i%3;
        const {speed,cos,sin}=b.particles[i];
        const trail=trails[layer];
        let x=0,y=0;
        for(let j=0;j<=4;j++){
          const d=speed*steps[j].distance;
          x=b.x+cos*d; y=b.y+sin*d+steps[j].fall;
          if(j===0)trail.moveTo(x,y);else trail.lineTo(x,y);
        }
        const r=layer===0?1.9:1.3;
        const dot=dots[layer][Math.sin(i+t*9)**2>.5?1:0];
        dot.moveTo(x+r,y);dot.arc(x,y,r,0,Math.PI*2);
        if(i%7===0){halos.moveTo(x+5,y);halos.arc(x,y,5,0,Math.PI*2);}
      }
      for(let layer=0;layer<3;layer++){
        const hue=b.hue+(layer===1?24:layer===2?-12:0);
        ctx.strokeStyle=`hsla(${hue},88%,77%,${fade*(layer===0?.8:.62)})`;
        ctx.lineWidth=layer===0?1.6:1.15;
        ctx.stroke(trails[layer]);
        ctx.fillStyle=`hsla(${hue},90%,90%,${fade*.78})`;ctx.fill(dots[layer][0]);
        ctx.fillStyle=`hsla(${hue},90%,90%,${fade*.95})`;ctx.fill(dots[layer][1]);
      }
      ctx.fillStyle=`hsla(${b.hue},95%,75%,${fade*.1})`;ctx.fill(halos);
    }
    ctx.globalCompositeOperation='source-over';
  }
};
