// Hand-inked vehicle models. Coordinates are lengthwise (nose = +x), across, and up.
// Heading is on the street plane; the body, axles and contact shadow share one camera.
const TrafficCars = (() => {
  const ink = '#211b29';
  const tire = '#292333';
  const trim = '#d9c9ab';
  const glass = '#49485e';
  const lightGlass = '#807d89';
  const models = {
    cab: { length: 180, width: 74, axle: 53, radius: 14, belt: 37, height: 67,
      body: '#d8a447', top: '#ebc577', shade: '#a6753d', roof: '#e5bb62',
      windows: 2 },
    'club-coupe': { length: 178, width: 76, axle: 53, radius: 14, belt: 34, height: 59,
      body: '#ae5a59', top: '#ce8074', shade: '#844653', roof: '#c97669',
      windows: 2 },
    woody: { length: 194, width: 77, axle: 58, radius: 14, belt: 37, height: 69,
      body: '#6c9188', top: '#9db2a0', shade: '#496b69', roof: '#d3c8a0',
      windows: 3 },
    'panel-van': { length: 183, width: 81, axle: 54, radius: 15, belt: 39, height: 79,
      body: '#8ea5aa', top: '#bac2bd', shade: '#5f7889', roof: '#d8cbb0',
      windows: 1 },
    streamliner: { length: 204, width: 78, axle: 61, radius: 14, belt: 35, height: 61,
      body: '#8886a1', top: '#b5a9b5', shade: '#62627e', roof: '#d7c9ae',
      windows: 2 },
  };

  function draw(ctx, model, heading, scale = 1) {
    const car = models[model];
    if (!car || !(scale > 0)) return;
    const c = Math.cos(heading), s = Math.sin(heading);
    const L = car.length / 2, W = car.width / 2, R = car.radius;
    const belt = car.belt, H = car.height;
    const near = c >= 0 ? 1 : -1;
    const van = model === 'panel-van', wagon = model === 'woody';
    const wheelY = W - 1;

    ctx.save();
    ctx.scale(scale, scale);
    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';
    function screen([u,v,z]) {
      return [u*c - v*s, .46*(u*s + v*c) - .89*z];
    }
    function facing(end, hiddenAt, shownAt) {
      const t = Math.max(0, Math.min(1, (end*s-hiddenAt)/(shownAt-hiddenAt)));
      return t*t*(3-2*t);
    }
    function finish(fill, stroke, width) {
      if (fill) { ctx.fillStyle = fill; ctx.fill(); }
      if (stroke) { ctx.strokeStyle = stroke; ctx.lineWidth = width; ctx.stroke(); }
    }
    // Round corners in the projected plane; flat faces stay attached through the turn.
    function shape(vertices, fill, stroke = ink, width = 2.35, rounding = .12) {
      const p = vertices.map(screen);
      const last = p[p.length - 1];
      ctx.beginPath();
      ctx.moveTo((p[0][0]+last[0])/2, (p[0][1]+last[1])/2);
      for (let i=0; i<p.length; i++) {
        const a = p[(i+p.length-1)%p.length], b = p[i], d = p[(i+1)%p.length];
        ctx.lineTo(b[0]+(a[0]-b[0])*rounding, b[1]+(a[1]-b[1])*rounding);
        ctx.quadraticCurveTo(b[0], b[1], b[0]+(d[0]-b[0])*rounding, b[1]+(d[1]-b[1])*rounding);
      }
      ctx.closePath();
      finish(fill, stroke, width);
    }
    function line(vertices, stroke, width = 1.65) {
      const p = vertices.map(screen);
      ctx.beginPath(); ctx.moveTo(...p[0]);
      for (let i=1; i<p.length; i++) ctx.lineTo(...p[i]);
      finish(null, stroke, width);
    }
    function wheel(u, side) {
      // The sidewall is a real circle in the vertical axle plane, foreshortened by the camera.
      ctx.save();
      const v = side*wheelY;
      const [x,y] = screen([u,v,R]);
      ctx.translate(x,y);
      ctx.transform(c,.46*s,0,-.89,0,0);
      function disk(radius, fill) {
        ctx.beginPath(); ctx.arc(0,0,radius,0,2*Math.PI); ctx.fillStyle = fill; ctx.fill();
      }
      disk(R+1,tire);
      disk(R*.73, model === 'panel-van' ? '#888795' : trim);
      disk(R*.52,tire);
      disk(R*.39,'#a79e9b');
      disk(R*.17,trim);
      ctx.restore();
    }

    // One matte brush-shaped shadow; wheels meet it at ground level.
    shape([[-L*.98,-W*.52,0],[-L*.82,-W*.92,0],[L*.73,-W*.88,0],
      [L*1.03,-W*.4,0],[L*1.04,W*.56,0],[L*.89,W*.91,0],
      [-L*.76,W*1.03,0],[-L*1.05,W*.6,0]],'rgba(31,24,42,.60)', null, 0, .41);
    wheel(-car.axle,-near); wheel(car.axle,-near);

    // Hulls give the nose, crown and fenders a continuous inked silhouette at every angle.
    function hull(points,fill,stroke=ink,width=2.65) {
      const p=points.map(world=>({world, xy:screen(world)})).sort((a,b)=>a.xy[0]-b.xy[0]||a.xy[1]-b.xy[1]);
      function half(list) {
        const chain=[];
        for(const item of list) {
          while(chain.length>1) {
            const a=chain[chain.length-2].xy, b=chain[chain.length-1].xy, q=item.xy;
            if((b[0]-a[0])*(q[1]-b[1])-(b[1]-a[1])*(q[0]-b[0])>0) break;
            chain.pop();
          }
          chain.push(item);
        }
        return chain.slice(0,-1);
      }
      shape([...half(p),...half(p.reverse())].map(q=>q.world),fill,stroke,width,.21);
    }
    const coupe=model==='club-coupe', cab=model==='cab', liner=model==='streamliner';
    const longBack=coupe||liner;
    const toneMetal = '#b7ac9a';
    const u0=L*(van||wagon?-.92:longBack?-.91:-.79);
    const u1=L*(van||wagon?.43:coupe?.29:liner?.35:.52);
    const cabinBelt=belt+1;
    const capHeight=(van?H+1:wagon?H+2:cab?H+9:H+6)-cabinBelt;
    const smoothPower=van||wagon?3.8:2.25;
    function roofDimensions(t) {
      const rearRamp=van||wagon?.18:longBack?.67:.48, frontRamp=van?.28:coupe?.39:.40;
      const shoulderStart=van||wagon?.73:.045;
      const back=shoulderStart+(1-shoulderStart)*Math.sin(Math.min(t/rearRamp,1)*Math.PI/2);
      const front=.065+.935*Math.sin(Math.min((1-t)/frontRamp,1)*Math.PI/2);
      return { u:u0+(u1-u0)*t,
        w:W*((van||wagon?.85:.73)+(van||wagon?.06:.15)*Math.sin(Math.PI*t)),
        h:capHeight*Math.min(back,front)*(1-.09*(2*t-1)**2) };
    }
    function roofAt(t,v) {
      const d=roofDimensions(t);
      return [d.u,v*d.w,cabinBelt+d.h*Math.max(0,1-Math.abs(v)**smoothPower)**(1/smoothPower)];
    }
    function glassAt(t,f) {
      return roofAt(t,near*Math.max(0,1-f**smoothPower)**(1/smoothPower));
    }
    function boundary(map, samples=8) {
      const p=[];
      for(let i=0;i<samples;i++) p.push(map(i/samples,0));
      for(let i=0;i<samples;i++) p.push(map(1,i/samples));
      for(let i=0;i<samples;i++) p.push(map(1-i/samples,1));
      for(let i=0;i<samples;i++) p.push(map(0,1-i/samples));
      return p;
    }
    // The two pontoons straddle a narrower central tub: this is the silhouette of a
    // forties car even at thumbnail size. The front guards carry their own lamp buckets.
    function fender(u,side) {
      const v=side*(W+1), outer=side*(W+2), inner=side*(W*.71);
      const rear=u<0;
      const tail=u-(rear?R*1.83:R*2.37), tip=u+(rear?R*2.27:R*1.78);
      const profile=[
        [tail,R-1],[tail+3,R+8],[u-R*1.01,2*R+3],[u-R*.52,2*R+7],
        [u-R*.14,2*R+9],[u+R*.32,2*R+9],[u+R*.79,2*R+6],
        [u+R*1.10,2*R+3],[tip-3,R+6],[tip,R-1],
      ];
      const crest=profile.map(([x,z])=>[x,side*(W*.88),z+1]);
      const rolled=profile.map(([x,z],i)=>[x,outer,z-(i===0||i===profile.length-1?0:3)]);
      const top=profile.map(([x,z])=>[x,inner,z-1]);
      shape([...top,...rolled.slice().reverse()], car.top, ink, 2.25,.40);
      const arch=[];
      for(let i=0;i<=12;i++){
        const ang=Math.PI*i/12;
        arch.push([u+Math.cos(ang)*(R+.7),v,R+Math.sin(ang)*(R+.7)]);
      }
      shape([...rolled,...arch],car.body,ink,2.1,.38);
      line(arch.map(([x,y,z])=>[x,y,z+1]),car.shade,1.4);
      line(crest.slice(3,7),car.top,1.2);
    }
    fender(-car.axle,-near); fender(car.axle,-near);
    // The body tapers in plan and arches along its center, leaving round front and rear corners.
    const bodySections=[
      [-1,.42,belt-8],[-.96,.67,belt-2],[-.83,.80,belt+3],[-.57,.87,belt+5],
      [-.25,.90,belt+4],[.27,.90,belt+5],[.62,.81,belt+8],[.83,.70,belt+7],
      [.94,.53,belt+4],[1,.36,belt-3],
    ];
    const bodySurface=[];
    for(const [t,w,h] of bodySections) for(const v of [-1,-.65,0,.65,1])
      bodySurface.push([L*t,W*w*v,h-6*v*v]);
    const floor=bodySections.flatMap(([t,w])=>[-1,1].map(v=>[L*t,W*w*v,R+1]));
    hull([...bodySurface,...floor],car.body);
    hull(bodySurface,car.top,ink,1.7);
    line([[-.83*L,near*W*.78,belt-1],[-.3*L,near*W*.90,belt-3],
      [.27*L,near*W*.90,belt-3],[.72*L,near*W*.74,belt]],car.shade,1.45);
    // The rounded rods follow each end, with short returns. Their far corners
    // recede continuously around the profile as the car enters the bend.
    function endTrim(end) {
      const visible = facing(end,-.30,.24);
      if (!visible) return;
      ctx.save();
      ctx.globalAlpha *= visible;
      const bumper=[
        [end*(L-3),-W*.72,R+1],[end*(L+2),-W*.56,R+1],
        [end*(L+5),-W*.24,R+1],[end*(L+5),W*.25,R+1],
        [end*(L+2),W*.56,R+1],[end*(L-3),W*.72,R+1],
      ];
      line(bumper,ink,5.4); line(bumper,trim,2.7);
      function capPoint(y,z,offset=0) {return [end*(L+offset),y,z];}
      if (end===1) {
        const a=W*.38;
        shape([capPoint(-a,belt-8),capPoint(-a*.73,belt-4),capPoint(0,belt-2),
          capPoint(a*.73,belt-4),capPoint(a,belt-8),capPoint(a*.75,R+6),
          capPoint(-a*.75,R+6)],ink,toneMetal,2,.23);
        for(const h of [R+9,R+12,R+15]) line([capPoint(-a*.69,h),capPoint(a*.69,h)],toneMetal,1.1);
      } else {
        const a=W*.3;
        line([capPoint(-a,belt-8),capPoint(0,belt-11,1),capPoint(a,belt-8)],trim,2.05);
        shape([capPoint(-4.7,R+10),capPoint(4.7,R+10),capPoint(4.7,R+5),capPoint(-4.7,R+5)],'#c3ac89',ink,.9);
      }
      ctx.restore();
    }
    endTrim(-1);
    endTrim(1);
    // Greenhouse: an elliptical section and a rounded lengthwise profile. Render one
    // ink contour; the roof color is a brush-shaped patch rather than flat roof polygons.
    const shell=[], crown=[];
    for(let k=0;k<=16;k++) {
      const t=k/16;
      for(const v of [-1,-.96,-.84,-.62,-.32,0,.32,.62,.84,.96,1]) {
        const q=roofAt(t,v); shell.push(q);
        if(t>.10&&t<.9&&Math.abs(v)<.84) crown.push(q);
      }
    }
    hull(shell,van?'#a5b4b1':wagon?'#b18d68':car.body);
    hull(crown,car.roof,null);
    // Bent glass winds around the ends. The two panes of the split windscreen share
    // the same dome as the side glass, including at the middle of a corner.
    for(const end of [-1,1]) {
      const visibility = facing(end,-.50,.12);
      if (!visibility) continue;
      const forward=end===1;
      const nearEdge=forward?.97:.035, upperEdge=forward?.76:(van||wagon?.11:coupe?.28:.23);
      ctx.save();
      ctx.globalAlpha *= visibility;
      for(const side of [-1,1]) {
        const pane=boundary((h,z)=>{
          const v=side*(.035+h*(.79-.10*z));
          const t=nearEdge+(upperEdge-nearEdge)*z;
          return roofAt(t,v);
        },6);
        shape(pane,forward?lightGlass:glass,ink,1.65,.24);
      }
      ctx.restore();
    }
    const count=car.windows;
    const start=van?.57:longBack?.17:.105;
    const stop=.875;
    for(let i=0;i<count;i++){
      const a=start+(stop-start)*i/count,b=start+(stop-start)*(i+1)/count;
      const pane=boundary((h,z)=>{
        const taperedLeft=a+.013+(i===0?(coupe?.12:.065):.005)*z;
        const taperedRight=b-.013-(i===count-1?.08:.005)*z;
        return glassAt(taperedLeft+(taperedRight-taperedLeft)*h,.14+z*.62);
      },6);
      shape(pane,i===count-1?'#647284':glass,ink,1.7,.19);
    }
    // Shape-specific bodywork and painted side panels.
    const sideW=near*.905*W;
    if (wagon) {
      for(let i=0;i<3;i++){
        const a=L*(-.74+i*.33),b=a+L*.29;
        shape([[a,sideW,belt-1],[b,sideW,belt-1],[b,sideW,belt-12],[a,sideW,belt-12]],
          '#9a6550','#c8a77a',2,.10);
      }
    } else if (van) {
      const panel=boundary((x,y)=>glassAt(.075+.45*x,.15+.62*y),5);
      shape(panel,'#a0afab','#657d83',1.4,.15);
      const u=-.45*L,z=belt+15,v=near*W*.84;
      shape([[u-15,v,z+2],[u-5,v,z+2],[u,v,z+8],[u+5,v,z+2],[u+14,v,z+2],
        [u+6,v,z-2],[u,v,z-7],[u-5,v,z-2]],'#e0d0b5','#6a8386',1.35,.14);
    } else if (cab) {
      for(let i=0;i<9;i++)for(let j=0;j<2;j++){
        const a=-L*.36+i*4.8,z=belt-2-j*3.1;
        shape([[a,sideW,z],[a+4.8,sideW,z],[a+4.8,sideW,z-3.1],[a,sideW,z-3.1]],
          (i+j)%2?ink:trim,null,0,0);
      }
      const cz=roofAt(.53,0)[2];
      hull([[-14,-7,cz-1],[-14,7,cz-1],[9,-7,cz-1],[9,7,cz-1],
        [-11,-4,cz+5],[-11,4,cz+5],[7,-4,cz+5],[7,4,cz+5]],'#ead19a',ink,1.65);
      line([[-7,near*6,cz+2],[4,near*6,cz+2]],ink,1.5);
    }
    const door=L*.12;
    line([[door,sideW,belt-2],[door+1,sideW,belt-7],[door,sideW,R+4]],car.shade,1.4);
    line([[door+3,sideW,belt-6],[door+8,sideW,belt-6]],ink,1.65);
    // Narrow running board between the projecting fenders.
    line([[-car.axle+R+5,near*W,R],[car.axle-R-5,near*W,R]],ink,4.0);
    line([[-car.axle+R+5,near*W,R+.6],[car.axle-R-5,near*W,R+.6]],trim,1.55);
    wheel(-car.axle,near); wheel(car.axle,near);
    fender(-car.axle,near); fender(car.axle,near);
    if(liner) {
      shape([[-.93*L,near*W*.79,belt+1],[-.86*L,near*W*.85,belt+8],
        [-.55*L,near*W,belt+6],[-.29*L,near*W*.85,belt-1]],'#c4b9c0',ink,1.3,.22);
    }
    // Round headlamp buckets sit above the tips of the separate front fenders.
    // A bucket is a low ellipsoid, with a circular lens on its nose, not a white dot.
    function lamp(side,front) {
      const u=front?car.axle+R*1.05:-car.axle-R*1.38;
      const v=side*W*.87, z=front?2*R+6:2*R-1;
      const rad=front?(cab||coupe?5.8:5.0):3.3;
      const bulb=[], rim=[];
      for(let k=0;k<14;k++){
        const a=2*Math.PI*k/14, yy=rad*Math.cos(a),zz=rad*Math.sin(a);
        for(const x of [-rad*.75,rad*.80])
          bulb.push([u+x,v+yy,z+zz]);
        rim.push([u+(front?rad*.82:-rad*.82),v+yy*.82,z+zz*.82]);
      }
      hull(bulb,front?car.body:'#994c4c',ink,1.55);
      const face = facing(front?1:-1,-.02,.21);
      if(face) {
        ctx.save();
        ctx.globalAlpha *= face;
        shape(rim,front?'#ded2a1':'#c86b58',ink,1.05,.20);
        ctx.restore();
      }
    }
    for(const end of [-1,1]){
      const farVisibility = facing(end,.12,.37);
      if(farVisibility) {
        ctx.save();
        ctx.globalAlpha *= farVisibility;
        lamp(-near,end===1);
        ctx.restore();
      }
      const nearVisibility = facing(end,-.52,-.14);
      if(nearVisibility) {
        ctx.save();
        ctx.globalAlpha *= nearVisibility;
        lamp(near,end===1);
        ctx.restore();
      }
    }
    // The hood center crease follows its domed top down to the radiator.
    line([[u1+5,0,belt+4],[L*.62,0,belt+8],[L*.83,0,belt+7],[L*.95,0,belt+3]],car.shade,1.35);
    ctx.restore();
  }
  return { draw };
})();
