// Primitive dimensions and centres in local metres, measured from the bottom
// of the fixture. Axes are X (length), Y (height), Z (width).
export function tubeWall(x,y,z,radius,height,thickness=.004){
  const centre=radius-thickness/2,face=2*radius*Math.tan(Math.PI/16);
  return Array.from({length:16},(_,i)=>{
    const yaw=2*Math.PI*i/16;
    return [x+centre*Math.sin(yaw),y,z+centre*Math.cos(yaw),face,height,thickness,'box',yaw]
  })
}

export function platform({height:h,width:w,length:l}){
  const top=Math.min(.026,h*.46),feet=Math.min(.008,h*.19),leg=h-top;
  const boxes=[[0,h-top/2,0,l,top,w]];
  for(const a of [-1,1])for(const b of [-1,1]){
    const x=a*(l/2-.024),z=b*(w/2-.023);
    boxes.push([x,feet/2,z,.032,feet,.032,'y'],
      [x,(leg+feet)/2,z,.024,leg-feet,.024,'y'])
  }
  return boxes
}

export function anchor({height:h,length:l,width:w}){
  const base=Math.min(.026,h*.36),R=Math.min(l/2,(h-base)*.54),r=.19*R;
  const stem=h-2*R+r-base;
  const boxes=[[0,base/2,0,l,base,w],[0,base+stem/2,0,2.7*r,stem,2.7*r,'y']];
  for(let i=0;i<16;i++){
    const a=i*Math.PI/8;
    boxes.push([(R-r)*Math.cos(a),h-R+(R-r)*Math.sin(a),0,2*r,2*R*Math.tan(Math.PI/16),2*r,'box',0,0,a])
  }
  return boxes
}
