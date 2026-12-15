// Cartesian cross-section in metres, +Y up. A positive current points out
// of the page. Fields are in microteslas, including those used for plotting.
export const BAR_WIDTH=.052, POLE_RADIUS=BAR_WIDTH/3, WIRE_RADIUS=.012;
const tau=2*Math.PI;
// μ0/(4π) for a pole and μ0/(2π) for a wire, converted from T to µT.
const poleFactor=.1,wireFactor=.2;
const seedRadius=.012,stopRadius=.011;
const snap=v=>Math.abs(v)<1e-14?0:v;

export function magnetPoles({x,y,angle=0,length}){
  const a=angle*Math.PI/180;
  const offset=length/2-Math.min(length/10,BAR_WIDTH/4);
  const dx=offset*snap(Math.cos(a)),dy=offset*snap(Math.sin(a));
  return {n:{x:x+dx,y:y+dy},s:{x:x-dx,y:y-dy}};
}

// Split each bar into two softened effective poles. This models the
// exterior field. The finite core avoids singularities at the ends.
function terms(sources){
  const list=[];
  for(const s of sources){
    if(!s.strength)continue;
    if(s.kind==='wire')list.push({x:s.x,y:s.y,k:wireFactor*s.strength,wire:true});
    else{
      const {n,s:south}=magnetPoles(s);
      const alpha=(s.angle||0)*Math.PI/180;
      list.push({...n,k:poleFactor*s.strength,alpha,length:s.length},
                {...south,k:-poleFactor*s.strength,alpha:alpha+Math.PI,length:s.length});
    }
  }
  return list;
}

function evaluate(list,x,y,b){
  let bx=0,by=0,nearest=Infinity;
  for(const pole of list){
    const dx=x-pole.x,dy=y-pole.y,r2=dx*dx+dy*dy;
    if(pole.wire){
      // Uniform current density gives a continuous field proportional to r
      // inside the conductor, and the familiar 1/r profile outside.
      const k=pole.k/Math.max(r2,WIRE_RADIUS*WIRE_RADIUS);
      bx-=k*dy;by+=k*dx;
    }else{
      const softened=r2+POLE_RADIUS*POLE_RADIUS;
      const k=pole.k/(softened*Math.sqrt(softened));
      bx+=k*dx;by+=k*dy;
    }
    nearest=Math.min(nearest,r2);
  }
  b.x=bx;b.y=by;b.magnitude=Math.sqrt(bx*bx+by*by);
  return Math.sqrt(nearest);
}

export function fieldAt(sources,x,y){
  const b={};
  evaluate(terms(sources),x,y,b);
  return b;
}

// Clip each polyline to the visible rectangle. A line passing outside
// and back in again produces separate strokes, never a chord across it.
function clip(path,{left,right,bottom,top}){
  const lines=[];
  let current;
  for(let i=1;i<path.length;i++){
    const p=path[i-1],q=path[i];
    const dx=q.x-p.x,dy=q.y-p.y;
    let min=0,max=1;
    if(dx){
      const a=(left-p.x)/dx,b=(right-p.x)/dx;
      min=Math.max(min,Math.min(a,b));max=Math.min(max,Math.max(a,b));
    }else if(p.x<left||p.x>right)continue;
    if(dy){
      const a=(bottom-p.y)/dy,b=(top-p.y)/dy;
      min=Math.max(min,Math.min(a,b));max=Math.min(max,Math.max(a,b));
    }else if(p.y<bottom||p.y>top)continue;
    if(min>=max)continue;
    const at=t=>({x:Math.max(left,Math.min(right,p.x+t*dx)),y:Math.max(bottom,Math.min(top,p.y+t*dy))});
    if(!current||current.at(-1)!==p){
      current=[min===0?p:at(min)];
      lines.push(current);
    }
    current.push(max===1?q:at(max));
  }
  if(lines.length>1&&path[0]===path.at(-1)&&lines[0][0]===lines.at(-1).at(-1)){
    lines[0]=lines.pop().slice(0,-1).concat(lines[0]);
  }
  return lines;
}

// An isolated wire has exact circular lines. Generate only the radii
// and angular range that can be visible, even when panned far away.
function rings(wire,bounds,spacing,span,distance,farthest){
  const {left,right,bottom,top}=bounds;
  const dx=(left+right)/2-wire.x,dy=(bottom+top)/2-wire.y;
  const d=Math.hypot(dx,dy),mid=Math.atan2(dy,dx);
  const angle=d>span/2?Math.asin(span/(2*d)):Math.PI;
  const start=WIRE_RADIUS+.55*spacing;
  const from=Math.max(0,Math.ceil((distance-start)/spacing)),lines=[];
  for(let r=start+from*spacing;r<=farthest;r+=spacing){
    const n=Math.max(Math.ceil(34*angle/Math.PI),Math.ceil(2*angle*r/(spacing*.24)));
    const circle=Array.from({length:n+1},(_,i)=>{
      const a=mid+Math.sign(wire.k)*angle*(2*i/n-1);
      return {x:wire.x+r*Math.cos(a),y:wire.y+r*Math.sin(a)};
    });
    if(angle===Math.PI)circle[n]=circle[0];
    lines.push(...clip(circle,bounds).filter(line=>line.length>3));
  }
  return lines;
}

// Trace in the local field direction using the midpoint method. Smaller
// steps near a source preserve curvature. Stop at nulls and at pole cores.
function trace(list,seed,sign,spacing,limit,inside){
  const path=[seed],b={},mid={};
  let {x,y}=seed,travel=0,prevX=0,prevY=0,visible=inside(seed);
  for(let i=0;i<800&&travel<limit;i++){
    const near=evaluate(list,x,y,b);
    if(near<stopRadius)break;
    if(b.magnitude<1e-12||b.x*prevX+b.y*prevY<0)return [];
    // Near a null, reduce the step until the estimated midpoint agrees
    // with the local tangent. Never jump across a reversal in the field.
    let h=Math.min(spacing*.21,near*.2);
    for(let attempt=0;;attempt++,h/=2){
      if(attempt===8)return [];
      const k=sign*h/(2*b.magnitude);
      evaluate(list,x+b.x*k,y+b.y*k,mid);
      if(mid.magnitude>.6*b.magnitude&&b.x*mid.x+b.y*mid.y>.98*b.magnitude*mid.magnitude)break;
    }
    prevX=mid.x;prevY=mid.y;
    x+=sign*h*mid.x/mid.magnitude;
    y+=sign*h*mid.y/mid.magnitude;
    travel+=h;
    if(i>10&&(seed.x-x)**2+(seed.y-y)**2<h*h*1.2){
      const dx=seed.x-path[i].x,dy=seed.y-path[i].y;
      if(sign*(dx*mid.x+dy*mid.y)<.985*mid.magnitude*Math.hypot(dx,dy))return [];
      path.push(seed);
      break;
    }
    // A mixed field can spiral back towards a wire. Leave a small gap
    // when approaching an earlier turn instead of drawing over it.
    if(i>12)for(let j=4;j<i-10;j+=2){
      if((x-path[j].x)**2+(y-path[j].y)**2<h*h*4)return path;
    }
    const p={x,y};
    path.push(p);
    if(inside(p))visible=true;
    else if(visible)break;
  }
  return path;
}

export function fieldLines(sources,bounds,spacing=.06){
  const list=terms(sources),{left,right,bottom,top}=bounds;
  const width=right-left,height=top-bottom;
  if(!list.length||!Number.isFinite(width+height+spacing)||width<=0||height<=0||spacing<=0)return [];
  const span=Math.hypot(width,height);
  spacing=Math.max(spacing,span/60);
  const lines=[];
  const farthest=p=>Math.hypot(Math.max(Math.abs(p.x-left),Math.abs(p.x-right)),
    Math.max(Math.abs(p.y-bottom),Math.abs(p.y-top)));
  const nearest=p=>Math.hypot(Math.max(0,left-p.x,p.x-right),Math.max(0,bottom-p.y,p.y-top));
  const inside=p=>p.x>=left&&p.x<=right&&p.y>=bottom&&p.y<=top;
  if(list.length===1&&list[0].wire){
    return rings(list[0],bounds,spacing,span,nearest(list[0]),farthest(list[0]));
  }

  // Keep nearby curves apart in a spatial grid. Permit convergence near
  // poles so the paths still lead into the magnet and out of it.
  const count=p=>Math.max(8,Math.min(12,Math.round(8*Math.sqrt(p.length/(4*spacing)))));
  const poles=list.filter(p=>!p.wire);
  for(const p of poles)p.separation=(.79*Math.PI/count(p))**2;
  const cell=spacing*.55,cols=Math.ceil(width/cell)+3;
  const bins=[];
  const key=p=>Math.floor((p.x-left)/cell)+1+cols*(Math.floor((p.y-bottom)/cell)+1);
  function crowded(p){
    const index=key(p);
    let r2=cell*cell;
    for(const pole of poles){
      r2=Math.min(r2,pole.separation*((pole.x-p.x)**2+(pole.y-p.y)**2));
    }
    for(let j=-cols;j<=cols;j+=cols)for(let i=-1;i<=1;i++){
      const bin=bins[index+i+j];
      if(bin)for(const other of bin){
        if((other.x-p.x)**2+(other.y-p.y)**2<r2)return true;
      }
    }
    return false;
  }
  function add(path){
    for(const line of clip(path,bounds)){
      if(line.length<4 || line.some(crowded))continue;
      for(const p of line)(bins[key(p)]??=[]).push(p);
      lines.push(line);
    }
  }

  function through(seed){
    if(!inside(seed)||crowded(seed))return;
    const line=trace(list,seed,1,spacing,span*3,inside);
    if(line.at(-1)===seed)add(line);
    else if(line.length){
      const reverse=trace(list,seed,-1,spacing,span*3,inside);
      if(!reverse.length)return;
      if(reverse.at(-1)===seed)add(reverse.reverse());
      else add(reverse.reverse().slice(0,-1).concat(line));
    }
  }
  // Seed symmetrically about each magnet's axis. Traces from south
  // poles are reversed for consistent arrow orientation.
  for(const pole of poles){
    if(nearest(pole)>span*.5)continue;
    const sign=Math.sign(pole.k),n=count(pole);
    for(let i=0;i<2*n;i++){
      const angle=pole.alpha+Math.ceil(i/2)*(i%2?1:-1)*Math.PI/n;
      const seed={x:pole.x+seedRadius*snap(Math.cos(angle)),y:pole.y+seedRadius*snap(Math.sin(angle))};
      if(inside(seed)&&crowded(seed))continue;
      const line=trace(list,seed,sign,spacing,span*2,inside);
      add(sign>0?line:line.reverse());
    }
  }

  const wires=list.filter(p=>p.wire&&nearest(p)<=span*.5);
  for(const wire of wires){
    // Sample inward and outward along the line to the closest wire.
    // With opposite currents, the midline is especially instructive.
    let d=Infinity,ax=1,ay=0;
    for(const q of wires)if(q!==wire){
      const r=Math.hypot(q.y-wire.y,q.x-wire.x);
      if(r>0&&r<d){d=r;ax=(q.x-wire.x)/r;ay=(q.y-wire.y)/r}
    }
    const end=farthest(wire);
    for(let r=WIRE_RADIUS+.55*spacing;r<=end;r+=spacing){
      through({x:wire.x-r*ax,y:wire.y-r*ay});
    }
    if(Number.isFinite(d)){
      const n=Math.ceil(d/(2*spacing));
      for(let k=1;k<=n;k++){
        const r=k*d/(2*n);
        through({x:wire.x+r*ax,y:wire.y+r*ay});
      }
    }
  }
  // If the view is panned away from the apparatus, trace the external
  // field across the viewport from evenly spaced boundary seeds.
  if(!list.some(inside)){
    for(let x=left+spacing/2;x<right;x+=spacing){through({x,y:top});through({x,y:bottom})}
    for(let y=bottom+spacing/2;y<top;y+=spacing){through({x:left,y});through({x:right,y})}
  }
  return lines;
}
